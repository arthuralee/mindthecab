import { selectMotorSounds, type ImportedTrain } from '../import/train';
import type { ImportedService } from '../content/imported';
import { AudioEventLedger } from './audioEvents';
export interface AudioState {
    speedMps: number;
    motorAccelerationMps2: number;
    actualBrakeNotch: number;
    paused: boolean;
    phase: string;
    brakeCylinderPressurePa: number;
    rollingSoundIndex?: number;
}
export interface AudioTickEvent {
    id: string;
    type: string;
    assetId?: string;
    sound?: string;
}
interface Voice {
    source: AudioBufferSourceNode;
    gain: GainNode;
    sample: string;
}
export class TrainAudio {
    private context: AudioContext | null = null;
    private buffers = new Map<string, AudioBuffer>();
    private names = new Map<string, string>();
    private loops = new Map<string, Voice>();
    private shots = new Set<AudioBufferSourceNode>();
    private allLoopVoices = new Set<Voice>();
    private initialization: Promise<void> | null = null;
    private ledger = new AudioEventLedger();
    private groups = {} as Record<'motor' | 'running' | 'effects' | 'announcements', GainNode>;
    private master: GainNode | null = null;
    private captureDestination: MediaStreamAudioDestinationNode | null = null;
    private recorder: MediaRecorder | null = null;
    private chunks: Blob[] = [];
    private muted = false;
    private enabled = false;
    private volumes = { motor: .55, running: .45, effects: .65, announcements: .8 };
    readonly errors: string[] = [];
    private playCounts: Record<string, number> = {};
    private playLog: {
        name: string;
        contextTimeSeconds: number;
    }[] = [];
    private captureStartContextSeconds: number | null = null;
    lastRecording: Blob | null = null;
    constructor(private train: ImportedTrain, private service: ImportedService) { }
    private async initialize(): Promise<void> {
        if (!this.context) {
            this.context = new AudioContext();
            const ctx = this.context;
            this.master = ctx.createGain();
            const limiter = ctx.createDynamicsCompressor();
            limiter.threshold.value = -10;
            limiter.knee.value = 8;
            limiter.ratio.value = 6;
            this.master.connect(limiter);
            const outputHeadroom=ctx.createGain();outputHeadroom.gain.value=.75;
            limiter.connect(outputHeadroom);outputHeadroom.connect(ctx.destination);
            this.captureDestination = ctx.createMediaStreamDestination();
            outputHeadroom.connect(this.captureDestination);
            for (const group of Object.keys(this.volumes) as (keyof typeof this.volumes)[]) {
                this.groups[group] = ctx.createGain();
                this.groups[group].gain.value = this.volumes[group];
                this.groups[group].connect(this.master);
            }
            const assets = Object.values(this.service.assets).filter(a => a.kind === 'audio');
            const decodedBuffers = new Map<string, AudioBuffer>();
            const decodedNames = new Map<string, string>();
            await Promise.all(assets.map(async (asset) => {
                const response = await fetch(asset.url);
                if (!response.ok)
                    throw new Error(`Audio ${response.status}: ${asset.sourcePath}`);
                const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
                decodedBuffers.set(asset.id, buffer);
                decodedNames.set(asset.sourcePath.replaceAll('\\', '/').split('/').at(-1)!.toLowerCase(), asset.id);
            }));
            this.buffers = decodedBuffers;
            this.names = decodedNames;
        }
    }
    async start(): Promise<void> {
        if (!this.initialization)
            this.initialization = this.initialize().catch(async (error) => {
                const ctx = this.context;
                this.context = null;
                this.buffers.clear();
                this.names.clear();
                this.master = null;
                this.captureDestination = null;
                this.initialization = null;
                if (ctx && ctx.state !== 'closed')
                    await ctx.close();
                throw new Error(`Required train audio could not decode; retry after checking the content build. ${error}`);
            });
        await this.initialization;
        this.enabled = true;
        await this.context!.resume();
        this.applyMaster();
    }
    setMuted(muted: boolean) { this.muted = muted; this.applyMaster(); }
    setVolume(group: keyof typeof this.volumes, value: number) {
        this.volumes[group] = Math.max(0, Math.min(1, value));
        if (this.groups[group])
            this.groups[group].gain.value = this.volumes[group];
    }
    private applyMaster() {
        if (this.master)
            this.master.gain.value = (this.enabled && !this.muted) ? .75 : 0;
    }
    private stopAll() {
        for (const voice of this.allLoopVoices)
            try {
                voice.source.stop();
                voice.source.disconnect();
                voice.gain.disconnect();
            }
            catch { }
        this.allLoopVoices.clear();
        this.loops.clear();
        for (const source of this.shots)
            try {
                source.stop();
                source.disconnect();
            }
            catch { }
        this.shots.clear();
    }
    pause() { this.enabled = false; this.applyMaster(); this.stopAll(); }
    resume() { this.enabled = true; void this.context?.resume(); this.applyMaster(); }
    reset() { this.stopAll(); this.ledger.reset(); this.playCounts = {}; this.playLog = []; }
    private asset(name: string): string { return this.names.get(name.toLowerCase()) ?? name; }
    private loop(key: string, name: string, rate: number, gain: number, group: keyof typeof this.volumes) {
        const ctx = this.context;
        if (!ctx || !this.enabled)
            return;
        const id = this.asset(name);
        const buffer = this.buffers.get(id);
        if (!buffer || gain < .001) {
            this.removeLoop(key);
            return;
        }
        let voice = this.loops.get(key);
        if (voice?.sample !== id) {
            this.removeLoop(key);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const node = ctx.createGain();
            node.gain.value = 0;
            source.connect(node);
            node.connect(this.groups[group]);
            source.start();
            voice = { source, gain: node, sample: id };
            this.loops.set(key, voice);
            this.allLoopVoices.add(voice);
            const tracked = voice;
            source.onended = () => { this.allLoopVoices.delete(tracked); source.disconnect(); node.disconnect(); };
        }
        voice.source.playbackRate.setTargetAtTime(Math.max(.05, Math.min(4, rate)), ctx.currentTime, .035);
        voice.gain.gain.setTargetAtTime(Math.max(0, gain), ctx.currentTime, .04);
    }
    private removeLoop(key: string) {
        const voice = this.loops.get(key);
        if (!voice)
            return;
        this.loops.delete(key);
        const t = this.context!.currentTime;
        voice.gain.gain.setTargetAtTime(0, t, .02);
        voice.source.stop(t + .12);
    }
    private shot(name: string, group: keyof typeof this.volumes) {
        const ctx = this.context;
        if (!ctx || !this.enabled)
            return;
        const buffer = this.buffers.get(this.asset(name));
        if (!buffer) {
            this.errors.push(`Unresolved sound ${name}`);
            return;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        this.playCounts[name] = (this.playCounts[name] ?? 0) + 1;
        this.playLog.push({ name, contextTimeSeconds: ctx.currentTime });
        source.connect(this.groups[group]);
        this.shots.add(source);
        source.onended = () => { this.shots.delete(source); source.disconnect(); };
        source.start();
    }
    update(state: AudioState, events: readonly AudioTickEvent[]) {
        if (state.paused) {
            this.pause();
            return;
        }
        if (!this.enabled || !this.context)
            return;
        const voices = selectMotorSounds(this.train, state.speedMps, state.motorAccelerationMps2);
        const keys = new Set<string>();
        for (const voice of voices) {
            const key = `motor-${voice.table}`;
            keys.add(key);
            this.loop(key, `Motor${voice.sampleIndex}.wav`, voice.pitch, voice.gain, 'motor');
        }
        for (const key of this.loops.keys())
            if (key.startsWith('motor-') && !keys.has(key))
                this.removeLoop(key);
        const speed = Math.abs(state.speedMps);
        this.loop('rolling', this.train.sounds[`run${state.rollingSoundIndex ?? 4}`] ?? 'Run4.wav', speed / 12, Math.min(.65, speed / 18), 'running');
        this.loop('cab-equipment', this.train.sounds.loop, 1, .08, 'running');
        for (const event of events) {
            if (!this.ledger.accept(event.id))
                continue;
            if (event.type === 'doorsOpened')
                this.shot(this.train.sounds.doorOpen, 'effects');
            if (event.type === 'doorsClosed') {
                this.shot(this.train.sounds.doorClose, 'effects');
                this.shot(this.train.sounds.departure, 'effects');
            }
            if (event.type === 'horn')
                this.shot(this.train.sounds.horn0, 'effects');
            if (event.type === 'brakeRelease') {
                this.shot(this.train.sounds.brake, 'effects');
                this.shot(state.brakeCylinderPressurePa < 1000 ? this.train.sounds.airZero : this.train.sounds.air, 'effects');
            }
            if (event.type === 'announcement' && event.assetId)
                this.shot(event.assetId, 'announcements');
        }
    }
    startCapture() {
        if (!this.captureDestination)
            throw new Error('Start audio before capture');
        this.chunks = [];
        this.captureStartContextSeconds = this.context!.currentTime;
        this.lastRecording = null;
        this.recorder = new MediaRecorder(this.captureDestination.stream, { mimeType: 'audio/webm;codecs=opus' });
        this.recorder.ondataavailable = event => {
            if (event.data.size)
                this.chunks.push(event.data);
        };
        this.recorder.start();
    }
    async stopCapture(): Promise<Blob> {
        const recorder = this.recorder;
        if (!recorder)
            throw new Error('Capture is not running');
        return new Promise(resolve => { recorder.onstop = () => { this.lastRecording = new Blob(this.chunks, { type: recorder.mimeType }); this.recorder = null; resolve(this.lastRecording); }; recorder.stop(); });
    }
    resources() { return { context: this.context?.state ?? 'not-started', outputHeadroomGain:.75, buffers: this.buffers.size, decodedBytes: [...this.buffers.values()].reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0), durationSeconds: [...this.buffers.values()].reduce((sum, b) => sum + b.duration, 0), loopVoices: this.loops.size, activeAndFadingLoops: this.allLoopVoices.size, oneShots: this.shots.size, muted: this.muted, enabled: this.enabled, playCounts: this.playCounts, playLog: this.playLog, captureStartContextSeconds: this.captureStartContextSeconds, loopSamples: Object.fromEntries([...this.loops.entries()].map(([key, voice]) => [key, voice.sample])), errors: this.errors }; }
}
