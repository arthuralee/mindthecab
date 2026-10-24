import type { ServiceState } from '../core/service';

/** Explain the active interlock using the same live state shown by the instruments. */
export function serviceStatus(s: Readonly<ServiceState>, destinationMeters: number): string {
    if (s.phase === 'completed') return 'Service complete · reset to drive again.';
    if (s.paused) return 'Paused · Resume to continue the departure countdown.';
    if (s.safetyStatus === 'intervention') return 'Safety intervention · stop, then press Q to reset safety.';
    if (s.emergencyBrake) return 'Emergency brake applied · press Q to release.';
    if (s.positionMeters > (s.nextStop?.positionMeters ?? destinationMeters) + 5) return 'Stop marker passed · reset to retry.';
    const atStation = s.phase === 'boarding' || s.phase === 'arrived';
    const dwellRemaining = Math.ceil(Math.max(0, (s.nextStop?.dwellSeconds ?? 0) - s.dwellSeconds - 1e-9));
    const departureRemaining = Math.ceil(Math.max(0, (s.nextStop?.departureSeconds ?? 0) - s.timeSeconds - 1e-9));
    if (s.doorsOpen) {
        if (dwellRemaining > 0) return `Departure held · keep doors open for ${dwellRemaining}s boarding, then close with O.`;
        if (departureRemaining > 0) return `Boarding complete · departure in ${departureRemaining}s. Close doors with O when ready.`;
        return 'Ready to depart · close doors with O, release brakes with J, then apply power with D.';
    }
    if (atStation && dwellRemaining > 0) return `Departure held · reopen doors with O for ${dwellRemaining}s boarding.`;
    if (atStation && departureRemaining > 0) return `Departure held · timetable departure in ${departureRemaining}s.`;
    if (s.speedMps > .1) return s.brakeNotch > 0 ? 'Braking for the next stop.' : s.powerNotch > 0 ? 'Under power.' : 'Coasting.';
    if (s.powerNotch > 0) return s.brakeCylinderPressurePa > 5000 ? 'Power selected · waiting for brakes to release.' : 'Power selected · traction building.';
    return s.brakeNotch > 0 ? 'Doors closed · release brakes with J, then apply power with D.' : 'Ready · increase power with D or the POWER + button.';
}
