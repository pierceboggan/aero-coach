import { computeAngles } from "../core/src/index";

const result = document.querySelector("#result");
if (!result) {
  throw new Error("Missing result element");
}
result.textContent = computeAngles(JSON.stringify({ values: [1, 2] }));
