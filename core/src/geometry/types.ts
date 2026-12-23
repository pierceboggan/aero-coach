export const JOINT_NAMES = [
  "ear",
  "shoulder",
  "elbow",
  "wrist",
  "hip",
  "knee",
  "ankle",
  "heel",
  "toe",
] as const;

export type JointName = (typeof JOINT_NAMES)[number];

/** 2D image-space point (y grows downward) with detector confidence in [0, 1]. */
export interface Keypoint {
  x: number;
  y: number;
  confidence: number;
}

export type SideJoints = Partial<Record<JointName, Keypoint>>;

export interface Skeleton {
  left?: SideJoints;
  right?: SideJoints;
}

export type Side = "left" | "right";

export interface Frame {
  /** Seconds; must be strictly increasing across frames. */
  timestamp: number;
  skeleton: Skeleton;
}

export interface SmoothingOptions {
  minCutoff?: number;
  beta?: number;
  dCutoff?: number;
}

export interface AngleRequest {
  /** A single skeleton, or use `frames` for a temporal sequence. */
  skeleton?: Skeleton;
  frames?: Frame[];
  /** "auto" picks the side with the higher mean confidence. */
  side?: Side | "auto";
  /** Joints below this confidence are ignored. Defaults to 0.3. */
  minConfidence?: number;
  /** One-Euro filter parameters, applied only to `frames`. */
  smoothing?: SmoothingOptions;
}

/** Angles in degrees; null when a required joint is missing or low confidence. */
export interface AngleSet {
  /** Interior angle hip-knee-ankle (180 is a straight leg). */
  knee: number | null;
  /** Interior angle shoulder-hip-knee. */
  hip: number | null;
  /** Interior angle hip-shoulder-elbow (torso to upper arm). */
  shoulder: number | null;
  /** Interior angle shoulder-elbow-wrist. */
  elbow: number | null;
  /** Hip-to-shoulder line vs horizontal; positive when the shoulder is above the hip. */
  back: number | null;
  /** Interior angle knee-ankle-toe. */
  ankle: number | null;
}

export interface AngleResponse {
  status: "ok";
  side: Side;
  angles: AngleSet;
  /** Per-frame angles, present only when the request used `frames`. */
  series?: AngleSet[];
}
