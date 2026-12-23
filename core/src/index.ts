import { aero } from "./aero";
import { coaching } from "./coaching";
import { fit, parseFitRequest } from "./fit";
import { geometry, parseAngleRequest } from "./geometry";
import type { CoreRequest, CoreResponse } from "./types";

function invoke(
  json: string,
  operation: (request: CoreRequest) => CoreResponse,
): string {
  const parsed: unknown = JSON.parse(json);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed) ||
    !("values" in parsed) ||
    !Array.isArray(parsed.values) ||
    !parsed.values.every(
      (value: unknown) => typeof value === "number" && Number.isFinite(value),
    )
  ) {
    throw new TypeError(
      "Expected an object with a values array of finite numbers",
    );
  }
  return JSON.stringify(operation({ values: parsed.values }));
}

export const computeAngles = (json: string): string =>
  JSON.stringify(geometry(parseAngleRequest(JSON.parse(json))));
export const analyzeFit = (json: string): string =>
  JSON.stringify(fit(parseFitRequest(JSON.parse(json))));
export const generateCoachingCue = (json: string): string =>
  invoke(json, coaching);
export const simulateAero = (json: string): string => invoke(json, aero);
