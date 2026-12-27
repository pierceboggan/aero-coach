import { describe, expect, it } from "vitest";
import {
  airDensity,
  estimateCdA,
  powerForSpeed,
  speedForPower,
} from "../src/aero";
import { simulateAero } from "../src/index";

const ride = { cda: 0.32, massKg: 80 };
const rider = { heightM: 1.78, massKg: 75 };

describe("physics", () => {
  it("matches standard air density", () => {
    expect(airDensity()).toBeCloseTo(1.225, 3);
    expect(airDensity({ altitudeM: 1500 })).toBeLessThan(1.1);
    expect(airDensity({ temperatureC: 35 })).toBeLessThan(airDensity());
  });

  it("250 W flat with CdA 0.32 is roughly 40 km/h", () => {
    const kph = speedForPower(250, ride) * 3.6;
    expect(kph).toBeGreaterThan(35);
    expect(kph).toBeLessThan(42);
  });

  it("is monotonic in power, CdA, gradient and headwind", () => {
    expect(speedForPower(300, ride)).toBeGreaterThan(speedForPower(250, ride));
    expect(speedForPower(250, { ...ride, cda: 0.25 })).toBeGreaterThan(
      speedForPower(250, ride),
    );
    expect(speedForPower(250, { ...ride, gradient: 0.05 })).toBeLessThan(
      speedForPower(250, ride),
    );
    const wind = {
      ...ride,
      windSpeedMs: 5,
      windDirectionDeg: 0,
      headingDeg: 0,
    };
    expect(speedForPower(250, wind)).toBeLessThan(speedForPower(250, ride));
    expect(
      speedForPower(250, { ...wind, windDirectionDeg: 180 }),
    ).toBeGreaterThan(speedForPower(250, ride));
  });

  it("round-trips speed -> power -> speed", () => {
    const p = { ...ride, gradient: 0.03, windSpeedMs: 3, temperatureC: 25 };
    for (const v of [3, 8, 12, 15]) {
      expect(speedForPower(powerForSpeed(v, p), p)).toBeCloseTo(v, 6);
    }
  });

  it("rejects invalid input", () => {
    expect(() => speedForPower(-1, ride)).toThrow();
    expect(() => powerForSpeed(10, { ...ride, cda: 0 })).toThrow();
  });
});

describe("estimateCdA", () => {
  const hoods = estimateCdA({ ...rider, torsoAngleDeg: 45, elbowWidthM: 0.45 });
  const drops = estimateCdA({ ...rider, torsoAngleDeg: 35, elbowWidthM: 0.4 });
  const tt = estimateCdA({ ...rider, torsoAngleDeg: 10, elbowWidthM: 0.2 });

  it("falls in published ranges", () => {
    expect(hoods).toBeGreaterThanOrEqual(0.35);
    expect(hoods).toBeLessThanOrEqual(0.4);
    expect(drops).toBeGreaterThanOrEqual(0.3);
    expect(drops).toBeLessThanOrEqual(0.33);
    expect(tt).toBeGreaterThanOrEqual(0.2);
    expect(tt).toBeLessThanOrEqual(0.25);
  });

  it("is monotonic in torso angle, elbow width, head, and size", () => {
    const base = { ...rider, torsoAngleDeg: 35, elbowWidthM: 0.4 };
    const c = estimateCdA(base);
    expect(estimateCdA({ ...base, torsoAngleDeg: 45 })).toBeGreaterThan(c);
    expect(estimateCdA({ ...base, elbowWidthM: 0.5 })).toBeGreaterThan(c);
    expect(estimateCdA({ ...base, headUpDeg: 10 })).toBeGreaterThan(c);
    expect(estimateCdA({ ...base, massKg: 90 })).toBeGreaterThan(c);
  });

  it("rejects invalid positions", () => {
    expect(() =>
      estimateCdA({ ...rider, torsoAngleDeg: 120, elbowWidthM: 0.4 }),
    ).toThrow();
  });
});

describe("simulateAero JSON API", () => {
  it("dispatches operations", () => {
    const out = JSON.parse(
      simulateAero(
        JSON.stringify({ operation: "speedForPower", powerW: 250, ride }),
      ),
    );
    expect(out.speedKph).toBeCloseTo(out.speedMs * 3.6);
    const cda = JSON.parse(
      simulateAero(
        JSON.stringify({
          operation: "estimateCdA",
          position: { ...rider, torsoAngleDeg: 35, elbowWidthM: 0.4 },
        }),
      ),
    );
    expect(cda.cda).toBeGreaterThan(0.3);
  });

  it.each(["null", "[]", '{"operation":"nope"}', "{"])(
    "rejects %s",
    (input) => {
      expect(() => simulateAero(input)).toThrow();
    },
  );
});
