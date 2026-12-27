/**
 * Virtual wind tunnel: exhaustive grid search over feasible bike setups.
 *
 * Simplified sagittal-plane model (all approximations, not a bike-fit tool):
 * - The hip sits at the origin, `reachCm` ahead of the hands and `barDropCm`
 *   above them. The shoulder is `torsoLengthM` from the hip at the torso angle
 *   theta, and must be `armLengthM` (effective, slightly bent) from the hands.
 *   theta is the angle on a 0.25 degree grid that best satisfies this; setups
 *   that cannot match within 1 cm are infeasible.
 * - Hip angle at top dead centre = theta + thigh elevation. The thigh elevation
 *   comes from the law of cosines on a thigh/shank triangle whose hip-to-pedal
 *   distance is the saddle height minus two crank lengths, minus a fixed 45
 *   degrees for the hip-to-pedal line. Higher saddles open the hip.
 * - CdA comes from `estimateCdA`; speed from `speedForPower`.
 * - Comfort: a watt penalty is subtracted from power before the speed solve.
 *   It rises quadratically within a 15 degree band of the torso/hip flexibility
 *   limits (up to `maxComfortPenaltyW`) and linearly with saddle height
 *   deviation from the rider's current saddle height.
 * - Optional UCI-style rule: hands at most 75 cm ahead of the hip (reach cap).
 * The search is deterministic: fixed grids, ties broken by enumeration order.
 */
import { type RideParams, powerForSpeed, speedForPower } from "./physics";
import { estimateCdA } from "./cda";

const CRANK_M = 0.1725;
const HIP_PEDAL_LINE_DEG = 45;
const COMFORT_BAND_DEG = 15;
const SADDLE_PENALTY_W_PER_CM = 0.5;
const UCI_MAX_REACH_CM = 75;
const THETA_STEP_DEG = 0.25;
const REACH_TOLERANCE_M = 0.01;

export interface OptimizerRider {
  heightM: number;
  massKg: number;
  /** Shoulder-to-hip distance; default 0.30 * height. */
  torsoLengthM?: number;
  /** Effective shoulder-to-hands distance; default 0.26 * height. */
  armLengthM?: number;
  thighLengthM?: number;
  shankLengthM?: number;
}

export interface CurrentPosition {
  torsoAngleDeg: number;
  elbowWidthM: number;
  headUpDeg?: number;
  saddleHeightCm: number;
}

export interface Range {
  min: number;
  max: number;
}

export interface OptimizerConstraints {
  saddleHeightCm: Range;
  reachCm: Range;
  barDropCm: Range;
  elbowWidthM: Range;
  headUpDeg?: Range;
  /** Flexibility: the lowest torso angle the rider can hold. */
  minTorsoAngleDeg?: number;
  /** Upper torso angle limit (e.g. comfort or bar height rule). */
  maxTorsoAngleDeg?: number;
  /** Flexibility: smallest hip angle the rider can hold. */
  minHipAngleDeg?: number;
  uci?: boolean;
}

export interface OptimizerRequest {
  rider: OptimizerRider;
  current: CurrentPosition;
  constraints: OptimizerConstraints;
  powerW: number;
  /** Bike plus kit mass added to rider mass. Default 8 kg. */
  bikeMassKg?: number;
  /** Ride conditions; cda and massKg are derived. */
  conditions?: Omit<RideParams, "cda" | "massKg">;
  /** Grid points per dimension (2-12). Default 5. */
  steps?: number;
  maxComfortPenaltyW?: number;
  /** Number of ranked setups to return. Default 10. */
  topN?: number;
}

export interface Setup {
  saddleHeightCm: number;
  reachCm: number;
  barDropCm: number;
  elbowWidthM: number;
  headUpDeg: number;
}

export interface RankedSetup {
  setup: Setup;
  torsoAngleDeg: number;
  hipAngleDeg: number;
  cda: number;
  comfortPenaltyW: number;
  speedKph: number;
  /** Modeled speed with the comfort penalty applied. */
  scoreKph: number;
}

export interface OptimizerResult {
  best: RankedSetup;
  baselineCda: number;
  baselineSpeedKph: number;
  deltaCda: number;
  /** Pedal watts saved by the best aero position at the baseline speed. */
  wattsSaved: number;
  speedGainKph: number;
  evaluated: number;
  feasible: number;
  ranked: RankedSetup[];
}

function grid(r: Range, steps: number, name: string): number[] {
  if (!(Number.isFinite(r.min) && Number.isFinite(r.max) && r.min <= r.max)) {
    throw new RangeError(`${name} range must satisfy min <= max`);
  }
  if (r.min === r.max) return [r.min];
  return Array.from(
    { length: steps },
    (_, i) => r.min + ((r.max - r.min) * i) / (steps - 1),
  );
}

function band(margin: number): number {
  return Math.pow(Math.max(0, 1 - margin / COMFORT_BAND_DEG), 2);
}

