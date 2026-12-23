import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync("../dist/aerocoach-core.js", "utf8");
const context = {};
runInNewContext(source, context);

for (const name of [
  "computeAngles",
  "analyzeFit",
  "generateCoachingCue",
  "simulateAero",
]) {
  const result = context.AeroCoachCore[name]('{"values":[1,2.5]}');
  assert.deepEqual(JSON.parse(result), {
    status: "placeholder",
    values: [1, 2.5],
  });
  assert.throws(() => context.AeroCoachCore[name]('{"values":[null]}'));
}
