import { DEFAULT_MIN_CONFIDENCE, parseAngleRequest } from "../geometry";
import { detectCycles, median } from "./cycles";
import { mergeTargets } from "./targets";
import {
  METRIC_NAMES,
  type FitRequest,
  type FitResponse,
  type FitSummary,
  type MetricName,
  type MetricReport,
  type MetricStatus,
  type TargetRange,
} from "./types";

export * from "./cycles";
export * from "./targets";
export * from "./types";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseTargets(
  value: unknown,
): Partial<Record<MetricName, TargetRange>> | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw new TypeError("targets must be an object");
  const targets: Partial<Record<MetricName, TargetRange>> = {};
  for (const [name, range] of Object.entries(value)) {
    if (!(METRIC_NAMES as readonly string[]).includes(name)) {
      throw new TypeError(`targets.${name} is not a known metric`);
    }
    if (
      !isObject(range) ||
      typeof range.min !== "number" ||
      typeof range.max !== "number" ||
      !Number.isFinite(range.min) ||
      !Number.isFinite(range.max) ||
      range.min > range.max
    ) {
      throw new TypeError(
        `targets.${name} must be {min, max} with finite min <= max`,
      );
    }
    targets[name as MetricName] = { min: range.min, max: range.max };
  }
  return targets;
}

export function parseFitRequest(input: unknown): FitRequest {
  const parsed = parseAngleRequest(input);
  if (!parsed.frames || parsed.frames.length < 2) {
    throw new TypeError("frames must contain at least two frames");
  }
  return {
    frames: parsed.frames,
    side: parsed.side,
    minConfidence: parsed.minConfidence,
    smoothing: parsed.smoothing,
    targets: parseTargets((input as Record<string, unknown>).targets),
  };
}

function classify(value: number | null, target: TargetRange): MetricStatus {
  if (value === null) return "unknown";
  if (value < target.min) return "low";
  if (value > target.max) return "high";
  return "in_range";
}

function summarize(
  report: Record<MetricName, MetricReport>,
  cycleCount: number,
): FitSummary {
  const names = Object.keys(report) as MetricName[];
  const adjustments = names.filter(
    (n) => report[n].status === "low" || report[n].status === "high",
  );
  const inRange = names.filter((n) => report[n].status === "in_range").length;
  const unknown = names.filter((n) => report[n].status === "unknown").length;
  const overall =
    cycleCount === 0 || inRange + adjustments.length === 0
      ? "insufficient_data"
      : adjustments.length === 0
        ? "good"
        : "needs_adjustment";
  const message =
    overall === "insufficient_data"
      ? "Not enough pedalling data to assess fit; record several full pedal strokes with the side of the rider visible."
      : overall === "good"
        ? `All ${inRange} measured metrics are within target.`
        : `${adjustments.length} of ${inRange + adjustments.length} measured metrics are out of range: ${adjustments
            .map((n) => `${n} (${report[n].status})`)
            .join(", ")}.`;
  return {
    overall,
    inRange,
    outOfRange: adjustments.length,
    unknown,
    adjustments,
    message,
  };
}

export function fit(request: FitRequest): FitResponse {
  const { side, cycles } = detectCycles(
    request.frames,
    request.side ?? "auto",
    request.minConfidence ?? DEFAULT_MIN_CONFIDENCE,
    request.smoothing,
  );
  const targets = mergeTargets(request.targets);
  const report = {} as Record<MetricName, MetricReport>;
  for (const name of METRIC_NAMES) {
    const values = cycles
      .map((c) => c.metrics[name])
      .filter((v): v is number => v !== null);
    const value = median(values);
    report[name] = {
      value,
      target: targets[name],
      status: classify(value, targets[name]),
    };
  }
  const durations = cycles.map((c) => c.endTime - c.startTime);
  const meanDuration =
    durations.length === 0
      ? null
      : durations.reduce((a, b) => a + b, 0) / durations.length;
  return {
    status: "ok",
    side,
    cycleCount: cycles.length,
    cadenceRpm: meanDuration ? 60 / meanDuration : null,
    cycles,
    report,
    summary: summarize(report, cycles.length),
  };
}
