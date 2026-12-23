import { describe, expect, it } from "vitest";
import { analyzeFit } from "../src/index";
import { DEFAULT_TARGETS } from "../src/fit";
import { pedalFrames } from "./synthetic";

const call = (request: unknown) =>
  JSON.parse(analyzeFit(JSON.stringify(request)));

describe("cycle detection", () => {
  it("finds one cycle per revolution and the cadence", () => {
    const result = call({ frames: pedalFrames({ seconds: 6, cadence: 90 }) });
    // 9 revolutions, minus the partial strokes at each end.
    expect(result.cycleCount).toBeGreaterThanOrEqual(7);
    expect(result.cycleCount).toBeLessThanOrEqual(9);
    expect(result.cadenceRpm).toBeCloseTo(90, 0);
    for (const cycle of result.cycles) {
      expect(cycle.bdcTime).toBeLessThan(cycle.tdcTime);
      expect(cycle.tdcTime).toBeLessThan(cycle.endTime);
    }
  });

  it("is robust to bob and starting mid-stroke", () => {
    const result = call({
      frames: pedalFrames({ bob: 2, phase: 0.37, cadence: 70, seconds: 8 }),
    });
    expect(result.cycleCount).toBeGreaterThanOrEqual(6);
    expect(result.cadenceRpm).toBeCloseTo(70, 0);
  });

  it("reports insufficient data for a static rider", () => {
    const frames = pedalFrames({ cadence: 0 });
    const result = call({ frames });
    expect(result.cycleCount).toBe(0);
    expect(result.cadenceRpm).toBeNull();
    expect(result.summary.overall).toBe("insufficient_data");
  });

  it("reports insufficient data for under one full stroke", () => {
    const result = call({ frames: pedalFrames({ seconds: 0.5 }) });
    expect(result.summary.overall).toBe("insufficient_data");
  });
});

describe("fit report", () => {
  it("measures known geometry", () => {
    const { report } = call({ frames: pedalFrames({ fps: 120 }) });
    // Two 45 px limbs with the hip 86 px from the pedal at BDC and 52 px at TDC.
    expect(Math.abs(report.kneeExtensionBdc.value - 146.9)).toBeLessThan(1);
    expect(Math.abs(report.kneeFlexionTdc.value - 70.6)).toBeLessThan(1);
    expect(report.torsoAngle.value).toBeCloseTo(40, 0);
    expect(report.kneeExtensionBdc.status).toBe("in_range");
    expect(report.kneeFlexionTdc.status).toBe("in_range");
    expect(report.torsoAngle.status).toBe("in_range");
  });

  it("flags a saddle that is too high and too low", () => {
    const high = call({ frames: pedalFrames({ bbDrop: 71.5 }) });
    expect(high.report.kneeExtensionBdc.status).toBe("high");
    expect(high.summary.overall).toBe("needs_adjustment");
    expect(high.summary.adjustments).toContain("kneeExtensionBdc");
    const low = call({ frames: pedalFrames({ bbDrop: 62 }) });
    expect(low.report.kneeExtensionBdc.status).toBe("low");
  });

  it("applies custom targets", () => {
    const frames = pedalFrames();
    const result = call({
      frames,
      targets: { kneeExtensionBdc: { min: 150, max: 160 } },
    });
    expect(result.report.kneeExtensionBdc.target).toEqual({
      min: 150,
      max: 160,
    });
    expect(result.report.kneeExtensionBdc.status).toBe("low");
    expect(result.report.torsoAngle.target).toEqual(DEFAULT_TARGETS.torsoAngle);
  });

  it("marks metrics unknown when joints are missing", () => {
    const frames = pedalFrames().map((f) => {
      const right: Record<string, unknown> = { ...f.skeleton.right };
      delete right.elbow;
      return { ...f, skeleton: { right } };
    });
    const { report } = call({ frames });
    expect(report.elbowAngle.value).toBeNull();
    expect(report.elbowAngle.status).toBe("unknown");
  });
});

describe("validation", () => {
  it.each([
    {},
    { skeleton: {} },
    { frames: [] },
    { frames: pedalFrames({ seconds: 0.03 }) },
    { frames: pedalFrames(), targets: { bogus: { min: 1, max: 2 } } },
    { frames: pedalFrames(), targets: { torsoAngle: { min: 5, max: 1 } } },
    { frames: pedalFrames(), targets: [] },
  ])("rejects invalid request %#", (request) => {
    expect(() => analyzeFit(JSON.stringify(request))).toThrow();
  });
});
