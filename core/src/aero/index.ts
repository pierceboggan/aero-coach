import { type RideParams, powerForSpeed, speedForPower } from "./physics";
import { type RiderPosition, estimateCdA } from "./cda";
import {
  type OptimizerRequest,
  type OptimizerResult,
  optimizeSetup,
} from "./optimizer";

export * from "./physics";
export * from "./cda";
export * from "./optimizer";

export type AeroRequest =
  | { operation: "speedForPower"; powerW: number; ride: RideParams }
  | { operation: "powerForSpeed"; speedMs: number; ride: RideParams }
  | { operation: "estimateCdA"; position: RiderPosition }
  | ({ operation: "optimizeSetup" } & OptimizerRequest);

export type AeroResponse =
  | { operation: "speedForPower"; speedMs: number; speedKph: number }
  | { operation: "powerForSpeed"; powerW: number }
  | { operation: "estimateCdA"; cda: number }
  | ({ operation: "optimizeSetup" } & OptimizerResult);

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
    case "optimizeSetup": {
      const { operation, ...rest } = request;
      return { operation, ...optimizeSetup(rest) };
    }
    default:
      throw new TypeError("Unknown aero operation");
  }
}
