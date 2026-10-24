import type { ImportedTrain } from "../import/train";
import type {
  ServiceCommand,
  ServiceConfiguration,
  ServiceState,
} from "./service";

/** Developer assistance issues ordinary controls only; it cannot change train state. */
export function serviceDrivingCommands(
  state: Readonly<ServiceState>,
  train: ImportedTrain,
  configuration: ServiceConfiguration,
): ServiceCommand[] {
  if (state.paused || state.phase === "completed") return [];
  if (state.emergencyBrake)
    return state.speedMps === 0 ? [{ type: "acknowledge" }] : [];
  const stop = state.nextStop;
  if (!stop) return [];
  if (state.phase === "boarding" || state.phase === "arrived") {
    if (state.dwellSeconds + 1e-8 < stop.dwellSeconds)
      return state.doorsOpen ? [] : [{ type: "toggleDoors" }];
    if (state.timeSeconds + 1e-8 < stop.departureSeconds) return [];
    if (state.currentStopIndex === configuration.stops.length - 1) return [];
    return [
      ...(state.doorsOpen ? [{ type: "toggleDoors" } as ServiceCommand] : []),
      { type: "setBrake", notch: 0 },
      { type: "setPower", notch: 1 },
    ];
  }
  const signal = configuration.trainingSignal;
  const red =
    signal &&
    state.signalAspect === "stop" &&
    state.positionMeters < signal.positionMeters;
  const target = Math.min(
    stop.positionMeters,
    red ? signal.positionMeters - 20 : Infinity,
  );
  const remaining = target - state.positionMeters;
  if (remaining < 0 && state.speedMps === 0) return [];
  const desiredSpeed = Math.min(
    13,
    Math.sqrt(Math.max(0, 2 * 0.65 * (remaining - 1))),
  );
  // Feedback handles source-gradient changes and can creep back toward a marker after an early stop.
  let power = 0,
    brake = 0;
  if (state.speedMps > desiredSpeed + 0.15 || remaining <= 2)
    brake = state.speedMps > desiredSpeed + 1 ? 3 : 1;
  else if (state.speedMps < desiredSpeed - 0.5)
    power = state.speedMps < 8 ? 3 : 1;
  const commands: ServiceCommand[] = [];
  if (brake !== state.brakeNotch)
    commands.push({ type: "setBrake", notch: brake });
  if (power !== state.powerNotch)
    commands.push({ type: "setPower", notch: power });
  return commands;
}
