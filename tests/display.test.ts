import { describe, it, expect } from 'vitest';
import { instrumentValues } from '../src/client/display';
import type { SimulationSnapshot } from '../src/core/contracts';
const snapshot: SimulationSnapshot = { tick: 2640, timeSeconds: 44, positionMeters: 775.4, speedMps: 12.5, accelerationMps2: -.4, powerNotch: 2, brakeNotch: 3, doorsOpen: false, paused: false, phase: 'driving', dwellSeconds: 0, stopErrorMeters: null };
describe('recorded instrument snapshots', () => { it('converts SI speed and displays handles, doors and remaining chainage', () => { expect(instrumentValues(snapshot, 1100)).toEqual({ speed: '45.0', power: 'P2', brake: 'B3', doors: 'CLOSED', distance: '325', error: '—' }); }); it('shows signed stopping feedback and open doors on arrival', () => { expect(instrumentValues({ ...snapshot, positionMeters: 1101.2, speedMps: 0, doorsOpen: true, stopErrorMeters: 1.2 }, 1100)).toEqual({ speed: '0.0', power: 'P2', brake: 'B3', doors: 'OPEN', distance: '0', error: '+1.2 m' }); }); });
it('uses the supplied destination chainage', () => { expect(instrumentValues(snapshot, 2000).distance).toBe('1225'); });
