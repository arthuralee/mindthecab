import {compileTrack} from './track';
import type {
  DriverCommand,
  RouteDefinition,
  SimulationState,
} from "./contracts";
import type { ImportedAnnouncement, ImportedStop, ImportedService } from "../content/imported";
import { accelerationAt, type ImportedTrain } from "../import/train";
import { stepRouteSignals, type RouteSignalDefinition, type RouteSignalState } from "./routeSignals";
import { straightAirBrakeStep } from "./straightAirBrake";
import { FIXED_DT_SECONDS } from "./simulation";

export type ServiceCommand =
  | DriverCommand
  | { type: "horn"; variant?: 0 | 1 | 2 }
  | { type: "emergency"; active: boolean }
  | { type: "acknowledge" }
  | { type: "setConstantSpeed"; active: boolean };
export interface TrainingSignal {
  id: string;
  positionMeters: number;
  protectedSectionStartMeters: number;
  protectedSectionEndMeters: number;
  /** Clearly authored demonstration: static traffic clears at this simulation time. */
  releaseSeconds: number;
}
export interface ServiceConfiguration {
  startPositionMeters: number;
  stops: ImportedStop[];
  announcements?: ImportedAnnouncement[];
  speedLimits?: { positionMeters: number; speedMps: number }[];
  trainingSignal?: TrainingSignal;
  routeSignals?: RouteSignalDefinition[];
  initialSpeedMps?: number;
  /** Player preference: automatic signal braking is off unless explicitly enabled. */
  signalEnforcement?: boolean;
  /** Demo-only supervisor, absent from the imported historical route. */
  trainingOverspeedProtection?: boolean;
  adhesionEvents?: { positionMeters: number; multiplier: number }[];
  bufferStops?: ImportedService['bufferStops'];
  destinationEvents?: ImportedService['destinationEvents'];
}
export type ServiceEventType =
  | "arrivalCue"
  | "departureCue"
  | "doorsOpened"
  | "doorsClosed"
  | "horn"
  | "announcement"
  | "intervention"
  | "brakeRelease"
  | "stationArrived"
  | "stationMissed"
  | "departed"
  | "completed"
  | "reset"
  | "earlyDeparture"
  | "signalCleared"
  | "sectionCleared";
export interface ServiceEvent {
  id: string;
  tick: number;
  type: ServiceEventType;
  assetId?: string;
  stationId?: string;
  variant?: 0 | 1 | 2;
  message?: string;
  sound?: "brake" | "air" | "airZero" | "airHigh";
}
export interface ServiceState extends SimulationState {
  actualPowerNotch: number;
  actualBrakeNotch: number;
  motorAccelerationMps2: number;
  brakeCylinderPressurePa: number;
  mainReservoirPressurePa: number;
  brakePipePressurePa?: number;
  equalizingReservoirPressurePa?: number;
  auxiliaryReservoirPressurePa?: number;
  straightAirPipePressurePa?: number;
  routeSignals?: RouteSignalState[];
  emergencyBrake: boolean;
  safetyStatus: "normal" | "signal-warning" | "intervention";
  currentStopIndex: number;
  nextStop: ImportedStop | null;
  completedStopIds: string[];
  missedStopIds: string[];
  scheduleErrorSeconds: number | null;
  doorSide: ImportedStop["doorSide"];
  speedLimitMps: number;
  signalAspect: "none" | "stop" | "clear";
  occupiedSectionIds: string[];
  constantSpeed: boolean;
  destinationCode?: number;
  bufferCollision?: {positionMeters:number;impactSpeedMps:number};
}
export interface ServiceSimulation {
  readonly state: Readonly<ServiceState>;
  dispatch(command: ServiceCommand): void;
  step(): Readonly<ServiceState>;
  reset(): void;
  /** Start a fresh, stopped arrival at this station with earlier stops served. */
  jumpToStop(stopId: string): void;
  /** Changes future signal checks; an existing emergency still needs the usual reset. */
  setSignalEnforcement(enabled: boolean): void;
  drainEvents(): ServiceEvent[];
}
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const STOP_SHORT_TOLERANCE_METERS = 5;
const STOP_OVERSHOOT_TOLERANCE_METERS = 10;
const approach = (value: number, target: number, amount: number) =>
  value < target
    ? Math.min(target, value + amount)
    : Math.max(target, value - amount);
export function pressureRate(ratio: number, factor: number): number {
  return 1.5 * factor * (1.01 - (1 - clamp(ratio, 0, 1)) ** 2);
}

