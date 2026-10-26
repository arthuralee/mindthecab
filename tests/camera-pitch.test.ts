import {describe, expect, it} from 'vitest';
import {createCameraPitchDamping} from '../src/client/cameraPitch';

describe('cab pitch damping', () => {
    it.each([-.04, .04])('softens a grade change to %s without overshoot', target => {
        const pitch = createCameraPitchDamping();
        expect(pitch(0, 0)).toBe(0);
        const first = pitch(target, 1 / 60);
        expect(Math.abs(first)).toBeGreaterThan(0);
        expect(Math.abs(first)).toBeLessThan(Math.abs(target) / 10);
        let settled = first;
        for (let frame = 1; frame < 30; frame++) {
            const next = pitch(target, 1 / 60);
            expect(Math.abs(next)).toBeGreaterThan(Math.abs(settled));
            expect(Math.abs(next)).toBeLessThan(Math.abs(target));
            settled = next;
        }
        expect(Math.abs(settled - target)).toBeLessThan(Math.abs(target) * .07);
    });

    it('has the same response at 30, 60 and 144 fps', () => {
        const result = (fps: number) => {
            const pitch = createCameraPitchDamping();
            pitch(0, 0);
            let value = 0;
            for (let frame = 0; frame < fps; frame++) value = pitch(.03, 1 / fps);
            return value;
        };
        expect(result(30)).toBeCloseTo(result(60), 12);
        expect(result(144)).toBeCloseTo(result(60), 12);
    });

    it('freezes during pause or delivery holds, then continues on resume', () => {
        const pitch = createCameraPitchDamping();
        pitch(0, 0);
        const held = pitch(.03, .1);
        for (let frame = 0; frame < 60; frame++) expect(pitch(.03, 0)).toBe(held);
        expect(pitch(.03, .1)).toBeGreaterThan(held);
    });

    it('starts on the actual slope and discards history for reset/inspection draws', () => {
        const pitch = createCameraPitchDamping();
        expect(pitch(.02, 0)).toBe(.02);
        pitch(-.04, .1);
        expect(pitch(.05)).toBe(.05);
        expect(pitch(-.03)).toBe(-.03);
        // Returning to live view must not ease from the remote inspection pose.
        expect(pitch(.01, 0)).toBe(.01);
        expect(pitch(.01, .1)).toBe(.01);
    });
});
