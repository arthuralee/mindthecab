import { describe, it, expect } from 'vitest';
import { AudioEventLedger } from '../src/client/audioEvents';
import { needleAngle, indicatorFrame } from '../src/client/cab';
describe('browser audio event ledger', () => {
    it('plays a tick event once across repeated render schedules and allows a reset epoch', () => {
        for (const renders of [1, 2, 5]) {
            const ledger = new AudioEventLedger();
            let plays = 0;
            for (let tick = 0; tick < 10; tick++)
                for (let frame = 0; frame < renders; frame++)
                    if (ledger.accept(`1:${tick}`))
                        plays++;
            expect(plays).toBe(10);
            ledger.reset();
            expect(ledger.accept('2:0')).toBe(true);
        }
    });
});
describe('source panel indication', () => { it('uses selected source sweep and combined handle strip ordering', () => { expect(needleAngle(0, 102, 65)).toBeCloseTo(245 * Math.PI / 180); expect(needleAngle(102, 102, 65)).toBeCloseTo(475 * Math.PI / 180); expect(indicatorFrame({ powerNotch: 3, brakeNotch: 0, emergencyBrake: false })).toBe(0); expect(indicatorFrame({ powerNotch: 0, brakeNotch: 3, emergencyBrake: false })).toBe(6); expect(indicatorFrame({ powerNotch: 0, brakeNotch: 0, emergencyBrake: true })).toBe(7); }); });
