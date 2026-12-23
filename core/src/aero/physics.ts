/**
 * Steady-state cycling power <-> speed model.
 *
 * P_pedal = [ 0.5*rho*CdA*v_air*|v_air| + Crr*m*g*cos(theta) + m*g*sin(theta) ] * v / (1 - loss)
 *
 * Assumptions (standard Martin et al. 1998 style model):
 * - v_air = v_ground + headwind, where headwind is the wind component along
 *   the direction of travel (negative for a tailwind).
 * - Crr is constant (no speed dependence); typical road tyres 0.003-0.005.
 * - Drivetrain loss is a constant fraction of pedal power (default 2.5%).
 * - Gradient is rise/run (0.05 = 5%); theta = atan(gradient).
 * - Rotational inertia and acceleration are ignored (steady state).
 */

export const GRAVITY = 9.80665;
const R_DRY_AIR = 287.058;
const R_VAPOR = 461.495;
const SEA_LEVEL_PRESSURE_PA = 101325;

export interface Environment {
  temperatureC?: number;
  altitudeM?: number;
  /** Absolute pressure in Pa; overrides the altitude-based estimate. */
  pressurePa?: number;
  /** Relative humidity, 0-1. Defaults to 0 (dry air, 1.225 kg/m^3 at 15 C sea level). */
  relativeHumidity?: number;
}

export interface RideParams extends Environment {
  cda: number;
  /** Total system mass (rider + bike + kit) in kg. */
  massKg: number;
  crr?: number;
  drivetrainLoss?: number;
  gradient?: number;
  windSpeedMs?: number;
  /** Direction the wind blows FROM, degrees clockwise from north. */
  windDirectionDeg?: number;
  /** Direction of travel, degrees clockwise from north. */
  headingDeg?: number;
}

/** Air density (kg/m^3) from temperature, altitude/pressure and humidity. */
export function airDensity(env: Environment = {}): number {
  const tC = env.temperatureC ?? 15;
  const altitude = env.altitudeM ?? 0;
  // International Standard Atmosphere barometric formula.
  const pressure =
    env.pressurePa ??
    SEA_LEVEL_PRESSURE_PA * Math.pow(1 - 2.25577e-5 * altitude, 5.25588);
  const rh = env.relativeHumidity ?? 0;
  const tK = tC + 273.15;
  // Magnus approximation for saturation vapour pressure (Pa).
  const saturation = 610.94 * Math.exp((17.625 * tC) / (tC + 243.04));
  const vapor = Math.min(Math.max(rh, 0), 1) * saturation;
  return (pressure - vapor) / (R_DRY_AIR * tK) + vapor / (R_VAPOR * tK);
}

/** Wind component opposing travel (m/s); negative is a tailwind. */
export function headwind(p: RideParams): number {
  const speed = p.windSpeedMs ?? 0;
  if (speed === 0) return 0;
  const angle =
    (((p.windDirectionDeg ?? 0) - (p.headingDeg ?? 0)) * Math.PI) / 180;
  return speed * Math.cos(angle);
}

function validate(p: RideParams): void {
  if (!(p.cda > 0)) throw new RangeError("cda must be positive");
  if (!(p.massKg > 0)) throw new RangeError("massKg must be positive");
  const loss = p.drivetrainLoss ?? 0.025;
  if (!(loss >= 0 && loss < 1)) {
    throw new RangeError("drivetrainLoss must be in [0, 1)");
  }
}

/** Pedal power (W) needed to hold ground speed `speedMs` (m/s). */
export function powerForSpeed(speedMs: number, p: RideParams): number {
  validate(p);
  if (!Number.isFinite(speedMs) || speedMs < 0) {
    throw new RangeError("speedMs must be a non-negative number");
  }
  const rho = airDensity(p);
  const theta = Math.atan(p.gradient ?? 0);
  const vAir = speedMs + headwind(p);
  const aero = 0.5 * rho * p.cda * vAir * Math.abs(vAir);
  const rolling = (p.crr ?? 0.004) * p.massKg * GRAVITY * Math.cos(theta);
  const grade = p.massKg * GRAVITY * Math.sin(theta);
  const wheel = (aero + rolling + grade) * speedMs;
  return wheel / (1 - (p.drivetrainLoss ?? 0.025));
}

/**
 * Ground speed (m/s) sustained by pedal power `powerW`, by bisection.
 * Assumes power is increasing in speed over [0, 40 m/s]; with a strong
 * tailwind this holds above the wind speed, which is where solutions lie for
 * realistic inputs.
 */
export function speedForPower(powerW: number, p: RideParams): number {
  validate(p);
  if (!Number.isFinite(powerW) || powerW < 0) {
    throw new RangeError("powerW must be a non-negative number");
  }
  if (powerW === 0) return 0;
  let lo = 0;
  let hi = 40;
  if (powerForSpeed(hi, p) < powerW) {
    throw new RangeError("power exceeds the solver range (40 m/s)");
  }
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (powerForSpeed(mid, p) < powerW) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
