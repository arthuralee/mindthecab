import { expect, it } from "vitest";
import {
  validateContent,
  validateRoute,
  validateTrain,
} from "../src/core/validation";
import {
  syntheticRoute as route,
  syntheticTrain as train,
  syntheticScenario as scenario,
} from "../src/content/synthetic";
it("valid synthetic definitions load headlessly", () =>
  expect(() => validateContent(route, train, scenario)).not.toThrow());
it("rejects unresolved references with paths", () => {
  for (const field of ["routeId", "trainId", "destinationStationId"])
    expect(() =>
      validateContent(route, train, { ...scenario, [field]: "missing" }),
    ).toThrow(`scenario.${field}`);
});
it("rejects nonfinite or invalid route values", () => {
  for (const value of [NaN, Infinity, -1, 0])
    expect(() =>
      validateRoute({
        ...route,
        segments: [{ ...route.segments[0], lengthMeters: value }],
      }),
    ).toThrow("lengthMeters");
  expect(() =>
    validateRoute({
      ...route,
      segments: [{ ...route.segments[0], gradient: NaN }],
    }),
  ).toThrow("gradient");
  expect(() =>
    validateRoute({
      ...route,
      stations: [{ ...route.stations[0], stopPositionMeters: 1201 }],
    }),
  ).toThrow("outside route");
  expect(() =>
    validateRoute({
      ...route,
      segments: [route.segments[0], route.segments[0]],
    }),
  ).toThrow("duplicate");
});
it("rejects invalid train and scenario numbers", () => {
  expect(() => validateTrain({ ...train, massKg: NaN })).toThrow("massKg");
  expect(() => validateTrain({ ...train, maxBrakeNotch: 1.5 })).toThrow(
    "integer",
  );
  expect(() =>
    validateContent(route, train, { ...scenario, startPositionMeters: -1 }),
  ).toThrow("startPositionMeters");
  expect(() =>
    validateContent(route, train, { ...scenario, startPositionMeters: 1101 }),
  ).toThrow("ahead");
});
it("rejects malformed runtime JSON and unsupported schema", () => {
  expect(() => validateRoute(null)).toThrow("route");
  expect(() => validateRoute({ ...route, schemaVersion: 2 })).toThrow(
    "schemaVersion",
  );
  expect(() => validateTrain({})).toThrow("schemaVersion");
});

it("rejects total route length overflow", () => {
  expect(() =>
    validateRoute({
      ...route,
      segments: [
        { ...route.segments[0], id: "a", lengthMeters: Number.MAX_VALUE },
        { ...route.segments[0], id: "b", lengthMeters: Number.MAX_VALUE },
      ],
    }),
  ).toThrow("total route length must be finite");
});
