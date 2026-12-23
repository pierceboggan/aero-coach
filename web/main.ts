import { computeAngles } from "../core/src/index";

const result = document.querySelector("#result");
if (!result) {
  throw new Error("Missing result element");
}
result.textContent = computeAngles(
  JSON.stringify({
    skeleton: {
      right: {
        hip: { x: 0, y: 0, confidence: 1 },
        knee: { x: 10, y: 0, confidence: 1 },
        ankle: { x: 10, y: 10, confidence: 1 },
      },
    },
  }),
);
