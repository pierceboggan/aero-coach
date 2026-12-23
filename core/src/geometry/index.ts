import { computeAngles, DEFAULT_MIN_CONFIDENCE } from "./angles";
import { smoothFrames } from "./smoothing";
import {
  JOINT_NAMES,
  type AngleRequest,
  type AngleResponse,
  type Frame,
  type Skeleton,
  type SideJoints,
  type SmoothingOptions,
} from "./types";

export * from "./angles";
export * from "./smoothing";
export * from "./types";

type Obj = Record<string, unknown>;

const isObject = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function parseJoints(value: unknown, path: string): SideJoints | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isObject(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  const joints: SideJoints = {};
  for (const [name, point] of Object.entries(value)) {
    if (!(JOINT_NAMES as readonly string[]).includes(name)) {
      throw new TypeError(`${path}.${name} is not a known joint`);
    }
    if (
      !isObject(point) ||
      !isNumber(point.x) ||
      !isNumber(point.y) ||
      !isNumber(point.confidence) ||
      point.confidence < 0 ||
      point.confidence > 1
    ) {
      throw new TypeError(
        `${path}.${name} must have finite x, y and confidence in [0, 1]`,
      );
    }
    joints[name as keyof SideJoints] = {
      x: point.x,
      y: point.y,
      confidence: point.confidence,
    };
  }
  return joints;
}

function parseSkeleton(value: unknown, path: string): Skeleton {
  if (!isObject(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  const skeleton: Skeleton = {};
  const left = parseJoints(value.left, `${path}.left`);
  const right = parseJoints(value.right, `${path}.right`);
  if (left) skeleton.left = left;
  if (right) skeleton.right = right;
  return skeleton;
}

function parseSmoothing(value: unknown): SmoothingOptions | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isObject(value)) {
    throw new TypeError("smoothing must be an object");
  }
  const options: SmoothingOptions = {};
  for (const key of ["minCutoff", "beta", "dCutoff"] as const) {
    const option = value[key];
    if (option === undefined) continue;
    if (!isNumber(option) || option < 0 || (key !== "beta" && option === 0)) {
      throw new TypeError(`smoothing.${key} must be a positive number`);
    }
    options[key] = option;
  }
  return options;
}

function parseFrames(value: unknown): Frame[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError("frames must be a non-empty array");
  }
  let previous = -Infinity;
  return value.map((frame: unknown, i) => {
    if (!isObject(frame) || !isNumber(frame.timestamp)) {
      throw new TypeError(`frames[${i}] must have a finite timestamp`);
    }
    if (frame.timestamp <= previous) {
      throw new TypeError("frame timestamps must be strictly increasing");
    }
    previous = frame.timestamp;
    return {
      timestamp: frame.timestamp,
      skeleton: parseSkeleton(frame.skeleton, `frames[${i}].skeleton`),
    };
  });
}

export function parseAngleRequest(input: unknown): AngleRequest {
  if (!isObject(input)) {
    throw new TypeError("Expected a request object");
  }
  const hasSkeleton = input.skeleton !== undefined;
  const hasFrames = input.frames !== undefined;
  if (hasSkeleton === hasFrames) {
    throw new TypeError("Provide exactly one of skeleton or frames");
  }
  const { side, minConfidence } = input;
  if (
    side !== undefined &&
    side !== "left" &&
    side !== "right" &&
    side !== "auto"
  ) {
    throw new TypeError('side must be "left", "right" or "auto"');
  }
  if (
    minConfidence !== undefined &&
    (!isNumber(minConfidence) || minConfidence < 0 || minConfidence > 1)
  ) {
    throw new TypeError("minConfidence must be a number in [0, 1]");
  }
  return {
    skeleton: hasSkeleton
      ? parseSkeleton(input.skeleton, "skeleton")
      : undefined,
    frames: hasFrames ? parseFrames(input.frames) : undefined,
    side,
    minConfidence,
    smoothing: parseSmoothing(input.smoothing),
  };
}

export function geometry(request: AngleRequest): AngleResponse {
  const minConfidence = request.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  const side = request.side ?? "auto";

  if (request.frames) {
    const skeletons = smoothFrames(
      request.frames,
      request.smoothing,
      minConfidence,
    );
    // Resolve the side once from the final frame so the series is consistent.
    const resolved = computeAngles(
      skeletons[skeletons.length - 1],
      side,
      minConfidence,
    ).side;
    const series = skeletons.map(
      (skeleton) => computeAngles(skeleton, resolved, minConfidence).angles,
    );
    return {
      status: "ok",
      side: resolved,
      angles: series[series.length - 1],
      series,
    };
  }

  const { side: resolved, angles } = computeAngles(
    request.skeleton ?? {},
    side,
    minConfidence,
  );
  return { status: "ok", side: resolved, angles };
}