/** Source electric-command cylinder transfer, isolated for executable reference comparison. */
export function electricBrakePressureStep(
  train: ImportedTrain,
  pressurePa: number,
  targetPa: number,
  emergency: boolean,
  dt = FIXED_DT_SECONDS,
): number {
  if (pressurePa > targetPa + 5000 || targetPa === 0) {
    return Math.max(
      0,
      pressurePa -
        Math.min(
          pressurePa,
          pressureRate(
            pressurePa / train.brake.emergencyPressurePa,
            train.brake.cylinderDownPaPerSecond * dt,
          ),
        ),
    );
  }
  if (
    pressurePa + 5000 < targetPa ||
    targetPa === train.brake.emergencyPressurePa
  ) {
    const delta = Math.min(
      targetPa - pressurePa,
      pressureRate(
        (targetPa - pressurePa) / train.brake.emergencyPressurePa,
        2 * (emergency ? 1 : 0.3) * train.brake.cylinderUpPaPerSecond * dt,
      ),
    );
    return pressurePa + 0.5 * Math.max(0, delta);
  }
  return pressurePa;
}

/** Keep the player and offline/browser replays on the same saved operating fields. */
export function serviceConfiguration(service:ImportedService):ServiceConfiguration {
 return {startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,speedLimits:service.speedLimitEvents,routeSignals:service.routeSignals,adhesionEvents:service.adhesionEvents,bufferStops:service.bufferStops,destinationEvents:service.destinationEvents};
}

