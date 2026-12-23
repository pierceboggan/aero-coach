const pt = (x: number, y: number, confidence = 1) => ({ x, y, confidence });
const rad = (deg: number) => (deg * Math.PI) / 180;

export interface PedalOptions {
  seconds?: number;
  fps?: number;
  cadence?: number;
  /** Bottom bracket depth below the hip; shorter means a more bent knee. */
  bbDrop?: number;
  /** Vertical rider bob in pixels. */
  bob?: number;
  /** Phase offset in revolutions so recordings can start mid-stroke. */
  phase?: number;
}

/** Rider facing right (y down) pedalling a circle; thigh and shank are both 45. */
export function pedalFrames(options: PedalOptions = {}) {
  const {
    seconds = 6,
    fps = 30,
    cadence = 90,
    bbDrop = 69,
    bob = 0,
    phase = 0,
  } = options;
  const crank = 17;
  const limb = 45;
  const frames = [];
  for (let i = 0; i < seconds * fps; i++) {
    const t = i / fps;
    const theta = 2 * Math.PI * (phase + (cadence / 60) * t);
    const dy = bob * Math.sin(2 * theta);
    const hip = pt(0, dy);
    const ankle = pt(
      crank * Math.sin(theta),
      dy + bbDrop - crank * Math.cos(theta),
    );
    const dist = Math.hypot(ankle.x, ankle.y - dy);
    const h = Math.sqrt(limb * limb - (dist / 2) ** 2);
    const ux = (ankle.x - hip.x) / dist;
    const uy = (ankle.y - hip.y) / dist;
    // Knee sits forward (positive x) of the hip-ankle line.
    const knee = pt(
      hip.x + (ankle.x - hip.x) / 2 + Math.abs(uy) * h,
      hip.y + (ankle.y - hip.y) / 2 - Math.sign(uy) * ux * h,
    );
    const back = rad(40);
    const shoulder = pt(Math.cos(back) * 50, dy - Math.sin(back) * 50);
    const elbow = pt(shoulder.x + 14, shoulder.y + 22);
    const wrist = pt(elbow.x + 20, elbow.y + 14);
    frames.push({
      timestamp: t,
      skeleton: {
        right: {
          shoulder,
          elbow,
          wrist,
          hip,
          knee,
          ankle,
          toe: pt(ankle.x + 8, ankle.y + 2),
        },
      },
    });
  }
  return frames;
}
