import type {
  RouteDefinition,
  TrainDefinition,
  ScenarioDefinition,
} from "../../src/core/contracts";
export const syntheticRoute: RouteDefinition = {
  schemaVersion: 1,
  id: "synthetic-route",
  name: "Harbour test railway",
  speedLimitMps: 22.22,
  segments: [
    { id: "departure", lengthMeters: 250, curvaturePerMeter: 0, gradient: 0 },
    { id: "curve", lengthMeters: 300, curvaturePerMeter: 1 / 600, gradient: 0 },
    { id: "climb", lengthMeters: 200, curvaturePerMeter: 0, gradient: 0.015 },
    {
      id: "descent",
      lengthMeters: 200,
      curvaturePerMeter: 0,
      gradient: -0.015,
    },
    { id: "arrival", lengthMeters: 250, curvaturePerMeter: 0, gradient: 0 },
  ],
  stations: [
    {
      id: "origin",
      name: "Harbour",
      stopPositionMeters: 40,
      platformSide: "left",
      dwellSeconds: 3,
    },
    {
      id: "destination",
      name: "Hill Gardens",
      stopPositionMeters: 1100,
      platformSide: "left",
      dwellSeconds: 5,
    },
  ],
};
export const syntheticTrain: TrainDefinition = {
  schemaVersion: 1,
  id: "generic-emu",
  name: "Prototype EMU",
  massKg: 120000,
  maxPowerNotch: 4,
  maxBrakeNotch: 6,
  maxTractionForceN: 145000,
  maxBrakeForceN: 180000,
  rollingResistanceN: 2400,
  dragCoefficient: 8,
  maxSpeedMps: 27.78,
};
export const syntheticScenario: ScenarioDefinition = {
  schemaVersion: 1,
  id: "first-service",
  routeId: syntheticRoute.id,
  trainId: syntheticTrain.id,
  startPositionMeters: 40,
  destinationStationId: "destination",
};