export function optimizeSetup(req: OptimizerRequest): OptimizerResult {
  const { rider, current, constraints: c } = req;
  if (!(req.powerW > 0)) throw new RangeError("powerW must be positive");
  const steps = req.steps ?? 5;
  if (!Number.isInteger(steps) || steps < 2 || steps > 12) {
    throw new RangeError("steps must be an integer between 2 and 12");
  }
  const topN = req.topN ?? 10;
  if (!Number.isInteger(topN) || topN < 1) {
    throw new RangeError("topN must be a positive integer");
  }
  const maxPenalty = req.maxComfortPenaltyW ?? 10;
  if (!(maxPenalty >= 0)) {
    throw new RangeError("maxComfortPenaltyW must be non-negative");
  }
  const h = rider.heightM;
  const torsoM = rider.torsoLengthM ?? 0.3 * h;
  const armM = rider.armLengthM ?? 0.26 * h;
  const thighM = rider.thighLengthM ?? 0.245 * h;
  const shankM = rider.shankLengthM ?? 0.246 * h;
  const minTorso = c.minTorsoAngleDeg ?? 0;
  const maxTorso = c.maxTorsoAngleDeg ?? 90;
  const minHip = c.minHipAngleDeg ?? 0;
  const system = {
    ...req.conditions,
    massKg: rider.massKg + (req.bikeMassKg ?? 8),
  };
  const headRange = c.headUpDeg ?? { min: 0, max: 0 };
  const reachRange = c.uci
    ? { ...c.reachCm, max: Math.min(c.reachCm.max, UCI_MAX_REACH_CM) }
    : c.reachCm;
  if (reachRange.min > reachRange.max) {
    throw new RangeError("reach range is incompatible with UCI limit");
  }

  const baselineCda = estimateCdA({ ...rider, ...current });
  const baselineSpeed = speedForPower(req.powerW, {
    ...system,
    cda: baselineCda,
  });

  const saddles = grid(c.saddleHeightCm, steps, "saddleHeightCm");
  const reaches = grid(reachRange, steps, "reachCm");
  const drops = grid(c.barDropCm, steps, "barDropCm");
  const elbows = grid(c.elbowWidthM, steps, "elbowWidthM");
  const heads = grid(headRange, Math.min(steps, 3), "headUpDeg");

  const results: RankedSetup[] = [];
  let evaluated = 0;
  for (const saddleHeightCm of saddles) {
    // The hip angle offset depends only on saddle height.
    const d = saddleHeightCm / 100 - 2 * CRANK_M;
    const cosA = (thighM ** 2 + d ** 2 - shankM ** 2) / (2 * thighM * d);
    if (!(d > 0) || Math.abs(cosA) > 1) {
      evaluated += reaches.length * drops.length * elbows.length * heads.length;
      continue;
    }
    const thighElevation =
      (Math.acos(cosA) * 180) / Math.PI - HIP_PEDAL_LINE_DEG;
    for (const reachCm of reaches) {
      for (const barDropCm of drops) {
        let theta = NaN;
        let bestErr = Infinity;
        for (let t = 0; t <= 90; t += THETA_STEP_DEG) {
          const r = (t * Math.PI) / 180;
          const err = Math.abs(
            Math.hypot(
              torsoM * Math.cos(r) - reachCm / 100,
              torsoM * Math.sin(r) + barDropCm / 100,
            ) - armM,
          );
          if (err < bestErr) {
            bestErr = err;
            theta = t;
          }
        }
        for (const elbowWidthM of elbows) {
          for (const headUpDeg of heads) {
            evaluated++;
            if (bestErr > REACH_TOLERANCE_M) continue;
            const hipAngle = theta + thighElevation;
            if (theta < minTorso || theta > maxTorso || hipAngle < minHip) {
              continue;
            }
            const penalty = Math.min(
              maxPenalty,
              maxPenalty * (band(theta - minTorso) + band(hipAngle - minHip)) +
                SADDLE_PENALTY_W_PER_CM *
                  Math.abs(saddleHeightCm - current.saddleHeightCm),
            );
            const cda = estimateCdA({
              heightM: h,
              massKg: rider.massKg,
              torsoAngleDeg: theta,
              elbowWidthM,
              headUpDeg,
            });
            const ride = { ...system, cda };
            const net = Math.max(req.powerW - penalty, 0);
            results.push({
              setup: {
                saddleHeightCm,
                reachCm,
                barDropCm,
                elbowWidthM,
                headUpDeg,
              },
              torsoAngleDeg: theta,
              hipAngleDeg: hipAngle,
              cda,
              comfortPenaltyW: penalty,
              speedKph: speedForPower(req.powerW, ride) * 3.6,
              scoreKph: speedForPower(net, ride) * 3.6,
            });
          }
        }
      }
    }
  }
  if (results.length === 0) {
    throw new RangeError("no feasible setup satisfies the constraints");
  }
  // Array.prototype.sort is stable, so ties keep enumeration order.
  results.sort((a, b) => b.scoreKph - a.scoreKph);
  const best = results[0];
  return {
    best,
    baselineCda,
    baselineSpeedKph: baselineSpeed * 3.6,
    deltaCda: baselineCda - best.cda,
    wattsSaved:
      powerForSpeed(baselineSpeed, { ...system, cda: baselineCda }) -
      powerForSpeed(baselineSpeed, { ...system, cda: best.cda }),
    speedGainKph: best.speedKph - baselineSpeed * 3.6,
    evaluated,
    feasible: results.length,
    ranked: results.slice(0, topN),
  };
}
