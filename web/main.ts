import { analyzeFit } from "../core/src/index";
import type { FitResponse } from "../core/src/fit";

const LABELS: Record<string, string> = {
  kneeExtensionBdc: "Knee extension at BDC",
  kneeFlexionTdc: "Knee flexion at TDC",
  hipAngleRange: "Hip angle range",
  torsoAngle: "Torso angle",
  elbowAngle: "Elbow angle",
  shoulderAngle: "Shoulder angle",
};

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`Missing element #${id}`);
  }
  return found as T;
}

const errorBox = element("error");
const section = element("report");

function render(result: FitResponse): void {
  element("overall").textContent =
    `Overall: ${result.summary.overall.replace("_", " ")}`;
  element("message").textContent = result.summary.message;
  element("stats").textContent =
    `Side: ${result.side}; cycles: ${result.cycleCount}; cadence: ` +
    (result.cadenceRpm === null
      ? "n/a"
      : `${result.cadenceRpm.toFixed(0)} rpm`);
  const rows = element<HTMLTableSectionElement>("rows");
  rows.replaceChildren();
  for (const [name, metric] of Object.entries(result.report)) {
    const row = rows.insertRow();
    row.insertCell().textContent = LABELS[name] ?? name;
    row.insertCell().textContent =
      metric.value === null ? "n/a" : `${metric.value.toFixed(1)}°`;
    row.insertCell().textContent = `${metric.target.min}-${metric.target.max}°`;
    const status = row.insertCell();
    status.textContent = metric.status.replace("_", " ");
    status.className = metric.status;
  }
  section.hidden = false;
}

function analyze(json: string): void {
  errorBox.textContent = "";
  try {
    render(JSON.parse(analyzeFit(json)) as FitResponse);
  } catch (error) {
    section.hidden = true;
    errorBox.textContent =
      error instanceof Error ? error.message : String(error);
  }
}

element<HTMLInputElement>("file").addEventListener("change", (event) => {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) {
    void file.text().then(analyze);
  }
});

async function loadSample(): Promise<void> {
  const response = await fetch("/sample-keypoints.json");
  analyze(await response.text());
}

element("sample").addEventListener("click", () => void loadSample());
void loadSample();
