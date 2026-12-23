import type {
  AngleSet,
  JointName,
  Keypoint,
  Side,
  SideJoints,
  Skeleton,
} from "./types";

export const DEFAULT_MIN_CONFIDENCE = 0.3;

const RAD_TO_DEG = 180 / Math.PI;

/** Interior angle in degrees at `vertex` between rays to `a` and `b`; null if degenerate. */
export function interiorAngle(
  a: Keypoint,
  vertex: Keypoint,
  b: Keypoint,
): number | null {
  const ax = a.x - vertex.x;
  const ay = a.y - vertex.y;
  const bx = b.x - vertex.x;
  const by = b.y - vertex.y;
  if ((ax === 0 && ay === 0) || (bx === 0 && by === 0)) {
    return null;
  }
  return (
    Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * RAD_TO_DEG
  );
}

/** Angle of the line from `from` to `to` against horizontal, ignoring facing direction. */
export function angleFromHorizontal(
  from: Keypoint,
  to: Keypoint,
): number | null {
  const dx = Math.abs(to.x - from.x);
  const dy = from.y - to.y;
  if (dx === 0 && dy === 0) {
    return null;
  }
  return Math.atan2(dy, dx) * RAD_TO_DEG;
}

function usable(
  joints: SideJoints,
  name: JointName,
  minConfidence: number,
): Keypoint | undefined {
  const point = joints[name];
  return point && point.confidence >= minConfidence ? point : undefined;
}

export function computeSideAngles(
  joints: SideJoints,
  minConfidence = DEFAULT_MIN_CONFIDENCE,
): AngleSet {
  const get = (name: JointName) => usable(joints, name, minConfidence);
  const shoulder = get("shoulder");
  const elbow = get("elbow");
  const wrist = get("wrist");
  const hip = get("hip");
  const knee = get("knee");
  const ankle = get("ankle");
  const toe = get("toe");

  return {
    knee: hip && knee && ankle ? interiorAngle(hip, knee, ankle) : null,
    hip: shoulder && hip && knee ? interiorAngle(shoulder, hip, knee) : null,
    shoulder:
      hip && shoulder && elbow ? interiorAngle(hip, shoulder, elbow) : null,
    elbow:
      shoulder && elbow && wrist ? interiorAngle(shoulder, elbow, wrist) : null,
    back: hip && shoulder ? angleFromHorizontal(hip, shoulder) : null,
    ankle: knee && ankle && toe ? interiorAngle(knee, ankle, toe) : null,
  };
}

function meanConfidence(joints: SideJoints | undefined): number {
  const points = Object.values(joints ?? {});
  if (points.length === 0) {
    return 0;
  }
  return points.reduce((sum, p) => sum + p.confidence, 0) / points.length;
}

/** Picks the better-observed side; ties go to the right side. */
export function detectSide(skeleton: Skeleton): Side {
  return meanConfidence(skeleton.left) > meanConfidence(skeleton.right)
    ? "left"
    : "right";
}

export function computeAngles(
  skeleton: Skeleton,
  side: Side | "auto" = "auto",
  minConfidence = DEFAULT_MIN_CONFIDENCE,
): { side: Side; angles: AngleSet } {
  const resolved = side === "auto" ? detectSide(skeleton) : side;
  return {
    side: resolved,
    angles: computeSideAngles(skeleton[resolved] ?? {}, minConfidence),
  };
}
