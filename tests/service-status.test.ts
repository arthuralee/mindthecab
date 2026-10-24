import { describe, expect, it } from 'vitest';
import type { ServiceState } from '../src/core/service';
import { serviceStatus } from '../src/client/serviceStatus';
const state = { phase: 'boarding', paused: false, safetyStatus: 'normal', emergencyBrake: false, positionMeters: 445, nextStop: { positionMeters: 445, dwellSeconds: 15, departureSeconds: 15 }, dwellSeconds: 0, timeSeconds: 17, doorsOpen: false, speedMps: 0, brakeNotch: 0, powerNotch: 0 } as ServiceState;
describe('departure guidance', () => {
    it('explains recovery from doors closed before boarding rather than a zero-second timetable wait', () => {
        expect(serviceStatus(state, 2270)).toContain('reopen doors with O for 15s');
        expect(serviceStatus({ ...state, doorsOpen: true, dwellSeconds: 5 }, 2270)).toContain('keep doors open for 10s');
    });
    it('distinguishes timetable, brake, ready and paused holds', () => {
        expect(serviceStatus({ ...state, dwellSeconds: 15, timeSeconds: 10 }, 2270)).toContain('departure in 5s');
        expect(serviceStatus({ ...state, dwellSeconds: 15, brakeNotch: 2 }, 2270)).toContain('release brakes with J');
        expect(serviceStatus({ ...state, dwellSeconds: 15 }, 2270)).toContain('increase power with D');
        expect(serviceStatus({ ...state, paused: true }, 2270)).toContain('Resume');
        expect(serviceStatus({ ...state, dwellSeconds: 15, powerNotch: 3, brakeCylinderPressurePa: 50000 }, 2270)).toContain('waiting for brakes to release');
        expect(serviceStatus({ ...state, dwellSeconds: 15, powerNotch: 3, brakeCylinderPressurePa: 0 }, 2270)).toContain('traction building');
    });
});
