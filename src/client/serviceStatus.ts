import type { ServiceState } from '../core/service';

/** Explain the active interlock using the same live state shown by the instruments. */
export function serviceStatus(s: Readonly<ServiceState>, destinationMeters: number): string {
    if (s.phase === 'completed') return 'Service complete · reset to drive again.';
    if (s.safetyStatus === 'intervention') return 'Safety intervention · stop, then press Q to reset safety.';
    if (s.emergencyBrake) return 'Emergency brake applied · press Q to release.';
    if (s.positionMeters > (s.nextStop?.positionMeters ?? destinationMeters) + 5) return 'Stop marker passed · reset to retry.';
    const atStation = s.phase === 'boarding' || s.phase === 'arrived';
    const dwellRemaining = Math.ceil(Math.max(0, (s.nextStop?.dwellSeconds ?? 0) - s.dwellSeconds - 1e-9));
    const departureRemaining = Math.ceil(Math.max(0, (s.nextStop?.departureSeconds ?? 0) - s.timeSeconds - 1e-9));
    if (atStation) {
        // Closed doors cannot advance dwell, including at each subsequent arrival.
        if (!s.doorsOpen && dwellRemaining > 0) return 'Open doors (O)';
        const remaining = Math.max(dwellRemaining, departureRemaining);
        if (remaining > 0) {
            const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
            const seconds = String(remaining % 60).padStart(2, '0');
            return `Departure in ${minutes}:${seconds}`;
        }
        if (s.doorsOpen) return 'Close doors (O)';
        if (s.safetyStatus === 'signal-warning') return 'Stop signal ahead · wait for clearance.';
        return 'Ready to depart';
    }
    if (s.safetyStatus === 'signal-warning') return 'Stop signal ahead · prepare to stop.';
    return '';
}
