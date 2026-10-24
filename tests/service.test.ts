import { describe, expect, it } from "vitest";
import type { RouteDefinition } from "../src/core/contracts";
import type { ImportedStop } from "../src/content/imported";
import {
  createService,
  pressureRate,
  type ServiceConfiguration,
} from "../src/core/service";
import { parseTrainDat } from "../src/import/train";
import { createFixedStepRunner } from "../src/core/simulation";
import { a246Characteristics } from "./fixtures/a246-characteristics";
const train = parseTrainDat(a246Characteristics);
const stops: ImportedStop[] = [
  {
    id: "origin",
    name: "Origin",
    positionMeters: 445,
    arrivalSeconds: 0,
    departureSeconds: 15,
    dwellSeconds: 15,
    doorSide: "left",
    sourceLine: 1,
  },
  {
    id: "central",
    name: "Central",
    positionMeters: 1420,
    arrivalSeconds: 105,
    departureSeconds: 125,
    dwellSeconds: 20,
    doorSide: "left",
    sourceLine: 2,
  },
  {
    id: "admiralty",
    name: "Admiralty",
    positionMeters: 2270,
    arrivalSeconds: 215,
    departureSeconds: 235,
    dwellSeconds: 20,
    doorSide: "right",
    sourceLine: 3,
  },
];
const route: RouteDefinition = {
  schemaVersion: 1,
  id: "test",
  name: "test",
  speedLimitMps: 30,
  segments: [
    { id: "flat", lengthMeters: 2500, curvaturePerMeter: 0, gradient: 0 },
  ],
  stations: stops.map((s) => ({
    id: s.id,
    name: s.name,
    stopPositionMeters: s.positionMeters,
    platformSide: s.doorSide === "right" ? "right" : "left",
    dwellSeconds: s.dwellSeconds,
  })),
};
const config: ServiceConfiguration = { startPositionMeters: 445, stops };
function step(sim: ReturnType<typeof createService>, ticks: number) {
  for (let i = 0; i < ticks; i++) sim.step();
}
function rolling(extra: Partial<ServiceConfiguration> = {}) {
  return createService(route, train, {
    ...config,
    initialSpeedMps: 10,
    ...extra,
  });
}

describe("A246 source-derived aggregate dynamics", () => {
  it("uses independently expected coasting resistance", () => {
    const sim = rolling();
    const frontal = 0.65 * 2.6 * 3.6 + 7 * 0.2 * 2.6 * 3.6;
    const expected =
      -9.80665 * 0.0025 - (0.5 * 1.225 * 1.1 * frontal * 100) / 120000;
    sim.step();
    expect(sim.state.accelerationMps2).toBeCloseTo(expected, 10);
  });
  it("retains notch delays, jerk, source electric brakes and emergency pressure", () => {
    const sim = rolling();
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 5);
    expect(sim.state.actualPowerNotch).toBe(0);
    step(sim, 2);
    expect(sim.state.actualPowerNotch).toBe(1);
    expect(sim.state.motorAccelerationMps2).toBeCloseTo(10 / 60, 12);
    step(sim, 120);
    expect(sim.state.actualPowerNotch).toBe(3);
    sim.dispatch({ type: "setBrake", notch: 3 });
    expect(sim.state.powerNotch).toBe(0);
    step(sim, 29);
    expect(sim.state.actualBrakeNotch).toBe(0);
    step(sim, 100);
    expect(sim.state.motorAccelerationMps2).toBeLessThan(0);
    expect(sim.state.brakeCylinderPressurePa).toBeLessThan(5000);
    sim.dispatch({ type: "emergency", active: true });
    step(sim, 600);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(330000);
    const position = sim.state.positionMeters;
    step(sim, 300);
    expect(sim.state.positionMeters).toBe(position);
  });
  it("matches the pinned pressure-rate formula independently", () => {
    expect(pressureRate(0.5, 100)).toBeCloseTo(114, 12);
    expect(pressureRate(2, 100)).toBeCloseTo(151.5, 12);
    expect(pressureRate(-1, 100)).toBeCloseTo(1.5, 12);
  });
});