/** Shared aggregate service model; normalized train data supplies handling parameters. */
export function createService(
  route: RouteDefinition,
  train: ImportedTrain,
  configuration: ServiceConfiguration,
): ServiceSimulation {
  const stops = configuration.stops;
  let signalEnforcement = configuration.signalEnforcement ?? false;
  if (
    !stops.length ||
    !stops.every(
      (stop, i) =>
        Number.isFinite(stop.positionMeters) &&
        (i === 0 || stop.positionMeters > stops[i - 1]!.positionMeters) &&
        stop.departureSeconds >= stop.arrivalSeconds &&
        stop.dwellSeconds >= 0,
    )
  )
    throw new Error(
      "Service stops must be finite, ordered, and have valid schedules",
    );
  const track=compileTrack(route);
  const length = track.lengthMeters;
  const carCount = train.car.motorCars + train.car.trailerCars;
  const trainLength = train.formation?.lengthMeters ??
    carCount * train.car.lengthMeters +
    (carCount - 1) * train.car.couplerGapMeters;
  const limits = [...(configuration.speedLimits ?? [])].sort(
    (a, b) => a.positionMeters - b.positionMeters,
  );
  const buffers=[...(configuration.bufferStops??[])].sort((a,b)=>a.positionMeters-b.positionMeters);
  const destinations=[...(configuration.destinationEvents??[])].sort((a,b)=>a.positionMeters-b.positionMeters);
  if(buffers.some(b=>!Number.isFinite(b.positionMeters)||b.positionMeters<0)||destinations.some(e=>!Number.isFinite(e.positionMeters)||e.positionMeters<0||!['all','player','ai'].includes(e.appliesTo)||![e.forwardCode,e.backwardCode].every(Number.isSafeInteger)))throw Error('Invalid normalized buffer/destination event');
  const playerDestinations=destinations.filter(e=>e.appliesTo!=='ai');
  const destinationAt=(position:number)=>playerDestinations.filter(e=>e.positionMeters<=position&&e.forwardCode!==-1).at(-1)?.forwardCode??0;
  let state: ServiceState;
  let routeSignalTimers: Record<string, number> = {};
  let departureCues = new Set<string>();
  let arrivalCues = new Set<string>();
  let events: ServiceEvent[] = [],
    eventSerial = 0,
    epoch = 0;
  const handleQueues: Record<
    "power" | "brake",
    { value: number; time: number }[]
  > = { power: [], brake: [] };
  let motorBrakePreviousNotch = 0,
    motorBrakeTimer = 0,
    lastMotorDeceleration = 0;
  let pressureSoundThreshold = train.brake.emergencyPressurePa;
  let dwellSatisfied = false,
    stoppedAtStation = false,
    constantSpeedTarget = 0;
  const fired = new Set<string>();
  const emit = (type: ServiceEventType, extra: Partial<ServiceEvent> = {}) =>
    events.push({
      id: `${epoch}:${eventSerial++}`,
      tick: state.tick,
      type,
      ...extra,
    });
  const snapshot = (): Readonly<ServiceState> => ({
    ...state,
    nextStop: state.nextStop ? { ...state.nextStop } : null,
    completedStopIds: [...state.completedStopIds],
    missedStopIds: [...state.missedStopIds],
    occupiedSectionIds: [...state.occupiedSectionIds],
    ...(state.bufferCollision?{bufferCollision:{...state.bufferCollision}}:{}),
  });
  const reset = () => {
    epoch++;
    eventSerial = 0;
    events = [];
    fired.clear();
    routeSignalTimers = {};
    departureCues = new Set();
    arrivalCues = new Set();
    motorBrakePreviousNotch = 0;
    motorBrakeTimer = 0;
    lastMotorDeceleration = 0;
    handleQueues.power = [];
    handleQueues.brake = [];
    dwellSatisfied = stops[0]!.dwellSeconds === 0;
    pressureSoundThreshold = train.brake.emergencyPressurePa;
    stoppedAtStation = true;
    constantSpeedTarget = 0;
    state = {
      tick: 0,
      timeSeconds: 0,
      positionMeters: configuration.startPositionMeters,
      speedMps: configuration.initialSpeedMps ?? 0,
      accelerationMps2: 0,
      powerNotch: 0,
      brakeNotch: train.definition.maxBrakeNotch,
      doorsOpen: !configuration.initialSpeedMps,
      paused: false,
      phase: "boarding",
      dwellSeconds: 0,
      stopErrorMeters: 0,
      actualPowerNotch: 0,
      actualBrakeNotch: train.definition.maxBrakeNotch,
      motorAccelerationMps2: 0,
      brakeCylinderPressurePa: train.brake.servicePressurePa,
      mainReservoirPressurePa:
        (train.brake.reservoirMinimumPa + train.brake.reservoirMaximumPa) / 2,
      ...(train.brake.type === 0 ? { brakePipePressurePa: train.brake.brakePipeNormalPressurePa!, equalizingReservoirPressurePa: train.brake.brakePipeNormalPressurePa! * 1.005, auxiliaryReservoirPressurePa: train.brake.brakePipeNormalPressurePa! * .975, straightAirPipePressurePa: train.brake.servicePressurePa } : {}),
      ...(configuration.routeSignals?.length ? { routeSignals: stepRouteSignals(configuration.routeSignals, {}, configuration.startPositionMeters, 0).signals } : {}),
      emergencyBrake: false,
      safetyStatus: "normal",
      currentStopIndex: 0,
      nextStop: stops[0]!,
      completedStopIds: [],
      missedStopIds: [],
      scheduleErrorSeconds: null,
      doorSide: stops[0]!.doorSide,
      speedLimitMps: route.speedLimitMps,
      signalAspect: configuration.trainingSignal ? "stop" : "none",
      occupiedSectionIds: [],
      constantSpeed: false,
      ...(configuration.destinationEvents?.length?{destinationCode:destinationAt(configuration.startPositionMeters)}:{}),
    };
    if (configuration.initialSpeedMps !== undefined) {
      state.doorsOpen = false;
      state.phase = "driving";
      state.currentStopIndex = 1;
      state.nextStop = stops[1] ?? null;
      state.brakeNotch = 0;
      state.actualBrakeNotch = 0;
      state.brakeCylinderPressurePa = 0;
      if (train.brake.type === 0) state.straightAirPipePressurePa = 0;
      stoppedAtStation = false;
    }
    updateSourceSignals(0);
  };
  function updateSourceSignals(dt: number) {
    if (!configuration.routeSignals?.length) return;
    // Timetable targets are advisory; station exits require boarding and closed doors.
    const heldSignals = new Set(configuration.routeSignals.filter(definition => {
      const nextStop = state.nextStop;
      if(!definition.departureStopId||state.completedStopIds.includes(definition.departureStopId)||state.missedStopIds.includes(definition.departureStopId))return false;
      const departure=stops.find(stop=>stop.id===definition.departureStopId);
      if(!departure)return false;
      return departure.id!==nextStop?.id||!(dwellSatisfied && !state.doorsOpen);
    }).map(definition=>definition.id));
    const updated = stepRouteSignals(configuration.routeSignals, routeSignalTimers, state.positionMeters, dt, state.timeSeconds, heldSignals);
    routeSignalTimers = updated.timers;
    state.routeSignals = updated.signals;
    const next = state.routeSignals.filter(signal => signal.positionMeters >= state.positionMeters).sort((a,b) => a.positionMeters-b.positionMeters)[0];
    if (!configuration.trainingSignal) state.signalAspect = next?.aspect ?? 'none';
    if (state.safetyStatus !== 'intervention') state.safetyStatus = next?.aspect === 'stop' && next.positionMeters - state.positionMeters < 180 ? 'signal-warning' : 'normal';
  }
  reset();
  const jumpToStop = (stopId: string) => {
    const index = stops.findIndex(stop => stop.id === stopId);
    if (index < 0) throw new Error(`Unknown station '${stopId}'.`);
    const stop = stops[index]!;
    reset();
    state.tick = Math.max(0, Math.ceil(stop.arrivalSeconds / FIXED_DT_SECONDS - 1e-9));
    state.timeSeconds = state.tick * FIXED_DT_SECONDS;
    state.positionMeters = stop.positionMeters;
    if(destinations.length)state.destinationCode=destinationAt(stop.positionMeters);
    state.speedMps = 0;
    state.accelerationMps2 = 0;
    state.powerNotch = state.actualPowerNotch = 0;
    state.brakeNotch = state.actualBrakeNotch = train.definition.maxBrakeNotch;
    state.brakeCylinderPressurePa = train.brake.servicePressurePa;
    if (train.brake.type === 0) state.straightAirPipePressurePa = train.brake.servicePressurePa;
    state.doorsOpen = true;
    state.paused = true;
    state.phase = index === 0 ? 'boarding' : 'arrived';
    state.currentStopIndex = index;
    state.nextStop = stop;
    state.completedStopIds = stops.slice(0, index).map(previous => previous.id);
    state.scheduleErrorSeconds = state.timeSeconds - stop.arrivalSeconds;
    state.doorSide = stop.doorSide;
    state.speedLimitMps = limits.filter(limit => limit.positionMeters <= stop.positionMeters).at(-1)?.speedMps ?? route.speedLimitMps;
    stoppedAtStation = true;
    dwellSatisfied = stop.dwellSeconds === 0;
    for (const previous of stops.slice(0, index)) {
      arrivalCues.add(previous.id);
      departureCues.add(previous.id);
    }
    for (const announcement of configuration.announcements ?? []) {
      if (announcement.positionMeters <= stop.positionMeters) fired.add(announcement.id);
    }
    updateSourceSignals(0);
    const signal = configuration.trainingSignal;
    if (signal) {
      state.signalAspect = state.timeSeconds >= signal.releaseSeconds ? 'clear' : 'stop';
      state.occupiedSectionIds = stop.positionMeters >= signal.protectedSectionStartMeters && stop.positionMeters - trainLength < signal.protectedSectionEndMeters ? [signal.id] : [];
      if (state.signalAspect === 'stop' && signal.positionMeters >= stop.positionMeters && signal.positionMeters - stop.positionMeters < 180) state.safetyStatus = 'signal-warning';
    }
    emit('stationArrived', { stationId: stop.id });
  };
  const commandNotch = (value: number, max: number) =>
    Number.isFinite(value) ? clamp(Math.round(value), 0, max) : 0;
  const setDriverBrake = (notch: number) => {
    if (notch < state.brakeNotch) emit("brakeRelease", { sound: "brake" });
    state.brakeNotch = notch;
  };
  const dispatch = (command: ServiceCommand) => {
    switch (command.type) {
      case "reset":
        reset();
        emit("reset");
        break;
      case "pause":
        state.paused = true;
        break;
      case "resume":
        state.paused = false;
        break;
      case "setPower": {
        const notch = commandNotch(
          command.notch,
          train.definition.maxPowerNotch,
        );
        if (state.doorsOpen) {
          state.powerNotch = 0;
          break;
        }
        if (
          notch > 0 &&
          stoppedAtStation &&
          !dwellSatisfied
        ) {
          if (!fired.has(`early-${state.currentStopIndex}`)) {
            emit("earlyDeparture", {
              message: "Wait for boarding to finish",
            });
            fired.add(`early-${state.currentStopIndex}`);
          }
          break;
        }
        state.powerNotch = notch;
        if (notch > 0) setDriverBrake(0);
        break;
      }
      case "setBrake":
        setDriverBrake(
          commandNotch(command.notch, train.definition.maxBrakeNotch),
        );
        if (state.brakeNotch > 0) state.powerNotch = 0;
        break;
      case "toggleDoors":
        if (state.speedMps !== 0) break;
        if (!state.doorsOpen && !stoppedAtStation) break;
        if (state.doorsOpen && stoppedAtStation && !dwellSatisfied) {
          const remaining = Math.max(
            0,
            (state.nextStop?.dwellSeconds ?? 0) - state.dwellSeconds,
          );
          emit("earlyDeparture", {
            message: `Keep doors open for ${Math.ceil(remaining)} more seconds of boarding`,
          });
          break;
        }
        state.doorsOpen = !state.doorsOpen;
        if (state.doorsOpen) {
          state.powerNotch = 0;
          state.motorAccelerationMps2 = 0;
          state.doorSide = state.nextStop?.doorSide ?? "none";
          emit("doorsOpened");
        } else {
          emit("doorsClosed");
        }
        break;
      case "horn":
        emit("horn", { variant: command.variant ?? 0 });
        break;
      case "emergency":
        if (command.active) {
          state.emergencyBrake = true;
          state.powerNotch = 0;
          emit("intervention", { message: "Driver emergency brake" });
        } else if (
          state.speedMps === 0 &&
          state.safetyStatus !== "intervention"
        )
          state.emergencyBrake = false;
        break;
      case "acknowledge":
        if (state.speedMps === 0) {
          state.safetyStatus = "normal";
          state.emergencyBrake = false;
          state.powerNotch = 0;
          state.brakeNotch = train.definition.maxBrakeNotch;
        }
        break;
      case "setConstantSpeed":
        state.constantSpeed =
          command.active && train.devices.constantSpeed && state.powerNotch > 0;
        constantSpeedTarget = state.speedMps;
        break;
    }
  };
  const intervene = (reason: string) => {
    if (state.safetyStatus !== "intervention") {
      state.safetyStatus = "intervention";
      state.emergencyBrake = true;
      state.powerNotch = 0;
      emit("intervention", { message: reason });
    }
  };
  const updateHandle = (
    target: number,
    actual: number,
    kind: "power" | "brake",
  ): number => {
    const queue = handleQueues[kind];
    const delay = (up: boolean) => {
      const key = kind === 'power' ? up ? 'powerUp' : 'powerDown' : up ? 'brakeUp' : 'brakeDown';
      const values = train.notchDelays?.[key];
      return values?.length ? values[Math.min(actual, values.length - 1)] : train.delays[key];
    };
    const add = (value: number, up: boolean) =>
      queue.push({ value, time: state.timeSeconds + delay(up) });
    if (!queue.length) {
      if (target < actual) {
        if (kind === "brake" || train.powerNotchReduceSteps <= 1)
          add(actual - 1, false);
        else if (target === 0 || target + train.powerNotchReduceSteps <= actual)
          add(target, false);
      } else if (target > actual) add(actual + 1, true);
    } else {
      const last = queue[queue.length - 1]!.value;
      if (target !== last) add(target, target > last);
    }
    if (queue.length && queue[0]!.time <= state.timeSeconds)
      return queue.shift()!.value;
    return actual;
  };
  const step = (): Readonly<ServiceState> => {
    if (state.paused || state.phase === "completed") return snapshot();
    const dt = FIXED_DT_SECONDS,
      oldPosition = state.positionMeters,
      oldSpeed = state.speedMps;
    updateSourceSignals(dt);
    const stopForCue = state.nextStop;
    if (stoppedAtStation && oldSpeed === 0 && stopForCue?.arrivalAssetId && !arrivalCues.has(stopForCue.id)) {
      arrivalCues.add(stopForCue.id);
      emit('arrivalCue', { assetId: stopForCue.arrivalAssetId, stationId: stopForCue.id });
    }
    if (stoppedAtStation && stopForCue?.departureAssetId && !departureCues.has(stopForCue.id)) {
      const remainingDwell = Math.max(0, stopForCue.dwellSeconds - state.dwellSeconds);
      const earliestDeparture = Math.max(stopForCue.departureSeconds, state.timeSeconds + remainingDwell);
      if (state.timeSeconds >= earliestDeparture - (stopForCue.departureSoundDurationSeconds ?? 0) ||
        (dwellSatisfied && !state.doorsOpen)) {
        departureCues.add(stopForCue.id);
        emit('departureCue', { assetId: stopForCue.departureAssetId, stationId: stopForCue.id });
      }
    }
    const signal = configuration.trainingSignal;
    if (
      signal &&
      state.signalAspect === "stop" &&
      state.timeSeconds >= signal.releaseSeconds
    ) {
      state.signalAspect = "clear";
      if (state.safetyStatus === "signal-warning")
        state.safetyStatus = "normal";
      emit("signalCleared");
    }
    if (signal && state.signalAspect === "stop") {
      const distance = signal.positionMeters - state.positionMeters;
      if (distance >= 0 && distance < 180)
        state.safetyStatus =
          state.safetyStatus === "intervention"
            ? "intervention"
            : "signal-warning";
      // Authored training ATP: conservative braking-envelope intervention, not source ATS-Sn.
      if (
        signalEnforcement &&
        distance >= 0 &&
        distance < (oldSpeed * oldSpeed) / (2 * 0.85) + 8 &&
        oldSpeed > 0.2
      )
        intervene("Training signal braking envelope");
    }
    for (const limit of limits)
      if (limit.positionMeters <= state.positionMeters)
        state.speedLimitMps = limit.speedMps;
    if (
      configuration.trainingOverspeedProtection &&
      state.speedMps > state.speedLimitMps + 2
    )
      intervene("Authored overspeed supervision");
    state.actualPowerNotch = updateHandle(
      state.doorsOpen || state.emergencyBrake ? 0 : state.powerNotch,
      state.actualPowerNotch,
      "power",
    );
    state.actualBrakeNotch = updateHandle(
      state.doorsOpen ? train.definition.maxBrakeNotch : state.brakeNotch,
      state.actualBrakeNotch,
      "brake",
    );
    const maxAcceleration = Math.max(
      ...train.accelerationCurves.map((c) =>
        Math.max(c.initialAccelerationMps2, c.stageOneAccelerationMps2),
      ),
    );
    const motorMaximumDeceleration = Math.sqrt(
      maxAcceleration * train.serviceDecelerationMps2,
    );
    const brakeRatio = state.actualBrakeNotch / train.definition.maxBrakeNotch;
    let motorDeceleration = 0;
    if (!state.emergencyBrake && oldSpeed >= train.brake.controlSpeedMps) {
      if (state.actualBrakeNotch !== motorBrakePreviousNotch) {
        motorBrakeTimer =
          state.actualBrakeNotch > motorBrakePreviousNotch
            ? train.delays.motorBrakeUp
            : train.delays.motorBrakeDown;
        motorBrakePreviousNotch = state.actualBrakeNotch;
      }
      if (state.actualBrakeNotch !== 0) {
        motorBrakeTimer -= dt;
        if (motorBrakeTimer < 0)
          lastMotorDeceleration = brakeRatio * motorMaximumDeceleration;
        motorDeceleration = lastMotorDeceleration;
      }
    }
    let motorTarget = state.emergencyBrake
      ? 0
      : state.actualBrakeNotch > 0
        ? -motorDeceleration
        : state.actualPowerNotch > 0
          ? accelerationAt(
              train.accelerationCurves[state.actualPowerNotch - 1]!,
              oldSpeed,
            )
          : 0;
    let adhesion = 1;
    for (const point of configuration.adhesionEvents ?? [])
      if (point.positionMeters <= state.positionMeters)
        adhesion = point.multiplier;
    motorTarget = Math.min(
      motorTarget,
      train.staticFriction * adhesion * 9.80665,
    );
    if (state.doorsOpen) motorTarget = 0;
    if (
      state.constantSpeed &&
      motorTarget > 0 &&
      oldSpeed >= constantSpeedTarget
    )
      motorTarget = 0;
    const jerk =
      state.motorAccelerationMps2 < motorTarget
        ? state.motorAccelerationMps2 < 0
          ? train.jerk.brakeDown
          : train.jerk.powerUp
        : state.motorAccelerationMps2 > 0
          ? train.jerk.powerDown
          : train.jerk.brakeUp;
    state.motorAccelerationMps2 = approach(
      state.motorAccelerationMps2,
      motorTarget,
      Math.max(jerk, 10) * dt,
    );
    let targetPressure = state.emergencyBrake
      ? train.brake.emergencyPressurePa
      : brakeRatio * train.brake.servicePressurePa;
    if (
      !state.emergencyBrake &&
      train.brake.control === 2 &&
      oldSpeed > train.brake.controlSpeedMps
    )
      targetPressure =
        (Math.max(
          0,
          brakeRatio * train.serviceDecelerationMps2 - motorMaximumDeceleration,
        ) /
          train.serviceDecelerationMps2) *
        train.brake.servicePressurePa;
    if (
      !state.emergencyBrake &&
      train.brake.control === 1 &&
      oldSpeed > train.brake.controlSpeedMps
    )
      targetPressure = 0;
    const oldPressure = state.brakeCylinderPressurePa;
    if (train.brake.type === 0) {
      Object.assign(state, straightAirBrakeStep(train, {
        brakeCylinderPressurePa: state.brakeCylinderPressurePa,
        mainReservoirPressurePa: state.mainReservoirPressurePa,
        brakePipePressurePa: state.brakePipePressurePa!,
        equalizingReservoirPressurePa: state.equalizingReservoirPressurePa!,
        auxiliaryReservoirPressurePa: state.auxiliaryReservoirPressurePa!,
        straightAirPipePressurePa: state.straightAirPipePressurePa!,
      }, targetPressure, brakeRatio, state.emergencyBrake, dt));
    } else state.brakeCylinderPressurePa = electricBrakePressureStep(
      train, oldPressure, targetPressure, state.emergencyBrake,
    );
    const pressureIncrease = Math.max(
      0,
      state.brakeCylinderPressurePa - oldPressure,
    );
    if (train.brake.type === 1) state.mainReservoirPressurePa = Math.max(
      0,
      state.mainReservoirPressurePa -
        ((0.1 * (0.075 / (train.car.motorCars + train.car.trailerCars))) /
          0.5) *
          pressureIncrease,
    );
    const exhausting =
      oldPressure > targetPressure + 5000 || targetPressure === 0;
    if (exhausting) {
      if (
        state.brakeCylinderPressurePa < oldPressure &&
        oldPressure < pressureSoundThreshold
      ) {
        pressureSoundThreshold = targetPressure;
        emit("brakeRelease", {
          sound:
            targetPressure < 5000
              ? "airZero"
              : oldPressure > train.brake.emergencyPressurePa - 5000
                ? "airHigh"
                : "air",
        });
      }
    } else {
      // Native cylinder sound watermark resets during charging and at a steady plateau.
      pressureSoundThreshold = train.brake.emergencyPressurePa;
    }
    // Deterministic aggregate compressor, explicitly approximated instead of randomized per-car reservoirs.
    if (state.mainReservoirPressurePa < train.brake.reservoirMinimumPa)
      state.mainReservoirPressurePa = Math.min(
        train.brake.reservoirMaximumPa,
        state.mainReservoirPressurePa + 5000 * dt,
      );
    const pneumaticDeceleration =
      (state.brakeCylinderPressurePa / train.brake.servicePressurePa) *
      train.serviceDecelerationMps2;
    const gradientAt = track.gradientAt;
    let gravityAcceleration = 0;
    for (let car = 0; car < carCount; car++) {
      const unit = train.formation?.units[car];
      const center = unit ? state.positionMeters - unit.centerFromFrontMeters
        : state.positionMeters - train.car.lengthMeters / 2 - car * (train.car.lengthMeters + train.car.couplerGapMeters);
      for (const offset of unit?.axles ?? [-train.car.axleOffsetMeters, train.car.axleOffsetMeters]) {
        const gradient = gradientAt(center + offset);
        gravityAcceleration -=
          (9.80665 * gradient) / Math.sqrt(1 + gradient ** 2) / (2 * carCount);
      }
    }
    const frontal =
      train.car.exposedAreaM2 +
      (train.car.motorCars + train.car.trailerCars - 1) *
        train.car.unexposedAreaM2;
    const resistance =
      train.rollingCoefficient * 9.80665 +
      (0.5 * 1.225 * train.aerodynamicCoefficient * frontal * oldSpeed ** 2) /
        train.definition.massKg;
    const acceleration =
      state.motorAccelerationMps2 -
      pneumaticDeceleration -
      resistance +
      gravityAcceleration;
    const duration =
      acceleration < 0 && oldSpeed + acceleration * dt < 0
        ? oldSpeed / -acceleration
        : dt;
    let distance = Math.max(
      0,
      oldSpeed * duration + 0.5 * acceleration * duration ** 2,
    );
    let speed = Math.max(0, oldSpeed + acceleration * dt);
    if (
      state.doorsOpen ||
      (stoppedAtStation && !dwellSatisfied)
    ) {
      distance = 0;
      speed = 0;
    }
    const buffer=buffers.find(b=>b.positionMeters>=oldPosition&&b.positionMeters<=oldPosition+distance);
    if(buffer&&distance>0){
      distance=Math.max(0,buffer.positionMeters-oldPosition);
      state.bufferCollision={positionMeters:buffer.positionMeters,impactSpeedMps:Math.sqrt(Math.max(0,oldSpeed**2+2*acceleration*distance))};
      speed=0;state.powerNotch=0;state.actualPowerNotch=0;state.motorAccelerationMps2=0;
      intervene('Source buffer stop collision');
    }
    state.positionMeters = Math.min(length, state.positionMeters + distance);
    if (state.positionMeters >= length) speed = 0;
    state.speedMps = speed;
    state.accelerationMps2 = (speed - oldSpeed) / dt;
    state.tick++;
    state.timeSeconds = state.tick * dt;
    for(const event of playerDestinations)if(event.forwardCode!==-1&&oldPosition<event.positionMeters&&state.positionMeters>=event.positionMeters)state.destinationCode=event.forwardCode;
    for (const announcement of configuration.announcements ?? [])
      if (
        oldPosition < announcement.positionMeters &&
        state.positionMeters >= announcement.positionMeters &&
        !fired.has(announcement.id)
      ) {
        fired.add(announcement.id);
        emit("announcement", { assetId: announcement.assetId });
      }
    for (const sourceSignal of state.routeSignals ?? []) {
      if (signalEnforcement && sourceSignal.aspect === 'stop' && oldPosition < sourceSignal.positionMeters && state.positionMeters >= sourceSignal.positionMeters) {
        intervene('Source route stop signal passed');
      }
    }
    if (signal) {
      if (
        signalEnforcement &&
        state.signalAspect === "stop" &&
        oldPosition < signal.positionMeters &&
        state.positionMeters >= signal.positionMeters
      )
        intervene("Training stop signal passed");
      const occupied =
        state.positionMeters >= signal.protectedSectionStartMeters &&
        state.positionMeters - trainLength < signal.protectedSectionEndMeters;
      const had = state.occupiedSectionIds.includes(signal.id);
      state.occupiedSectionIds = occupied ? [signal.id] : [];
      if (had && !occupied) emit("sectionCleared");
    }
    if (stoppedAtStation && speed > 0) {
      const departed = state.nextStop!;
      emit("departed", { stationId: departed.id });
      state.completedStopIds.push(departed.id);
      state.currentStopIndex++;
      state.nextStop = stops[state.currentStopIndex] ?? null;
      state.phase = "driving";
      stoppedAtStation = false;
      dwellSatisfied = false;
      state.dwellSeconds = 0;
      state.stopErrorMeters = null;
      state.doorSide = "none";
    }
    // Retire missed targets while still moving, including multiple markers in one tick.
    while (!stoppedAtStation && state.nextStop &&
      state.positionMeters > state.nextStop.positionMeters + STOP_OVERSHOOT_TOLERANCE_METERS) {
      const missed = state.nextStop;
      state.missedStopIds.push(missed.id);
      emit("stationMissed", { stationId: missed.id });
      state.currentStopIndex++;
      state.nextStop = stops[state.currentStopIndex] ?? null;
      state.dwellSeconds = 0;
      dwellSatisfied = false;
      state.stopErrorMeters = null;
      state.scheduleErrorSeconds = null;
      state.doorSide = "none";
      if (!state.nextStop) {
        state.phase = "completed";
        emit("completed");
      }
      updateSourceSignals(0);
    }
    const stop = state.nextStop;
    if (stop && !stoppedAtStation && speed === 0) {
      state.stopErrorMeters = state.positionMeters - stop.positionMeters;
      if (state.stopErrorMeters >= -STOP_SHORT_TOLERANCE_METERS &&
        state.stopErrorMeters <= STOP_OVERSHOOT_TOLERANCE_METERS) {
        stoppedAtStation = true;
        state.phase = "arrived";
        state.scheduleErrorSeconds = state.timeSeconds - stop.arrivalSeconds;
        emit("stationArrived", { stationId: stop.id });
        if (stop.arrivalAssetId && !arrivalCues.has(stop.id)) {
          arrivalCues.add(stop.id);
          emit('arrivalCue', {assetId: stop.arrivalAssetId, stationId: stop.id});
        }
      }
    }
    if (stoppedAtStation && state.doorsOpen) {
      state.dwellSeconds += dt;
      if (state.dwellSeconds + 1e-9 >= stop!.dwellSeconds)
        dwellSatisfied = true;
    }
    if (
      stoppedAtStation &&
      state.currentStopIndex === stops.length - 1 &&
      dwellSatisfied
    ) {
      state.phase = "completed";
      state.completedStopIds.push(stop!.id);
      emit("completed", { stationId: stop!.id });
    }
    return snapshot();
  };
  return {
    get state() {
      return snapshot();
    },
    dispatch,
    step,
    reset,
    jumpToStop,
    setSignalEnforcement(enabled) { signalEnforcement = enabled; },
    drainEvents() {
      const result = events;
      events = [];
      return result;
    },
  };
}
