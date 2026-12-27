import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync("../dist/aerocoach-core.js", "utf8");
const context = {};
runInNewContext(source, context);

for (const name of ["analyzeFit", "generateCoachingCue"]) {
  const result = context.AeroCoachCore[name]('{"values":[1,2.5]}');
  assert.deepEqual(JSON.parse(result), {
    status: "placeholder",
    values: [1, 2.5],
  });
  assert.throws(() => context.AeroCoachCore[name]('{"values":[null]}'));
}

const skeleton = {
  right: {
    hip: { x: 0, y: 0, confidence: 1 },
    knee: { x: 10, y: 0, confidence: 1 },
    ankle: { x: 10, y: 10, confidence: 1 },
  },
};
const geometry = JSON.parse(
  context.AeroCoachCore.computeAngles(JSON.stringify({ skeleton })),
);
assert.equal(geometry.status, "ok");
assert.equal(geometry.side, "right");
assert.ok(Math.abs(geometry.angles.knee - 90) < 1e-9);
assert.throws(() => context.AeroCoachCore.computeAngles('{"values":[1]}'));

const aero = JSON.parse(
  context.AeroCoachCore.simulateAero(
    '{"operation":"powerForSpeed","speedMs":11,"ride":{"cda":0.32,"massKg":80}}',
  ),
);
assert.ok(aero.powerW > 250 && aero.powerW < 350);
assert.throws(() => context.AeroCoachCore.simulateAero('{"operation":"x"}'));

const optimized = JSON.parse(
  context.AeroCoachCore.simulateAero(
    JSON.stringify({
      operation: "optimizeSetup",
      rider: { heightM: 1.78, massKg: 75 },
      current: { torsoAngleDeg: 45, elbowWidthM: 0.4, saddleHeightCm: 74 },
      constraints: {
        saddleHeightCm: { min: 72, max: 76 },
        reachCm: { min: 50, max: 70 },
        barDropCm: { min: 4, max: 14 },
        elbowWidthM: { min: 0.2, max: 0.4 },
      },
      powerW: 250,
    }),
  ),
);
assert.ok(optimized.deltaCda > 0 && optimized.ranked.length > 0);
