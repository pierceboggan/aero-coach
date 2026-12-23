import { type RideParams, powerForSpeed, speedForPower } from "./physics";
import { type RiderPosition, estimateCdA } from "./cda";

export * from "./physics";
export * from "./cda";

export type AeroRequest =
  | { operation: "speedForPower"; powerW: number; ride: RideParams }
  | { operation: "powerForSpeed"; speedMs: number; ride: RideParams }
  | { operation: "estimateCdA"; position: RiderPosition };

export type AeroResponse =
  | { operation: "speedForPower"; speedMs: number; speedKph: number }
  | { operation: "powerForSpeed"; powerW: number }
  | { operation: "estimateCdA"; cda: number };

export function aero(request: AeroRequest): AeroResponse {
  switch (request.operation) {
    case "speedForPower": {
      const speedMs = speedForPower(request.powerW, request.ride);
      return { operation: request.operation, speedMs, speedKph: speedMs * 3.6 };
    }
    case "powerForSpeed":
      return {
        operation: request.operation,
        powerW: powerForSpeed(request.speedMs, request.ride),
      };
    case "estimateCdA":
      return {
        operation: request.operation,
        cda: estimateCdA(request.position),
      };
    default:
      throw new TypeError("Unknown aero operation");
  }
}
