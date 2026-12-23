import { describe, expect, it } from "vitest";
import {
  analyzeFit,
  computeAngles,
  generateCoachingCue,
  simulateAero,
} from "../src/index";

describe.each([
  ["geometry", computeAngles],
  ["fit", analyzeFit],
  ["coaching", generateCoachingCue],
  ["aero", simulateAero],
] as const)("%s", (_name, operation) => {
  it("round-trips the placeholder request", () => {
    expect(JSON.parse(operation('{"values":[1,2.5]}'))).toEqual({
      status: "placeholder",
      values: [1, 2.5],
    });
  });
});

it.each(["null", "[]", "{}", '{"values":[null]}', '{"values":[1e400]}', "{"])(
  "rejects invalid input %s",
  (input) => {
    expect(() => computeAngles(input)).toThrow();
  },
);
