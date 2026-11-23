import {describe, it, expect} from 'vitest';
import {FrameSeries, RuntimePerformance} from '../src/client/runtimePerformance';

describe('bounded runtime performance recording', () => {
    it('bounds samples across a long journey while retaining total frame and spike counts', () => {
        const frames = new FrameSeries(4);
        for (const ms of [500, 200, 16, 17, 18, 19]) frames.add(ms);
        expect(frames.summary()).toEqual({count: 6, samples: 4, p95Ms: 19, maxMs: 500, over100Ms: 2});
        frames.reset();
        expect(frames.summary()).toEqual({count: 0, samples: 0, p95Ms: 0, maxMs: 0, over100Ms: 0});
    });
    it('attributes a slow frame to preceding synchronous work and preserves failures', async () => {
        let now = 0;
        const recorder = new RuntimePerformance(() => now);
        expect(() => recorder.measure('place', () => {now += 120; throw new Error('bad mesh');}, 'asset')).toThrow('bad mesh');
        await recorder.measureAsync('load', async () => {now += 1000;});
        recorder.frame(1150, {positionMeters: 19000, timeSeconds: 2100, running: true, pendingAssets: 2});
        const report = recorder.report();
        expect(report.discardedFrames).toBe(1);
        expect(report.discardedSeconds).toBeCloseTo(1.05);
        expect(report.slowFrames[0].workMs).toEqual({place: 120});
        expect(report.slowOperations.map(operation => operation.kind)).toEqual(['work', 'elapsed']);
        expect(report.phases.place).toEqual({calls: 1, totalMs: 120, maxMs: 120});
        report.slowFrames[0].workMs.place = 0;
        expect(recorder.report().slowFrames[0].workMs.place).toBe(120);
    });
    it('bounds events and distinguishes render stalls from explicit pauses', () => {
        let now = 0;
        const recorder = new RuntimePerformance(() => now);
        for (let index = 0; index < 200; index++) {
            recorder.measure('render', () => {now += 300;});
            recorder.frame(300, {positionMeters: index, timeSeconds: index, running: false, pendingAssets: 0});
            recorder.pause('window-blur', {positionMeters: index, timeSeconds: index});
        }
        const report = recorder.report();
        expect(report.slowFrames).toHaveLength(80);
        expect(report.slowOperations).toHaveLength(80);
        expect(report.pauses).toHaveLength(40);
        expect(report.discardedFrames).toBe(0);
        expect(report.phases.render.calls).toBe(200);
    });
});
