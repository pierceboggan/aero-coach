import type {
  AngleRequest,
  AngleSet,
  Side,
  SmoothingOptions,
} from "../geometry";

export const METRIC_NAMES = [
  "kneeExtensionBdc",
  "kneeFlexionTdc",
  "hipAngleRange",
  "torsoAngle",
  "elbowAngle",
  "shoulderAngle",
] as const;

export type MetricName = (typeof METRIC_NAMES)[number];

export interface TargetRange {
  /** Degrees, inclusive. */
  min: number;
  max: number;
}

export type TargetRanges = Record<MetricName, TargetRange>;

export interface FitRequest {
  /** Smoothed with a One-Euro filter; at least two frames, increasing timestamps. */
  frames: NonNullable<AngleRequest["frames"]>;
  side?: Side | "auto";
  minConfidence?: number;
  smoothing?: SmoothingOptions;
  /** Per-metric overrides merged over the default targets. */
  targets?: Partial<Record<MetricName, TargetRange>>;
}

export type CycleMetrics = Record<MetricName, number | null>;

export interface PedalCycle {
  /** Seconds; a cycle runs from one bottom dead centre to the next. */
  startTime: number;
  endTime: number;
  bdcTime: number;
  tdcTime: number;
  /** Frame indices into the request `frames`. */
  startFrame: number;
  endFrame: number;
  metrics: CycleMetrics;
}

export type MetricStatus = "low" | "in_range" | "high" | "unknown";

export interface MetricReport {
  /** Median across cycles; null when no cycle produced a value. */
  value: number | null;
  target: TargetRange;
  status: MetricStatus;
}

export interface FitSummary {
  overall: "good" | "needs_adjustment" | "insufficient_data";
  inRange: number;
  outOfRange: number;
  unknown: number;
  /** Metrics that are low or high. */
  adjustments: MetricName[];
  message: string;
}

export interface FitResponse {
  status: "ok";
  side: Side;
  cycleCount: number;
  /** Mean cadence over complete cycles; null when there are none. */
  cadenceRpm: number | null;
  cycles: PedalCycle[];
  report: Record<MetricName, MetricReport>;
  summary: FitSummary;
}

export type { AngleSet };
