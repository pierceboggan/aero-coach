import { describe, expect, it } from "vitest";
import { computeAngles } from "../src/index";
import { OneEuroFilter } from "../src/geometry";

const pt = (x: number, y: number, confidence = 1) => ({ x, y, confidence });
const rad = (deg: number) => (deg * Math.PI) / 180;
const call = (request: unknown) =>
  JSON.parse(computeAngles(JSON.stringify(request)));

// Rider facing right, y down: hip at origin, torso leaning forward 40 degrees.
function rider(knee: number, back: number) {
  const hip = pt(0, 0);
  const shoulder = pt(Math.cos(rad(back)) * 50, -Math.sin(rad(back)) * 50);
  // Thigh points forward-down; shank rotated so the interior knee angle is `knee`.
  const thighDir = rad(45);
  const kneePt = pt(Math.cos(thighDir) * 40, Math.sin(thighDir) * 40);
  const shankDir = thighDir + Math.PI + rad(knee);
  const ankle = pt(
    kneePt.x + Math.cos(shankDir) * 40,
    kneePt.y + Math.sin(shankDir) * 40,
  );
  return { hip, shoulder, knee: kneePt, ankle };
}

describe("angle math", () => {
  it("computes known knee and back angles", () => {
    const joints = rider(110, 40);
    const { angles, side } = call({ skeleton: { right: joints } });
    expect(side).toBe("right");
    expect(angles.knee).toBeCloseTo(110, 6);
    expect(angles.back).toBeCloseTo(40, 6);
    expect(angles.hip).toBeCloseTo(85, 6);
  });

  it("computes elbow, shoulder and ankle angles", () => {
    const { angles } = call({
      skeleton: {
        left: {
          hip: pt(0, 0),
          shoulder: pt(0, -10),
          elbow: pt(10, -10),
          wrist: pt(10, 0),
          knee: pt(10, 10),
          ankle: pt(10, 20),
          toe: pt(20, 20),
        },
      },
      side: "left",
    });
    expect(angles.shoulder).toBeCloseTo(90, 6);
    expect(angles.elbow).toBeCloseTo(90, 6);
    expect(angles.ankle).toBeCloseTo(90, 6);
    expect(angles.back).toBeCloseTo(90, 6);
  });

  it("gives the same back angle regardless of facing direction", () => {
    const a = call({
      skeleton: { right: { hip: pt(0, 0), shoulder: pt(10, -10) } },
    });
    const b = call({
      skeleton: { right: { hip: pt(0, 0), shoulder: pt(-10, -10) } },
    });
    expect(a.angles.back).toBeCloseTo(45, 6);
    expect(b.angles.back).toBeCloseTo(45, 6);
  });
});

describe("side handling and gating", () => {
  const left = {
    hip: pt(0, 0, 0.9),
    knee: pt(10, 0, 0.9),
    ankle: pt(10, 10, 0.9),
  };
  const right = {
    hip: pt(0, 0, 0.4),
    knee: pt(10, 0, 0.4),
    ankle: pt(10, 5, 0.4),
  };

  it("auto picks the more confident side", () => {
    expect(call({ skeleton: { left, right } }).side).toBe("left");
    expect(call({ skeleton: { left, right }, side: "right" }).side).toBe(
      "right",
    );
  });

  it("returns null for low-confidence or missing joints", () => {
    const low = { ...left, knee: pt(10, 0, 0.1) };
    const { angles } = call({ skeleton: { left: low }, side: "left" });
    expect(angles.knee).toBeNull();
    expect(angles.elbow).toBeNull();
    expect(
      call({ skeleton: { left: low }, side: "left", minConfidence: 0 }).angles
        .knee,
    ).toBeCloseTo(90, 6);
  });
});

describe("smoothing", () => {
  const frames = (noise: (i: number) => number) =>
    Array.from({ length: 60 }, (_, i) => ({
      timestamp: i / 30,
      skeleton: {
        right: {
          hip: pt(0, 0),
          knee: pt(10, 0),
          ankle: pt(10 + noise(i), 10),
        },
      },
    }));
  const noise = (i: number) => (i % 2 === 0 ? 3 : -3);
  const jitter = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return Math.max(...v) - Math.min(...v);
  };

  it("reduces jitter from noisy input", () => {
    const raw = call({ frames: frames(noise), smoothing: { minCutoff: 1e6 } });
    const smooth = call({
      frames: frames(noise),
      smoothing: { minCutoff: 1, beta: 0 },
    });
    expect(raw.series).toHaveLength(60);
    const knee = (r: { series: { knee: number | null }[] }) =>
      r.series.slice(10).map((a) => a.knee);
    expect(jitter(knee(smooth))).toBeLessThan(jitter(knee(raw)) / 2);
    expect(smooth.angles).toEqual(smooth.series[59]);
  });

  it("tracks a genuine step change when beta is high", () => {
    const step = frames((i) => (i < 30 ? 0 : 10));
    const r = call({ frames: step, smoothing: { minCutoff: 1, beta: 5 } });
    expect(r.angles.knee).toBeCloseTo(
      call({
        skeleton: {
          right: {
            hip: pt(0, 0),
            knee: pt(10, 0),
            ankle: pt(20, 10),
          },
        },
      }).angles.knee,
      0,
    );
  });

  it("ignores low-confidence points in filter state", () => {
    const f = frames(() => 0);
    f[5].skeleton.right.ankle = pt(1000, 1000, 0.05);
    const r = call({ frames: f });
    expect(r.series[5].knee).toBeNull();
    expect(r.series[6].knee).toBeCloseTo(90, 6);
  });

  it("OneEuroFilter passes first sample and converges to constants", () => {
    const filter = new OneEuroFilter();
    expect(filter.filter(5, 0)).toBe(5);
    expect(filter.filter(5, 0.1)).toBeCloseTo(5, 9);
  });
});

describe("validation", () => {
  it.each([
    {},
    { skeleton: {}, frames: [] },
    { skeleton: { right: { hip: { x: 1, y: 2 } } } },
    { skeleton: { right: { hip: pt(0, 0, 2) } } },
    { skeleton: { right: { pelvis: pt(0, 0) } } },
    { skeleton: {}, side: "front" },
    { skeleton: {}, minConfidence: 5 },
    {
      frames: [
        { timestamp: 1, skeleton: {} },
        { timestamp: 1, skeleton: {} },
      ],
    },
    { values: [1, 2] },
  ])("rejects %j", (request) => {
    expect(() => computeAngles(JSON.stringify(request))).toThrow();
  });
});
