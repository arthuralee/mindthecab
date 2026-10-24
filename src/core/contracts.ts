/** M1 schema. SI units; chainage is 3D arc length. +Z forward, +Y up, +X right. */
export interface Vector3 {
  x: number;
  y: number;
  z: number;
}
export interface TrackPosition {
  distanceMeters: number;
}
export interface TrackSegment {
  id: string;
  lengthMeters: number;
  curvaturePerMeter: number;
  gradient: number;
}
export interface StationDefinition {
  id: string;
  name: string;
  stopPositionMeters: number;
  platformSide: "left" | "right";
  dwellSeconds: number;
}
export interface RouteDefinition {
  schemaVersion: 1;
  id: string;
  name: string;
  segments: TrackSegment[];
  stations: StationDefinition[];
  speedLimitMps: number;
}
export interface TrainDefinition {
  schemaVersion: 1;
  id: string;
  name: string;
  massKg: number;
  maxPowerNotch: number;
  maxBrakeNotch: number;
  maxTractionForceN: number;
  maxBrakeForceN: number;
  rollingResistanceN: number;
  dragCoefficient: number;
  maxSpeedMps: number;
}
export interface ScenarioDefinition {
  schemaVersion: 1;
  id: string;
  routeId: string;
  trainId: string;
  startPositionMeters: number;
  destinationStationId: string;
}
export interface TrackSample extends TrackPosition {
  position: Vector3;
  tangent: Vector3;
  headingRadians: number;
  pitchRadians: number;
  gradient: number;
  segmentId: string;
}
export type DriverCommand =
  | { type: "setPower"; notch: number }
  | { type: "setBrake"; notch: number }
  | { type: "toggleDoors" | "pause" | "resume" | "reset" };
export interface TickCommand {
  tick: number;
  command: DriverCommand;
}
export interface SimulationState {
  tick: number;
  timeSeconds: number;
  positionMeters: number;
  speedMps: number;
  accelerationMps2: number;
  powerNotch: number;
  brakeNotch: number;
  doorsOpen: boolean;
  paused: boolean;
  phase: "boarding" | "driving" | "arrived" | "completed";
  dwellSeconds: number;
  stopErrorMeters: number | null;
}
export type SimulationSnapshot = Readonly<SimulationState>;
export interface SimulationEvent {
  tick: number;
  type: "departed" | "arrived" | "completed" | "reset";
  stationId?: string;
}
