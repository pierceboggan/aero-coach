import type { MetricName, TargetRange, TargetRanges } from "./types";

/**
 * Default target ranges, in degrees, for a road-cycling position.
 *
 * Angles are interior angles from the geometry module (180 is straight), so
 * "knee extension 140-150" means 30-40 degrees of knee flexion at BDC.
 *
 * Sources (approximate, rounded to common published guidance; adjust through
 * the `targets` request field for the rider's discipline and goals):
 * - kneeExtensionBdc: 140-150, Retul fit guidance; matches Holmes et al.
 *   (1994) 25-35 degrees of flexion within about 5 degrees.
 * - kneeFlexionTdc: 65-75 interior angle at top dead centre, typical of
 *   Retul-style reports for road positions.
 * - hipAngleRange: 35-55 degrees of hip angle change per crank cycle,
 *   typical of Retul-style reports; larger swings suggest rocking or a saddle
 *   that is too high.
 * - torsoAngle: 35-50 degrees of back against horizontal (road fit range).
 * - elbowAngle: 150-170, slight bend to absorb shock (Retul guidance).
 * - shoulderAngle: 75-95 between torso and upper arm (Retul guidance).
 */
export const DEFAULT_TARGETS: Readonly<TargetRanges> = {
  kneeExtensionBdc: { min: 140, max: 150 },
  kneeFlexionTdc: { min: 65, max: 75 },
  hipAngleRange: { min: 35, max: 55 },
  torsoAngle: { min: 35, max: 50 },
  elbowAngle: { min: 150, max: 170 },
  shoulderAngle: { min: 75, max: 95 },
};

export function mergeTargets(
  overrides: Partial<Record<MetricName, TargetRange>> | undefined,
): TargetRanges {
  const merged: TargetRanges = { ...DEFAULT_TARGETS };
  for (const name of Object.keys(overrides ?? {}) as MetricName[]) {
    const range = overrides?.[name];
    if (range) merged[name] = { min: range.min, max: range.max };
  }
  return merged;
}
