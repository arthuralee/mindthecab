import type { TickCommand } from "../core/contracts";

/** Actual inputs recorded against the synthetic fixture; no state changes outside commands. */
export const fullServiceReplay: readonly TickCommand[] = [
  { tick: 0, command: { type: "toggleDoors" } },
  { tick: 0, command: { type: "setPower", notch: 4 } },
  { tick: 864, command: { type: "setPower", notch: 0 } },
  { tick: 4198, command: { type: "setPower", notch: 0 } },
  { tick: 4198, command: { type: "setBrake", notch: 6 } },
  { tick: 4791, command: { type: "toggleDoors" } },
];
export const fullServiceReplayTicks = 5091;
