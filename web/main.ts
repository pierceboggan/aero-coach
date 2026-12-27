import { simulateAero } from "../core/src/index";

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing element ${selector}`);
  return found;
}

const form = el<HTMLFormElement>("#form");

function run(): void {
  const data = new FormData(form);
  const num = (name: string): number => Number(data.get(name));
  const range = (min: string, max: string) => ({
    min: num(min),
    max: num(max),
  });
  const request = {
    operation: "optimizeSetup",
    rider: { heightM: num("heightM"), massKg: num("massKg") },
    current: {
      torsoAngleDeg: num("torsoAngleDeg"),
      elbowWidthM: num("elbowWidthM"),
      saddleHeightCm: num("saddleHeightCm"),
    },
    constraints: {
      saddleHeightCm: range("saddleMin", "saddleMax"),
      reachCm: range("reachMin", "reachMax"),
      barDropCm: range("dropMin", "dropMax"),
      elbowWidthM: range("elbowMin", "elbowMax"),
      minTorsoAngleDeg: num("minTorsoAngleDeg"),
      minHipAngleDeg: num("minHipAngleDeg"),
      uci: data.get("uci") === "on",
    },
    powerW: num("powerW"),
    bikeMassKg: num("bikeMassKg"),
    conditions: {
      temperatureC: num("temperatureC"),
      altitudeM: num("altitudeM"),
      windSpeedMs: Math.abs(num("headwind")),
      windDirectionDeg: num("headwind") >= 0 ? 0 : 180,
      headingDeg: 0,
    },
  };
  const error = el<HTMLElement>("#error");
  const summary = el<HTMLElement>("#summary");
  const table = el<HTMLTableElement>("#ranked");
  try {
    const out = JSON.parse(simulateAero(JSON.stringify(request)));
    error.textContent = "";
    const b = out.best;
    summary.textContent =
      `Best: torso ${b.torsoAngleDeg.toFixed(1)} deg, hip ${b.hipAngleDeg.toFixed(1)} deg, ` +
      `saddle ${b.setup.saddleHeightCm.toFixed(1)} cm, reach ${b.setup.reachCm.toFixed(1)} cm, ` +
      `drop ${b.setup.barDropCm.toFixed(1)} cm, elbows ${b.setup.elbowWidthM.toFixed(2)} m. ` +
      `CdA ${out.baselineCda.toFixed(3)} -> ${b.cda.toFixed(3)} ` +
      `(delta ${out.deltaCda.toFixed(3)} m2), saves ${out.wattsSaved.toFixed(1)} W ` +
      `at ${out.baselineSpeedKph.toFixed(1)} km/h; ` +
      `${out.speedGainKph.toFixed(2)} km/h faster at ${request.powerW} W.`;
    const header =
      "<tr><th>#</th><th>Saddle</th><th>Reach</th><th>Drop</th><th>Elbows</th>" +
      "<th>Torso</th><th>Hip</th><th>CdA</th><th>Penalty W</th><th>km/h</th></tr>";
    const rows = out.ranked
      .map(
        (r: Record<string, any>, i: number) =>
          `<tr><td>${i + 1}</td><td>${r.setup.saddleHeightCm.toFixed(1)}</td>` +
          `<td>${r.setup.reachCm.toFixed(1)}</td><td>${r.setup.barDropCm.toFixed(1)}</td>` +
          `<td>${r.setup.elbowWidthM.toFixed(2)}</td><td>${r.torsoAngleDeg.toFixed(1)}</td>` +
          `<td>${r.hipAngleDeg.toFixed(1)}</td><td>${r.cda.toFixed(3)}</td>` +
          `<td>${r.comfortPenaltyW.toFixed(1)}</td><td>${r.scoreKph.toFixed(2)}</td></tr>`,
      )
      .join("");
    table.innerHTML = header + rows;
  } catch (e) {
    summary.textContent = "";
    table.innerHTML = "";
    error.textContent = e instanceof Error ? e.message : String(e);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run();
});
run();
