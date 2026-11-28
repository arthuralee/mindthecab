import type { SimulationSnapshot } from "./contracts";

export const FIXED_DT_SECONDS = 1 / 60;
export const FRAME_STALL_THRESHOLD_SECONDS = 0.25;
export const STALL_ADVANCE_SECONDS = 0.1;

/** Wall time is only an input to the accumulator, never the physics integrator. */
export function createFixedStepRunner(
  simulation: { readonly state: Pick<SimulationSnapshot, "tick" | "phase" | "paused">; step(): unknown },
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