describe("authored operations and event boundaries", () => {
  it("holds downhill departure even with brakes released and doors closed too early", () => {
    const downhill = {
      ...route,
      segments: [{ ...route.segments[0]!, gradient: -0.05 }],
    };
    const sim = createService(downhill, train, config);
    sim.dispatch({ type: "toggleDoors" });
    sim.dispatch({ type: "setBrake", notch: 0 });
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 1200);
    expect(sim.state.positionMeters).toBe(445);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.powerNotch).toBe(0);
    expect(
      sim.drainEvents().filter((e) => e.type === "earlyDeparture"),
    ).toHaveLength(1);
    sim.dispatch({ type: "toggleDoors" });
    step(sim, 900);
    sim.dispatch({ type: "toggleDoors" });
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 120);
    expect(sim.state.positionMeters).toBeGreaterThan(445);
  });
  it("keeps source service free from invented overspeed supervision unless enabled", () => {
    const sim = rolling({ initialSpeedMps: 40 });
    sim.step();
    expect(sim.state.safetyStatus).toBe("normal");
    expect(sim.state.emergencyBrake).toBe(false);
    const training = rolling({
      initialSpeedMps: 40,
      trainingOverspeedProtection: true,
    });
    training.step();
    expect(training.state.safetyStatus).toBe("intervention");
  });
  it("crosses multiple announcements in one tick once and resets event queues", () => {
    const sim = rolling({
      initialSpeedMps: 30,
      announcements: [
        { id: "a", positionMeters: 445.1, assetId: "voice1", sourceLine: 1 },
        { id: "b", positionMeters: 445.2, assetId: "voice2", sourceLine: 2 },
      ],
    });
    sim.step();
    expect(
      sim
        .drainEvents()
        .filter((e) => e.type === "announcement")
        .map((e) => e.assetId),
    ).toEqual(["voice1", "voice2"]);
    step(sim, 60);
    expect(sim.drainEvents()).toEqual([]);
    sim.dispatch({ type: "horn" });
    sim.reset();
    expect(sim.drainEvents()).toEqual([]);
    expect(sim.state.tick).toBe(0);
    expect(sim.state.completedStopIds).toEqual([]);
  });
  it("uses rear clearance and releases signal warning when scripted traffic clears", () => {
    const fixture = {
      id: "training",
      positionMeters: 700,
      protectedSectionStartMeters: 500,
      protectedSectionEndMeters: 510,
      releaseSeconds: 2,
    };
    const sim = rolling({
      trainingSignal: fixture,
      initialSpeedMps: 1,
      startPositionMeters: 600,
    });
    sim.step();
    expect(sim.state.signalAspect).toBe("stop");
    expect(sim.state.safetyStatus).toBe("signal-warning");
    expect(sim.state.occupiedSectionIds).toEqual(["training"]);
    step(sim, 120);
    expect(sim.state.signalAspect).toBe("clear");
    expect(sim.state.safetyStatus).toBe("normal");
    expect(sim.state.occupiedSectionIds).toEqual(["training"]);
    const near = rolling({
      trainingSignal: { ...fixture, releaseSeconds: 0 },
      initialSpeedMps: 10,
      startPositionMeters: 655.6,
    });
    near.step();
    expect(near.state.occupiedSectionIds).toEqual(["training"]);
    step(near, 4);
    expect(near.state.positionMeters - 146.1).toBeGreaterThan(510);
    expect(near.state.occupiedSectionIds).toEqual([]);
    expect(
      near.drainEvents().filter((e) => e.type === "sectionCleared"),
    ).toHaveLength(1);
  });
  it("intervenes for an authored stop signal and only acknowledges at rest", () => {
    const sim = rolling({
      startPositionMeters: 565,
      initialSpeedMps: 15,
      trainingSignal: {
        id: "training",
        positionMeters: 700,
        protectedSectionStartMeters: 700,
        protectedSectionEndMeters: 800,
        releaseSeconds: 60,
      },
    });
    sim.step();
    expect(sim.state.emergencyBrake).toBe(true);
    sim.dispatch({ type: "acknowledge" });
    expect(sim.state.emergencyBrake).toBe(true);
    step(sim, 1500);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.positionMeters).toBeLessThan(700);
    sim.dispatch({ type: "acknowledge" });
    expect(sim.state.emergencyBrake).toBe(false);
  });
  it("tick-addressed horn and motion are rendering-schedule invariant", () => {
    const results = [30, 60, 144].map((fps) => {
      const sim = rolling(),
        runner = createFixedStepRunner(sim, (tick) => {
          if (tick === 60) sim.dispatch({ type: "horn" });
          if (tick === 120) sim.dispatch({ type: "setPower", notch: 2 });
          if (tick === 480) sim.dispatch({ type: "setBrake", notch: 2 });
        });
      for (let frame = 0; frame < fps * 10; frame++) runner.advance(1 / fps);
      return { state: sim.state, events: sim.drainEvents() };
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[1]).toEqual(results[2]);
    expect(results[0]!.state.tick).toBe(600);
    expect(results[0]!.events.filter((e) => e.type === "horn")).toHaveLength(1);
  });
});
