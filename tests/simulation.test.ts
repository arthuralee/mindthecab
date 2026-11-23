import { describe, expect, it } from "vitest";
import type { RouteDefinition, TrainDefinition } from "../src/core/contracts";
import {
  syntheticRoute,
  syntheticScenario,
  syntheticTrain,
} from "../src/content/synthetic";
import {
  fullServiceReplay,
  fullServiceReplayTicks,
} from "../src/content/fullServiceReplay";
import {
  applyReplayTick,
  createFixedStepRunner,
  createSimulation,
} from "../src/core/simulation";

const flat: RouteDefinition = {
  ...syntheticRoute,
  segments: [
    { id: "flat", lengthMeters: 100000, gradient: 0, curvaturePerMeter: 0 },
  ],
};
const ideal: TrainDefinition = {
  ...syntheticTrain,
  massKg: 1000,
  maxTractionForceN: 1000,
  maxBrakeForceN: 2000,
  rollingResistanceN: 0,
  dragCoefficient: 0,
  maxSpeedMps: 100,
};
function moving(route = flat, train = ideal) {
  const sim = createSimulation(route, train, syntheticScenario);
  sim.dispatch({ type: "toggleDoors" });
  sim.dispatch({ type: "setPower", notch: train.maxPowerNotch });
  return sim;
}
const steps = (sim: ReturnType<typeof createSimulation>, count: number) => {
  for (let i = 0; i < count; i++) sim.step();
};

describe("generic train physics (position tolerance 1mm, speed .001m/s)", () => {
  it("matches independent constant acceleration and coast trajectories", () => {
    const sim = moving();
    steps(sim, 600);
    expect(sim.state.speedMps).toBeCloseTo(10, 9);
    expect(sim.state.positionMeters).toBeCloseTo(90, 9);
    sim.dispatch({ type: "setPower", notch: 0 });
    steps(sim, 600);
    expect(sim.state.speedMps).toBeCloseTo(10, 9);
    expect(sim.state.positionMeters).toBeCloseTo(190, 9);
  });
  it("integrates braking to rest with no reverse drift", () => {
    const sim = moving();
    steps(sim, 600);
    sim.dispatch({ type: "setPower", notch: 0 });
    sim.dispatch({ type: "setBrake", notch: 6 });
    steps(sim, 600);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.positionMeters).toBeCloseTo(115, 8);
    const stopped = sim.state.positionMeters;
    steps(sim, 600);
    expect(sim.state.positionMeters).toBe(stopped);
  });
  it("integrates an acceleration interval crossing the speed cap exactly", () => {
    const sim = moving(flat, { ...ideal, maxSpeedMps: 0.007 });
    sim.step();
    const expected = 40 + 0.5 * 0.007 ** 2 + 0.007 * (1 / 60 - 0.007);
    expect(sim.state.positionMeters).toBeCloseTo(expected, 12);
    expect(sim.state.speedMps).toBe(0.007);
  });
  it("has the independently expected gravity effect and holds zero coast", () => {
    for (const gradient of [-0.01, 0, 0.01]) {
      const sim = moving({
        ...flat,
        segments: [{ ...flat.segments[0]!, gradient }],
      });
      steps(sim, 60);
      expect(sim.state.speedMps).toBeCloseTo(
        1 - (9.80665 * gradient) / Math.sqrt(1 + gradient * gradient),
        9,
      );
    }
    const sim = createSimulation(flat, ideal, syntheticScenario);
    sim.dispatch({ type: "toggleDoors" });
    steps(sim, 60);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.positionMeters).toBe(40);
  });
});

