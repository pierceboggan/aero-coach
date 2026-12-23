import { DEFAULT_MIN_CONFIDENCE } from "./angles";
import {
  JOINT_NAMES,
  type Frame,
  type Keypoint,
  type Side,
  type SideJoints,
  type SmoothingOptions,
  type Skeleton,
} from "./types";

const alpha = (cutoff: number, dt: number): number => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

/** One-Euro filter (Casiez et al. 2012) for a scalar signal. */
export class OneEuroFilter {
  private x: number | undefined;
  private dx = 0;
  private t = 0;

  constructor(
    private readonly minCutoff = 1,
    private readonly beta = 0.05,
    private readonly dCutoff = 1,
  ) {}

  filter(value: number, timestamp: number): number {
    if (this.x === undefined) {
      this.x = value;
      this.t = timestamp;
      return value;
    }
    const dt = timestamp - this.t;
    if (!(dt > 0)) {
      return this.x;
    }
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    this.t = timestamp;
    return this.x;
  }
}

interface KeypointFilter {
  x: OneEuroFilter;
  y: OneEuroFilter;
}

/**
 * Smooths each joint's coordinates over time. Keypoints below `minConfidence`
 * are passed through unfiltered so the gate downstream still rejects them
 * and they never pollute filter state.
 */
export function smoothFrames(
  frames: Frame[],
  options: SmoothingOptions = {},
  minConfidence = DEFAULT_MIN_CONFIDENCE,
): Skeleton[] {
  const { minCutoff, beta, dCutoff } = options;
  const filters = new Map<string, KeypointFilter>();

  return frames.map(({ timestamp, skeleton }) => {
    const out: Skeleton = {};
    for (const side of ["left", "right"] as Side[]) {
      const joints = skeleton[side];
      if (!joints) {
        continue;
      }
      const smoothed: SideJoints = {};
      for (const name of JOINT_NAMES) {
        const point = joints[name];
        if (!point) {
          continue;
        }
        if (point.confidence < minConfidence) {
          smoothed[name] = { ...point };
          continue;
        }
        const key = `${side}:${name}`;
        let filter = filters.get(key);
        if (!filter) {
          filter = {
            x: new OneEuroFilter(minCutoff, beta, dCutoff),
            y: new OneEuroFilter(minCutoff, beta, dCutoff),
          };
          filters.set(key, filter);
        }
        const result: Keypoint = {
          x: filter.x.filter(point.x, timestamp),
          y: filter.y.filter(point.y, timestamp),
          confidence: point.confidence,
        };
        smoothed[name] = result;
      }
      out[side] = smoothed;
    }
    return out;
  });
}
