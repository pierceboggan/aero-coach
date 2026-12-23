import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync("../dist/aerocoach-core.js", "utf8");
const context = {};
runInNewContext(source, context);

for (const name of ["generateCoachingCue", "simulateAero"]) {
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

assert.throws(() => context.AeroCoachCore.analyzeFit('{"values":[1]}'));
const fitFrames = Array.from({ length: 120 }, (_, i) => {
  const theta = (2 * Math.PI * 1.5 * i) / 30;
  const ankle = { x: 17 * Math.sin(theta), y: 69 - 17 * Math.cos(theta) };
  return {
    timestamp: i / 30,
    skeleton: {
      right: {
        hip: { x: 0, y: 0, confidence: 1 },
        knee: { x: 30, y: ankle.y / 2, confidence: 1 },
        ankle: { ...ankle, confidence: 1 },
      },
    },
  };
});
const fit = JSON.parse(
  context.AeroCoachCore.analyzeFit(JSON.stringify({ frames: fitFrames })),
);
assert.equal(fit.status, "ok");
assert.ok(fit.cycleCount >= 4);
assert.ok(Math.abs(fit.cadenceRpm - 90) < 1);
