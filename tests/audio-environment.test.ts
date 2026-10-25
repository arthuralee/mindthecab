import {islandAudioEnvironment} from '../tools/remaster/islandPresentation';
import { describe, expect, it } from 'vitest';
import { audioEnvironmentAt } from '../src/client/audioEnvironment';
describe('authored representative acoustics', () => {
    it('preserves original mix and restores it outside the sample', () => {
        for (const distance of [0, 390, 500, 520, 650, 870, 2000]) {
            const mix = audioEnvironmentAt(distance);
            expect(mix.reflectionGain).toBe(0); expect(mix.motorGain).toBe(1); expect(mix.runningGain).toBe(1);
        }
        for (const distance of [0, 390, 870, 2000]) expect(audioEnvironmentAt(distance, islandAudioEnvironment).reflectionGain).toBe(0);
    });
    it('transitions continuously across station, tunnel and sample boundaries with bounded gain', () => {
        let previous = audioEnvironmentAt(380, islandAudioEnvironment);
        for (let distance = 380.1; distance <= 880; distance += .1) {
            const current = audioEnvironmentAt(distance, islandAudioEnvironment);
            expect(Math.abs(current.reflectionGain - previous.reflectionGain)).toBeLessThan(.002);
            expect(current.reflectionGain).toBeGreaterThanOrEqual(0);
            expect(current.reflectionGain).toBeLessThanOrEqual(.131);
            expect(current.motorGain + current.reflectionGain).toBeLessThan(1.06);
            previous = current;
        }
        expect(audioEnvironmentAt(650, islandAudioEnvironment).reflectionGain).toBeGreaterThan(audioEnvironmentAt(450, islandAudioEnvironment).reflectionGain);
    });
});
