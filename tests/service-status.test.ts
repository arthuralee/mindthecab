import { describe, expect, it } from 'vitest';
import { createService, type ServiceState } from '../src/core/service';
import { serviceStatus } from '../src/client/serviceStatus';
import { parseTrainDat } from '../src/import/train';
import { a246Characteristics } from './fixtures/a246-characteristics';

const state = { phase: 'boarding', paused: false, safetyStatus: 'normal', emergencyBrake: false, positionMeters: 445, nextStop: { positionMeters: 445, dwellSeconds: 15, departureSeconds: 15 }, dwellSeconds: 0, timeSeconds: 17, doorsOpen: true, speedMps: 0, brakeNotch: 0, powerNotch: 0 } as ServiceState;
const status = (changes: Partial<ServiceState> = {}) => serviceStatus({ ...state, ...changes }, 2270);

function simulation(initialSpeedMps?: number) {
    const stops = [445, 447, 2270].map((positionMeters, index) => ({
        id: `stop-${index}`, name: `Stop ${index}`, positionMeters,
        arrivalSeconds: 0, departureSeconds: index === 0 ? 25 : 45,
        dwellSeconds: 15, doorSide: 'left' as const, sourceLine: index + 1,
    }));
    return createService({ schemaVersion: 1, id: 'status', name: 'Status', speedLimitMps: 30,
        segments: [{ id: 'flat', lengthMeters: 2500, curvaturePerMeter: 0, gradient: 0 }], stations: [],
    }, parseTrainDat(a246Characteristics), { startPositionMeters: 445, stops, ...(initialSpeedMps === undefined ? {} : { initialSpeedMps }) });
}

describe('departure guidance', () => {
    it('counts down the later dwell or timetable gate with consistent MM:SS rounding', () => {
        expect(status()).toBe('Departure in 00:15');
        expect(status({ dwellSeconds: 5, timeSeconds: 1 })).toBe('Departure in 00:14');
        expect(status({ dwellSeconds: 5, timeSeconds: 17 })).toBe('Departure in 00:10');
        expect(status({ dwellSeconds: 14.01 })).toBe('Departure in 00:01');
        expect(status({ dwellSeconds: 14.9999999999 })).toBe('Close doors (O)');
        expect(status({ nextStop: { ...state.nextStop!, departureSeconds: 82 }, timeSeconds: 17 })).toBe('Departure in 01:05');
    });

    it('changes to close doors then ready at zero, including with brakes applied', () => {
        expect(status({ dwellSeconds: 15, timeSeconds: 15 })).toBe('Close doors (O)');
        expect(status({ dwellSeconds: 15, doorsOpen: false, brakeNotch: 2 })).toBe('Ready to depart');
        expect(status({ dwellSeconds: 15, doorsOpen: false, powerNotch: 3, brakeCylinderPressurePa: 50000 })).toBe('Ready to depart');
        expect(status({ dwellSeconds: 15, doorsOpen: false, powerNotch: 3, brakeCylinderPressurePa: 0 })).toBe('Ready to depart');
    });

    it('keeps each relevant countdown or action when paused', () => {
        for (const changes of [{}, { dwellSeconds: 15 }, { dwellSeconds: 15, doorsOpen: false }, { doorsOpen: false }]) {
            expect(status({ ...changes, paused: true })).toBe(status(changes));
        }
        const sim = simulation();
        for (let i = 0; i < 60; i++) sim.step();
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:24');
        sim.dispatch({ type: 'pause' });
        for (let i = 0; i < 120; i++) sim.step();
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:24');
        sim.dispatch({ type: 'resume' });
        for (let i = 0; i < 60; i++) sim.step();
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:23');
    });

    it('matches actual door interlocks and timetable after an early close attempt', () => {
        const sim = simulation();
        sim.dispatch({ type: 'toggleDoors' });
        expect(sim.state.doorsOpen).toBe(true);
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:25');
        for (let i = 0; i < 15 * 60; i++) sim.step();
        sim.dispatch({ type: 'toggleDoors' });
        expect(sim.state.doorsOpen).toBe(false);
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:10');
        for (let i = 0; i < 10 * 60; i++) sim.step();
        expect(serviceStatus(sim.state, 2270)).toBe('Ready to depart');
    });

    it('requires doors at a subsequent arrival and avoids counting the next stop while driving', () => {
        const sim = simulation(0);
        sim.step();
        expect(sim.state.phase).toBe('arrived');
        expect(serviceStatus(sim.state, 2270)).toBe('Open doors (O)');
        sim.dispatch({ type: 'toggleDoors' });
        expect(serviceStatus(sim.state, 2270)).toBe('Departure in 00:45');
        expect(status({ phase: 'driving', speedMps: 10, doorsOpen: false })).toBe('');
        expect(status({ doorsOpen: false })).toBe('Open doors (O)');
    });

    it('stays silent during ordinary driving and stops between stations', () => {
        for (const controls of [
            { speedMps: 10, brakeNotch: 0, powerNotch: 0 },
            { speedMps: 10, brakeNotch: 0, powerNotch: 3 },
            { speedMps: 10, brakeNotch: 3, powerNotch: 0 },
            { speedMps: 0, brakeNotch: 3, powerNotch: 0 },
            { speedMps: 0, brakeNotch: 0, powerNotch: 0 },
            { speedMps: 0, brakeNotch: 0, powerNotch: 3, brakeCylinderPressurePa: 50000 },
            { speedMps: 0, brakeNotch: 0, powerNotch: 3, brakeCylinderPressurePa: 0 },
        ]) {
            expect(status({ phase: 'driving', doorsOpen: false, ...controls })).toBe('');
            expect(status({ phase: 'driving', doorsOpen: false, paused: true, ...controls })).toBe('');
        }
    });

    it('preserves safety, emergency and completion guidance while paused without prompting an overshoot restart', () => {
        expect(status({ paused: true, safetyStatus: 'intervention' })).toContain('Safety intervention');
        expect(status({ paused: true, emergencyBrake: true })).toContain('Emergency brake');
        expect(status({ paused: true, phase: 'driving', positionMeters: 456 })).toBe('');
        expect(status({ paused: true, phase: 'completed' })).toContain('Service complete');
        expect(status({ dwellSeconds: 15, doorsOpen: false, safetyStatus: 'signal-warning' })).toContain('wait for clearance');
        expect(status({ phase: 'driving', safetyStatus: 'signal-warning', speedMps: 10 })).toContain('prepare to stop');
    });
});
