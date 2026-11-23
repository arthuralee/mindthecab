import { validateContent } from "./validation";
import type {
  DriverCommand,
  RouteDefinition,
  ScenarioDefinition,
  SimulationSnapshot,
  SimulationState,
  TickCommand,
  TrainDefinition,
} from "./contracts";

export const FIXED_DT_SECONDS = 1 / 60;
export const FRAME_STALL_THRESHOLD_SECONDS = 0.25;
export const STALL_ADVANCE_SECONDS = 0.1;
export const STOP_TOLERANCE_METERS = 5;
export const STOP_SPEED_MPS = 0.05;
export interface Simulation {
  readonly state: SimulationSnapshot;
  dispatch(command: DriverCommand): void;
  step(): SimulationSnapshot;
  reset(): void;
}

/** Generic longitudinal point-mass model. The M1 scenario supports forward travel only. */
export function createSimulation(
  route: RouteDefinition,
  train: TrainDefinition,
  scenario: ScenarioDefinition,
): Simulation {
  validateContent(route, train, scenario);
  const destination = route.stations.find(
    (station) => station.id === scenario.destinationStationId,
  );
  if (!destination)
    throw new Error(
      `Unknown destination station: ${scenario.destinationStationId}`,
    );
  if (route.id !== scenario.routeId || train.id !== scenario.trainId)
    throw new Error("Scenario route/train reference mismatch");
  const length = route.segments.reduce(
    (sum, segment) => sum + segment.lengthMeters,
    0,
  );
  let state: SimulationState;
  const reset = () => {
    state = {
      tick: 0,
      timeSeconds: 0,
      positionMeters: scenario.startPositionMeters,
      speedMps: 0,
      accelerationMps2: 0,
      powerNotch: 0,
      brakeNotch: 0,
      doorsOpen: true,
      paused: false,
      phase: "boarding",
      dwellSeconds: 0,
      stopErrorMeters: null,
    };
  };
  reset();
  const notch = (value: number, max: number) =>
    Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : 0;
  const dispatch = (command: DriverCommand) => {
    switch (command.type) {
      case "reset":
        reset();
        break;
      case "pause":
        state.paused = true;
        break;
      case "resume":
        state.paused = false;
        break;
      case "setPower":
        state.powerNotch = state.doorsOpen
          ? 0
          : notch(command.notch, train.maxPowerNotch);
        break;
      case "setBrake":
        state.brakeNotch = notch(command.notch, train.maxBrakeNotch);
        break;
      case "toggleDoors":
        if (state.speedMps === 0) {
          state.doorsOpen = !state.doorsOpen;
          if (state.doorsOpen) state.powerNotch = 0;
        }
        break;
    }
  };
  const step = (): SimulationSnapshot => {
    if (state.paused || state.phase === "completed") return { ...state };
    const oldSpeed = state.speedMps;
    let remaining = state.positionMeters;
    let gradient = route.segments[route.segments.length - 1]?.gradient ?? 0;
    for (const segment of route.segments) {
      if (remaining < segment.lengthMeters) {
        gradient = segment.gradient;
        break;
      }
      remaining -= segment.lengthMeters;
    }
    const traction =
      state.doorsOpen || state.brakeNotch > 0
        ? 0
        : (train.maxTractionForceN * state.powerNotch) / train.maxPowerNotch;
    const brake =
      (train.maxBrakeForceN * state.brakeNotch) / train.maxBrakeNotch;
    const gravity =
      (-train.massKg * 9.80665 * gradient) / Math.sqrt(1 + gradient * gradient);
    const resistance =
      train.rollingResistanceN + train.dragCoefficient * oldSpeed * oldSpeed;
    const acceleration =
      (traction + gravity - brake - resistance) / train.massKg;
    let speed = Math.min(
      train.maxSpeedMps,
      Math.max(0, oldSpeed + acceleration * FIXED_DT_SECONDS),
    );
    // Open doors hold the train; brake and rolling friction can hold it at rest.
    if (state.doorsOpen) speed = 0;
    const movingSeconds =
      acceleration < 0 && oldSpeed + acceleration * FIXED_DT_SECONDS < 0
        ? oldSpeed / -acceleration
        : FIXED_DT_SECONDS;
    let distance =
      oldSpeed * movingSeconds +
      (acceleration * movingSeconds * movingSeconds) / 2;
    if (speed === train.maxSpeedMps && acceleration > 0) {
      const acceleratingSeconds = Math.min(
        FIXED_DT_SECONDS,
        Math.max(0, (train.maxSpeedMps - oldSpeed) / acceleration),
      );
      distance =
        oldSpeed * acceleratingSeconds +
        (acceleration * acceleratingSeconds ** 2) / 2 +
        train.maxSpeedMps * (FIXED_DT_SECONDS - acceleratingSeconds);
    }
    if (state.doorsOpen) distance = 0;
    state.positionMeters = Math.min(
      length,
      state.positionMeters + Math.max(0, distance),
    );
    if (state.positionMeters >= length) speed = 0;
    state.speedMps = speed;
    state.accelerationMps2 = (speed - oldSpeed) / FIXED_DT_SECONDS;
    state.tick += 1;
    state.timeSeconds = state.tick * FIXED_DT_SECONDS;
    if (state.phase === "boarding" && state.speedMps > 0)
      state.phase = "driving";
    const error = state.positionMeters - destination.stopPositionMeters;
    if (state.phase === "driving" && speed === 0) state.stopErrorMeters = error;
    if (
      state.phase === "driving" &&
      speed === 0 &&
      Math.abs(error) <= STOP_TOLERANCE_METERS
    ) {
      state.phase = "arrived";
      state.stopErrorMeters = error;
    }
    if (state.phase === "arrived") {
      if (speed > STOP_SPEED_MPS || Math.abs(error) > STOP_TOLERANCE_METERS) {
        state.phase = "driving";
        state.dwellSeconds = 0;
      } else {
        state.dwellSeconds = state.doorsOpen
          ? state.dwellSeconds + FIXED_DT_SECONDS
          : 0;
        if (state.dwellSeconds + 1e-9 >= destination.dwellSeconds)
          state.phase = "completed";
      }
    }
    return { ...state };
  };
  return {
    get state() {
      return { ...state };
    },
    dispatch,
    step,
    reset,
  };
}