describe("station and driver controls", () => {
  it("interlocks doors, prevents moving door opening, clamps notches and resets all state", () => {
    const sim = createSimulation(flat, ideal, syntheticScenario),
      initial = sim.state;
    sim.dispatch({ type: "setPower", notch: 4 });
    steps(sim, 60);
    expect(sim.state.powerNotch).toBe(0);
    expect(sim.state.speedMps).toBe(0);
    sim.dispatch({ type: "toggleDoors" });
    sim.dispatch({ type: "setPower", notch: 99 });
    steps(sim, 60);
    expect(sim.state.powerNotch).toBe(4);
    sim.dispatch({ type: "toggleDoors" });
    expect(sim.state.doorsOpen).toBe(false);
    sim.dispatch({ type: "pause" });
    const paused = sim.state;
    steps(sim, 60);
    expect(sim.state).toEqual(paused);
    sim.dispatch({ type: "resume" });
    sim.step();
    expect(sim.state.tick).toBe(paused.tick + 1);
    sim.dispatch({ type: "reset" });
    expect(sim.state).toEqual(initial);
  });
  it("completes recorded full service with actual motion and five seconds of open doors", () => {
    const sim = createSimulation(
      syntheticRoute,
      syntheticTrain,
      syntheticScenario,
    );
    for (let i = 0; i < fullServiceReplayTicks; i++)
      applyReplayTick(sim, fullServiceReplay);
    expect(sim.state.phase).toBe("completed");
    expect(sim.state.doorsOpen).toBe(true);
    expect(sim.state.positionMeters).toBeCloseTo(1099.3547473895185, 8);
    expect(sim.state.stopErrorMeters).toBeCloseTo(-0.6452526104815206, 8);
    expect(sim.state.dwellSeconds).toBeCloseTo(5, 8);
    expect(sim.state.speedMps).toBe(0);
    sim.reset();
    expect(sim.state.tick).toBe(0);
    expect(sim.state.phase).toBe("boarding");
  });
  it("requires a valid stop and consecutive open-door dwell", () => {
    const sim = createSimulation(
      syntheticRoute,
      syntheticTrain,
      syntheticScenario,
    );
    for (let i = 0; i < 4791; i++) applyReplayTick(sim, fullServiceReplay);
    expect(sim.state.phase).toBe("arrived");
    steps(sim, 300);
    expect(sim.state.phase).toBe("arrived");
    expect(sim.state.dwellSeconds).toBe(0);
    sim.dispatch({ type: "toggleDoors" });
    steps(sim, 120);
    expect(sim.state.dwellSeconds).toBeCloseTo(2, 8);
    sim.dispatch({ type: "toggleDoors" });
    sim.step();
    expect(sim.state.dwellSeconds).toBe(0);
    const early = moving();
    steps(early, 60);
    early.dispatch({ type: "setPower", notch: 0 });
    early.dispatch({ type: "setBrake", notch: 6 });
    steps(early, 120);
    early.dispatch({ type: "toggleDoors" });
    steps(early, 600);
    expect(early.state.phase).toBe("driving");
    expect(early.state.stopErrorMeters).toBeLessThan(-1000);
  });
  it("matches moving tick checkpoints across rendering schedules", () => {
    for (const seconds of [10, 40, 70]) {
      const states = [30, 60, 144].map((fps) => {
        const sim = createSimulation(
          syntheticRoute,
          syntheticTrain,
          syntheticScenario,
        );
        const runner = createFixedStepRunner(sim, (tick) => {
          for (const entry of fullServiceReplay)
            if (entry.tick === tick) sim.dispatch(entry.command);
        });
        for (let frame = 0; frame < seconds * fps; frame++)
          runner.advance(1 / fps);
        expect(sim.state.tick).toBe(seconds * 60);
        expect(sim.state.speedMps).toBeGreaterThan(0);
        return sim.state;
      });
      expect(states[0]).toEqual(states[1]);
      expect(states[1]).toEqual(states[2]);
    }
  });
  it("replays identically under 30/60/144 FPS schedules", () => {
    const snapshots = [30, 60, 144].map((fps) => {
      const sim = createSimulation(
        syntheticRoute,
        syntheticTrain,
        syntheticScenario,
      );
      const runner = createFixedStepRunner(sim, (tick) => {
        for (const entry of fullServiceReplay)
          if (entry.tick === tick) sim.dispatch(entry.command);
      });
      for (let frame = 0; frame < fps * 90; frame++) runner.advance(1 / fps);
      return sim.state;
    });
    expect(snapshots[0]).toEqual(snapshots[1]);
    expect(snapshots[1]).toEqual(snapshots[2]);
    expect(snapshots[0]!.phase).toBe("completed");
  });
  it("holds position with open doors on a downhill", () => {
    const sim = createSimulation(
      { ...flat, segments: [{ ...flat.segments[0]!, gradient: -0.02 }] },
      ideal,
      syntheticScenario,
    );
    steps(sim, 600);
    expect(sim.state.positionMeters).toBe(40);
    expect(sim.state.speedMps).toBe(0);
  });
  it("bounds a rendering stall without a player pause or accumulated catchup", () => {
    const sim = moving(),
      runner = createFixedStepRunner(sim);
    runner.advance(1 / 120);
    expect(runner.advance(2)).toBe(6);
    expect(sim.state.tick).toBe(6);
    expect(sim.state.paused).toBe(false);
    runner.advance(1 / 60);
    expect(sim.state.tick).toBe(7);
  });
  it("never resumes an explicit pause after a rendering stall", () => {
    const sim = moving(), runner = createFixedStepRunner(sim);
    sim.dispatch({type: 'pause'});
    const held = sim.state;
    runner.advance(2);
    runner.advance(1 / 60);
    expect(sim.state).toEqual(held);
    sim.dispatch({type: 'resume'});
    runner.advance(1 / 60);
    expect(sim.state.tick).toBe(held.tick + 1);
  });
  it("keeps advancing under sustained slow rendering without replaying the full wall time", () => {
    const sim = moving(), runner = createFixedStepRunner(sim);
    for (let frame = 0; frame < 5; frame++) {
      expect(runner.advance(1)).toBe(6);
    }
    expect(sim.state.tick).toBe(30);
    expect(sim.state.paused).toBe(false);
    expect(runner.interpolationAlpha).toBeCloseTo(0);
  });
});
