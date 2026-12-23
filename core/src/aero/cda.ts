/**
 * Parametric RiderPosition -> CdA (m^2) estimator.
 *
 * CdA = BSA * (BASE + TORSO_SLOPE * torsoAngleDeg) * elbowFactor + HEAD_SLOPE * headUpDeg
 *
 * Assumptions and sources:
 * - BSA: DuBois & DuBois (1916) body surface area, 0.007184*H(cm)^0.725*M(kg)^0.425.
 *   Frontal area scales with BSA (Heil 2002; Martin et al. 1998 use the same
 *   height/mass scaling for frontal area).
 * - Torso angle (degrees above horizontal): a lower torso presents less frontal
 *   area. CdA is modelled as linear in torso angle, because wind-tunnel studies
 *   (Garcia-Lopez et al. 2008; Barry et al. 2015; Chowdhury 2012) show roughly
 *   linear CdA change over the usable range of 10-50 degrees.
 * - Elbow width (m between elbows): +4% CdA per +0.1 m about a 0.35 m reference,
 *   a simple approximation of the arm-width frontal area effect (Barry 2015).
 * - Head position (degrees raised above the neutral aligned-with-back line):
 *   +0.0006 m^2 per degree raised; lowered heads reduce CdA by the same slope
 *   (Underwood & Jermy 2012 report head position as a secondary effect).
 * - Coefficients were calibrated so a 1.78 m / 75 kg rider gives roughly the
 *   published ranges: upright hoods 0.35-0.40, drops 0.30-0.33, TT 0.20-0.25 m^2
 *   (Martin et al. 1998; Debraux et al. 2011 review; Garcia-Lopez 2008).
 * - Includes rider, bike, helmet and kit as a single lumped value. It is an
 *   estimate (+-0.02 m^2), not a substitute for field or tunnel testing.
 */

export interface RiderPosition {
  heightM: number;
  massKg: number;
  /** Torso angle above horizontal, degrees (about 10 TT, 35 drops, 45 hoods). */
  torsoAngleDeg: number;
  /** Distance between elbows/forearm contact points, metres. */
  elbowWidthM: number;
  /** Head raised above neutral (aligned with back), degrees; negative = tucked. */
  headUpDeg?: number;
}

const BASE = 0.092;
const TORSO_SLOPE = 0.0021;
const ELBOW_REFERENCE_M = 0.35;
const ELBOW_SLOPE_PER_M = 0.4;
const HEAD_SLOPE = 0.0006;
const MIN_CDA = 0.12;

/** DuBois body surface area in m^2. */
export function bodySurfaceArea(heightM: number, massKg: number): number {
  return 0.007184 * Math.pow(heightM * 100, 0.725) * Math.pow(massKg, 0.425);
}

export function estimateCdA(position: RiderPosition): number {
  const { heightM, massKg, torsoAngleDeg, elbowWidthM } = position;
  if (!(heightM > 0 && heightM < 2.5)) {
    throw new RangeError("heightM must be between 0 and 2.5");
  }
  if (!(massKg > 0)) throw new RangeError("massKg must be positive");
  if (!(torsoAngleDeg >= 0 && torsoAngleDeg <= 90)) {
    throw new RangeError("torsoAngleDeg must be between 0 and 90");
  }
  if (!(elbowWidthM > 0 && elbowWidthM <= 1)) {
    throw new RangeError("elbowWidthM must be in (0, 1]");
  }
  const elbowFactor = 1 + ELBOW_SLOPE_PER_M * (elbowWidthM - ELBOW_REFERENCE_M);
  const cda =
    bodySurfaceArea(heightM, massKg) *
      (BASE + TORSO_SLOPE * torsoAngleDeg) *
      elbowFactor +
    HEAD_SLOPE * (position.headUpDeg ?? 0);
  return Math.max(cda, MIN_CDA);
}
