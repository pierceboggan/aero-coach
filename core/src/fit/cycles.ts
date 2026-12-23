import { computeAngles, detectSide, smoothFrames } from "../geometry";
import type { AngleSet, Frame, Side } from "../geometry";
import type { CycleMetrics, PedalCycle } from "./types";

/** Hysteresis band, as a fraction of the vertical range, around the midpoint. */
const BAND = 0.25;
/** The ankle must travel at least this many thigh lengths to count as pedalling. */
const MIN_TRAVEL_THIGHS = 0.2;

interface Segment {
  high: boolean;
  /** Index into the usable samples. */
  extreme: number;
}

const median = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export { median };

const present = (values: (number | null)[]): number[] =>
  values.filter((v): v is number => v !== null);

const mean = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, v) => sum + v, 0) / values.length;

function cycleMetrics(
  series: AngleSet[],
  start: number,
  end: number,
  bdc: number,
  tdc: number,
): CycleMetrics {
  const window = series.slice(start, end + 1);
  const hip = present(window.map((a) => a.hip));
  return {
    kneeExtensionBdc: series[bdc].knee,
    kneeFlexionTdc: series[tdc].knee,
    hipAngleRange: hip.length > 1 ? Math.max(...hip) - Math.min(...hip) : null,
    torsoAngle: mean(present(window.map((a) => a.back))),
    elbowAngle: mean(present(window.map((a) => a.elbow))),
    shoulderAngle: mean(present(window.map((a) => a.shoulder))),
  };
}

export interface CycleAnalysis {
  side: Side;
  cycles: PedalCycle[];
}

/**
 * Finds bottom dead centre (ankle lowest on screen, relative to the hip) and
 * top dead centre, then measures each BDC-to-BDC cycle. The first and last
 * partial strokes are discarded.
 */
export function detectCycles(
  frames: Frame[],
  side: Side | "auto",
  minConfidence: number,
  smoothing?: Parameters<typeof smoothFrames>[1],
): CycleAnalysis {
  const skeletons = smoothFrames(frames, smoothing, minConfidence);
  const resolved =
    side === "auto" ? detectSide(skeletons[skeletons.length - 1]) : side;
  const series = skeletons.map(
    (s) => computeAngles(s, resolved, minConfidence).angles,
  );

  // Vertical ankle position relative to the hip cancels out rider bob.
  const samples: { frame: number; y: number }[] = [];
  const thighs: number[] = [];
  skeletons.forEach((skeleton, frame) => {
    const joints = skeleton[resolved];
    const ankle = joints?.ankle;
    if (!joints || !ankle || ankle.confidence < minConfidence) return;
    const hip = joints.hip;
    const hipOk = hip && hip.confidence >= minConfidence;
    samples.push({ frame, y: ankle.y - (hipOk ? hip.y : 0) });
    const knee = joints.knee;
    if (hipOk && knee && knee.confidence >= minConfidence) {
      thighs.push(Math.hypot(hip.x - knee.x, hip.y - knee.y));
    }
  });
  if (samples.length < 3) return { side: resolved, cycles: [] };

  const ys = samples.map((s) => s.y);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const range = hi - lo;
  const thigh = median(thighs);
  if (range <= 0 || (thigh !== null && range < MIN_TRAVEL_THIGHS * thigh)) {
    return { side: resolved, cycles: [] };
  }

  const upper = lo + range * (0.5 + BAND);
  const lower = lo + range * (0.5 - BAND);
  const segments: Segment[] = [];
  samples.forEach((sample, i) => {
    const last = segments[segments.length - 1];
    let high: boolean;
    if (sample.y >= upper) high = true;
    else if (sample.y <= lower) high = false;
    else return;
    if (!last || last.high !== high) {
      segments.push({ high, extreme: i });
    } else if (
      high ? sample.y > ys[last.extreme] : sample.y < ys[last.extreme]
    ) {
      last.extreme = i;
    }
  });

  // Drop the first and last segments: they may be cut off by the recording.
  const inner = segments.slice(1, -1);
  const cycles: PedalCycle[] = [];
  for (let i = 0; i + 2 < inner.length; i++) {
    const [a, mid, b] = [inner[i], inner[i + 1], inner[i + 2]];
    if (!a.high || mid.high || !b.high) continue;
    const start = samples[a.extreme].frame;
    const tdc = samples[mid.extreme].frame;
    const end = samples[b.extreme].frame;
    cycles.push({
      startTime: frames[start].timestamp,
      endTime: frames[end].timestamp,
      bdcTime: frames[start].timestamp,
      tdcTime: frames[tdc].timestamp,
      startFrame: start,
      endFrame: end,
      metrics: cycleMetrics(series, start, end, start, tdc),
    });
  }
  return { side: resolved, cycles };
}
