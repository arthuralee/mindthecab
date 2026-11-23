import {FRAME_STALL_THRESHOLD_SECONDS, STALL_ADVANCE_SECONDS} from '../core/simulation';

/** Fixed-size samples: diagnostic cost and memory must not grow with a journey. */
export class FrameSeries {
    private values: Float64Array;
    private cursor = 0;
    private stored = 0;
    private count = 0;
    private maxMs = 0;
    private over100Ms = 0;
    constructor(capacity = 3600) { this.values = new Float64Array(capacity); }
    add(ms: number) {
        if (!Number.isFinite(ms) || ms < 0) return;
        this.values[this.cursor] = ms;
        this.cursor = (this.cursor + 1) % this.values.length;
        this.stored = Math.min(this.stored + 1, this.values.length);
        this.count++;
        this.maxMs = Math.max(this.maxMs, ms);
        if (ms > 100) this.over100Ms++;
    }
    reset() { this.cursor = this.stored = this.count = this.maxMs = this.over100Ms = 0; }
    summary() {
        const sorted = this.values.slice(0, this.stored).sort();
        return {count: this.count, samples: this.stored, p95Ms: sorted[Math.floor(this.stored * .95)] ?? 0, maxMs: this.maxMs, over100Ms: this.over100Ms};
    }
}

interface FrameContext {
    positionMeters: number;
    timeSeconds: number;
    running: boolean;
    pendingAssets: number;
}
interface Phase {calls: number; totalMs: number; maxMs: number}
interface SlowFrame extends FrameContext {frameMs: number; discarded: boolean; workMs: Record<string, number>}
interface Operation {phase: string; ms: number; detail?: string; kind: 'work' | 'elapsed'}

/** Local, bounded flight recorder. Async load durations include waiting, not just CPU. */
export class RuntimePerformance {
    private phases = new Map<string, Phase>();
    private intervalWork: Record<string, number> = {};
    private slowFrames: SlowFrame[] = [];
    private operations: Operation[] = [];
    private pauses: {reason: string; positionMeters: number; timeSeconds: number}[] = [];
    private discardedFrames = 0;
    private discardedSeconds = 0;
    constructor(private now: () => number = () => performance.now()) {}
    measure<T>(phase: string, work: () => T, detail?: string): T {
        const start = this.now();
        try { return work(); }
        finally { this.record(phase, this.now() - start, 'work', detail); }
    }
    async measureAsync<T>(phase: string, work: () => Promise<T>, detail?: string): Promise<T> {
        const start = this.now();
        try { return await work(); }
        finally { this.record(phase, this.now() - start, 'elapsed', detail); }
    }
    private record(phase: string, ms: number, kind: Operation['kind'], detail?: string) {
        const stats = this.phases.get(phase) ?? {calls: 0, totalMs: 0, maxMs: 0};
        stats.calls++; stats.totalMs += ms; stats.maxMs = Math.max(stats.maxMs, ms);
        this.phases.set(phase, stats);
        if (kind === 'work') this.intervalWork[phase] = (this.intervalWork[phase] ?? 0) + ms;
        if (ms >= 50) {
            this.operations.push({phase, ms, kind, detail});
            if (this.operations.length > 80) this.operations.shift();
        }
    }
    frame(frameMs: number, context: FrameContext) {
        const discarded = frameMs > FRAME_STALL_THRESHOLD_SECONDS * 1000 && context.running;
        if (discarded) { this.discardedFrames++; this.discardedSeconds += frameMs / 1000 - STALL_ADVANCE_SECONDS; }
        if (frameMs >= 100) {
            this.slowFrames.push({...context, frameMs, discarded, workMs: this.intervalWork});
            if (this.slowFrames.length > 80) this.slowFrames.shift();
        }
        this.intervalWork = {};
    }
    pause(reason: string, state: {positionMeters: number; timeSeconds: number}) {
        this.pauses.push({reason, positionMeters: state.positionMeters, timeSeconds: state.timeSeconds});
        if (this.pauses.length > 40) this.pauses.shift();
    }
    report() {
        return {
            discardedFrames: this.discardedFrames, discardedSeconds: this.discardedSeconds,
            phases: Object.fromEntries([...this.phases].map(([name, stats]) => [name, {...stats}])),
            slowFrames: this.slowFrames.map(frame => ({...frame, workMs: {...frame.workMs}})),
            slowOperations: this.operations.map(operation => ({...operation})),
            pauses: this.pauses.map(pause => ({...pause})),
        };
    }
}
