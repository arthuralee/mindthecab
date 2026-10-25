import type { CabState } from '../../../src/client/cab';

const DEG = Math.PI / 180;
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));

/** Clockwise dial sweep, expressed as the rotation of a physical, upward-pointing needle. */
export function artCabNeedleRadians(value: number, maximum: number): number {
    return (130 - 260 * clamp(value, maximum) / maximum) * DEG;
}

/** These are the only illuminated indications supported by the simulation. */
export function artCabReadings(state: CabState) {
    return {
        speedKmh: Math.max(0, state.speedMps * 3.6),
        brakeCylinderKpa: Math.max(0, state.brakeCylinderPressurePa / 1000),
        mainReservoirKpa: Math.max(0, state.mainReservoirPressurePa / 1000),
        doorsClosed: !state.doorsOpen,
        emergencyBrake: state.emergencyBrake,
        // Centre is coast; brake takes precedence, with a separate emergency detent.
        handleRadians: (state.emergencyBrake ? -68 : state.brakeNotch > 0
            ? -clamp(state.brakeNotch, 3) * 18 : clamp(state.powerNotch, 3) * 18) * DEG,
    };
}

