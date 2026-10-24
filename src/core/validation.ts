import type {
  RouteDefinition,
  TrainDefinition,
  ScenarioDefinition,
} from "./contracts";
import { routeLength } from "./track";
function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}
function obj(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(path, "expected object");
  return value as Record<string, unknown>;
}
function str(value: unknown, path: string) {
  if (typeof value !== "string" || !value.trim())
    fail(path, "expected nonempty string");
}
function num(value: unknown, path: string, min = 0, strict = false) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (strict ? value <= min : value < min)
  )
    fail(path, `expected finite number ${strict ? ">" : ">="} ${min}`);
}
function version(v: Record<string, unknown>, path: string) {
  if (v.schemaVersion !== 1) fail(`${path}.schemaVersion`, "expected 1");
  str(v.id, `${path}.id`);
}
function unique(ids: unknown[], path: string) {
  if (new Set(ids).size !== ids.length) fail(path, "duplicate IDs");
}
export function validateRoute(
  value: unknown,
): asserts value is RouteDefinition {
  const r = obj(value, "route");
  version(r, "route");
  str(r.name, "route.name");
  num(r.speedLimitMps, "route.speedLimitMps", 0, true);
  if (!Array.isArray(r.segments) || !r.segments.length)
    fail("route.segments", "expected nonempty array");
  r.segments.forEach((s: unknown, i: number) => {
    const p = `route.segments[${i}]`,
      v = obj(s, p);
    str(v.id, `${p}.id`);
    num(v.lengthMeters, `${p}.lengthMeters`, 0, true);
    for (const key of ["gradient", "curvaturePerMeter"])
      if (typeof v[key] !== "number" || !Number.isFinite(v[key]))
        fail(`${p}.${key}`, "expected finite number");
  });
  unique(
    r.segments.map((s) => obj(s, "segment").id),
    "route.segments",
  );
  if (!Array.isArray(r.stations)) fail("route.stations", "expected array");
  const length = routeLength(value as RouteDefinition);
  if (!Number.isFinite(length))
    fail("route.segments", "total route length must be finite");
  r.stations.forEach((s: unknown, i: number) => {
    const p = `route.stations[${i}]`,
      v = obj(s, p);
    str(v.id, `${p}.id`);
    str(v.name, `${p}.name`);
    num(v.stopPositionMeters, `${p}.stopPositionMeters`);
    if ((v.stopPositionMeters as number) > length)
      fail(`${p}.stopPositionMeters`, "outside route");
    num(v.dwellSeconds, `${p}.dwellSeconds`);
    if (v.platformSide !== "left" && v.platformSide !== "right")
      fail(`${p}.platformSide`, "expected left or right");
  });
  unique(
    r.stations.map((s) => obj(s, "station").id),
    "route.stations",
  );
}
export function validateTrain(
  value: unknown,
): asserts value is TrainDefinition {
  const t = obj(value, "train");
  version(t, "train");
  str(t.name, "train.name");
  for (const k of [
    "massKg",
    "maxSpeedMps",
    "maxTractionForceN",
    "maxBrakeForceN",
  ])
    num(t[k], `train.${k}`, 0, true);
  for (const k of ["rollingResistanceN", "dragCoefficient"])
    num(t[k], `train.${k}`);
  for (const k of ["maxPowerNotch", "maxBrakeNotch"]) {
    num(t[k], `train.${k}`, 0, true);
    if (!Number.isInteger(t[k])) fail(`train.${k}`, "expected integer");
  }
}
export function validateScenario(
  value: unknown,
  route: RouteDefinition,
  train: TrainDefinition,
): asserts value is ScenarioDefinition {
  const s = obj(value, "scenario");
  version(s, "scenario");
  if (s.routeId !== route.id)
    fail("scenario.routeId", `unknown route ${String(s.routeId)}`);
  if (s.trainId !== train.id)
    fail("scenario.trainId", `unknown train ${String(s.trainId)}`);
  num(s.startPositionMeters, "scenario.startPositionMeters");
  if ((s.startPositionMeters as number) > routeLength(route))
    fail("scenario.startPositionMeters", "outside route");
  const destination = route.stations.find(
    (st) => st.id === s.destinationStationId,
  );
  if (!destination)
    fail(
      "scenario.destinationStationId",
      `unknown station ${String(s.destinationStationId)}`,
    );
  if (destination.stopPositionMeters <= (s.startPositionMeters as number))
    fail("scenario.destinationStationId", "destination must be ahead of start");
}
export function validateContent(
  route: unknown,
  train: unknown,
  scenario: unknown,
): void {
  validateRoute(route);
  validateTrain(train);
  validateScenario(scenario, route, train);
}