/** Commands are applied before the step starting at their tick. */
export function applyReplayTick(
  simulation: Simulation,
  commands: readonly TickCommand[],
): void {
  for (const entry of commands)
    if (entry.tick === simulation.state.tick)
      simulation.dispatch(entry.command);
  simulation.step();
}

/** Wall time is only an input to the accumulator, never the physics integrator. */
export function createFixedStepRunner(
  simulation: Simulation,
  beforeStep?: (tick: number) => void,
) {
  let accumulated = 0;
  const isCompleted = () => simulation.state.phase === "completed";
  return {
    get interpolationAlpha() {
      return accumulated / FIXED_DT_SECONDS;
    },
    reset() {
      accumulated = 0;
    },
    advance(deltaSeconds: number) {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) return 0;
      if (deltaSeconds > FRAME_STALL_THRESHOLD_SECONDS) {
        // Discard the long gap, but retain a bounded step budget so sustained
        // slow rendering cannot starve simulation forever. Physics stays fixed-step.
        accumulated = 0;
        deltaSeconds = STALL_ADVANCE_SECONDS;
      }
      if (simulation.state.paused || simulation.state.phase === "completed") {
        accumulated = 0;
        return 0;
      }
      accumulated += deltaSeconds;
      let steps = 0;
      while (accumulated + 1e-12 >= FIXED_DT_SECONDS) {
        if (isCompleted()) {
          accumulated = 0;
          break;
        }
        beforeStep?.(simulation.state.tick);
        if (simulation.state.paused) {
          accumulated = 0;
          break;
        }
        simulation.step();
        accumulated = Math.max(0, accumulated - FIXED_DT_SECONDS);
        steps++;
      }
      return steps;
    },
  };
}
