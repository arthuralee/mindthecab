import { selectMotorSounds, type ImportedTrain } from '../import/train';
import type { ImportedService } from '../content/imported';
import { AudioEventLedger } from './audioEvents';
import { audioEnvironmentAt } from './audioEnvironment';
import { crossfadeLoop } from './audioLoop';
import {sampleImportedTrack} from '../import/track';
import {spatialSoundPose} from './spatialAudio';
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
    remastered: boolean;
    startedAt: number;
}
export class TrainAudio {
    private context: AudioContext | null = null;
    private buffers = new Map<string, AudioBuffer>();
    private loopBuffers = new Map<string, AudioBuffer>();
    private outputHeadroom: GainNode | null = null;
    private names = new Map<string, string>();
    private loops = new Map<string, Voice>();
    private shots = new Set<AudioBufferSourceNode>();
    private allLoopVoices = new Set<Voice>();
    private spatialVoices = new Map<string,{source:AudioBufferSourceNode;panner:PannerNode;assetId:string;pose:ReturnType<typeof spatialSoundPose>}>();
    private initialization: Promise<void> | null = null;
    private ledger = new AudioEventLedger();
    private groups = {} as Record<'motor' | 'running' | 'effects' | 'announcements', GainNode>;
    private master: GainNode | null = null;
    private reflection: GainNode | null = null;
    private remastered = false;
    private environmentDistanceM = 0;
    private captureDestination: MediaStreamAudioDestinationNode | null = null;
    private recorder: MediaRecorder | null = null;
    private chunks: Blob[] = [];
    private muted = false;
    private masterVolume = 1;
    private deliveryHeld = false;
    private transport: Promise<void> = Promise.resolve();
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
    constructor(private train: ImportedTrain, private service: ImportedService, private assetSourcePrefix?: string) { }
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
            const outputHeadroom=ctx.createGain();this.outputHeadroom=outputHeadroom;outputHeadroom.gain.value=this.remastered ? .6 : .75;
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
            let nextAsset=0;
            const worker=async()=>{
                while(nextAsset<assets.length){
                    const asset=assets[nextAsset++];
                    try{
                        const response=await fetch(asset.url);
                        if(!response.ok)throw new Error(`HTTP ${response.status}`);
                        decodedBuffers.set(asset.id,await ctx.decodeAudioData(await response.arrayBuffer()));
                    }catch(error){this.errors.push(`Audio recording muted: ${asset.sourcePath}: ${String(error)}`);}
                }
            };
            await Promise.all(Array.from({length:Math.min(6,assets.length)},worker));
            for(const asset of assets){
                if(!decodedBuffers.has(asset.id))continue;
                const source=asset.sourcePath.replaceAll('\\','/').toLowerCase();
                if(!this.assetSourcePrefix||source.startsWith(this.assetSourcePrefix.replaceAll('\\','/').toLowerCase()))decodedNames.set(source.split('/').at(-1)!,asset.id);
            }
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
                this.loopBuffers.clear();
                this.names.clear();
                this.master = null;
                this.reflection = null;
                this.captureDestination = null;
                this.initialization = null;
                if (ctx && ctx.state !== 'closed')
                    await ctx.close();
                throw new Error(`Audio output could not initialize; retry to enable sound. ${error}`);
            });
        await this.initialization;
        try{await this.context!.resume();}catch(error){this.enabled=false;throw error;}
        this.enabled = true;
        this.applyMaster();
        this.applyEnvironment();
        this.syncTransport();
    }
    /** Presentation only: never reads scenery residency or mutates simulation. */
    setRemastered(enabled: boolean) { this.remastered = enabled; this.applyEnvironment(); }
    setEnvironment(distanceM: number) {
        if (Number.isFinite(distanceM)) this.environmentDistanceM = distanceM;
        this.applyEnvironment();
    }
    private applyEnvironment() {
        const ctx = this.context;
        if (!ctx || !this.master) return;
        // A quiet, filtered early reflection preserves the actual source recordings.
        // No feedback: finite tail, bounded gain, no invented environmental recording.
        if (this.remastered && !this.reflection) {
            const delay = ctx.createDelay(.2);
            delay.delayTime.value = .073;
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass'; filter.frequency.value = 2400;
            this.reflection = ctx.createGain(); this.reflection.gain.value = 0;
            this.groups.motor.connect(delay); this.groups.running.connect(delay);
            delay.connect(filter); filter.connect(this.reflection); this.reflection.connect(this.master);
        }
        this.outputHeadroom!.gain.setTargetAtTime(this.remastered ? .6 : .75, ctx.currentTime, .05);
        const mix = audioEnvironmentAt(this.environmentDistanceM, this.remastered);
        this.reflection?.gain.setTargetAtTime(mix.reflectionGain, ctx.currentTime, .3);
        this.groups.motor.gain.setTargetAtTime(this.volumes.motor * mix.motorGain, ctx.currentTime, .3);
        this.groups.running.gain.setTargetAtTime(this.volumes.running * mix.runningGain, ctx.currentTime, .3);
    }
    /** Freeze presentation during delivery waits without tying voices to chunk lifetime. */
    setDeliveryHeld(held: boolean) {
        if (held === this.deliveryHeld) return;
        this.deliveryHeld = held;
        // Suspend the audio clock itself: an in-flight announcement resumes at the
        // same sample instead of completing inaudibly while simulation is frozen.
        this.syncTransport();
    }
    private syncTransport() {
        const ctx = this.context;
        if (!ctx) return;
        this.transport = this.transport.then(async () => {
            if (ctx !== this.context || ctx.state === 'closed') return;
            if (this.deliveryHeld) await ctx.suspend();
            else if (this.enabled) await ctx.resume();
        }).catch(error => { this.errors.push(`Audio transport: ${error}`); });
    }
    setMasterVolume(value: number) { this.masterVolume = Math.max(0, Math.min(1, value)); this.applyMaster(); }
    setMuted(muted: boolean) { this.muted = muted; this.applyMaster(); }
    setVolume(group: keyof typeof this.volumes, value: number) {
        this.volumes[group] = Math.max(0, Math.min(1, value));
        if (this.groups[group])
            this.groups[group].gain.value = this.volumes[group];
        this.applyEnvironment();
    }
    private applyMaster() {
        if (this.master)
            this.master.gain.setTargetAtTime((this.enabled && !this.muted) ? .75 * this.masterVolume : 0, this.context!.currentTime, .05);
    }
    private stopAll() {
        for(const voice of this.spatialVoices.values()){voice.source.stop();voice.source.disconnect();voice.panner.disconnect();}
        this.spatialVoices.clear();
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
    resume() { this.enabled = true; this.syncTransport(); this.applyMaster(); }
    reset() { this.deliveryHeld = false; this.syncTransport(); this.stopAll(); this.ledger.reset(); this.playCounts = {}; this.playLog = []; }
    private asset(name: string): string { return this.names.get(name.toLowerCase()) ?? name; }
    private loop(key: string, name: string | undefined, rate: number, gain: number, group: keyof typeof this.volumes) {
        const ctx = this.context;
        if (!ctx || !this.enabled)
            return;
        if (!name) { this.removeLoop(key); return; }
        const id = this.asset(name);
        let buffer = this.buffers.get(id);
        if (buffer && this.remastered) {
            let prepared = this.loopBuffers.get(id);
            if (!prepared) {
                const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => crossfadeLoop(buffer!.getChannelData(channel), buffer!.sampleRate));
                prepared = ctx.createBuffer(buffer.numberOfChannels, channels[0].length, buffer.sampleRate);
                channels.forEach((data, channel) => prepared!.copyToChannel(data, channel));
                this.loopBuffers.set(id, prepared);
            }
            buffer = prepared;
        }
        if (!buffer || gain < .001) {
            this.removeLoop(key);
            return;
        }
        let voice = this.loops.get(key);
        if (voice?.sample !== id || voice.remastered !== this.remastered) {
            const elapsed = voice ? Math.max(0, ctx.currentTime - voice.startedAt) : 0;
            this.removeLoop(key);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            const node = ctx.createGain();
            node.gain.value = 0;
            source.connect(node);
            node.connect(this.groups[group]);
            source.start(0, elapsed % buffer.duration);
            voice = { source, gain: node, sample: id, remastered: this.remastered, startedAt: ctx.currentTime - elapsed };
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
    private shot(name: string | undefined, group: keyof typeof this.volumes) {
        const ctx = this.context;
        if (!ctx || !this.enabled || !name)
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
        this.updateSpatialSounds(state);
        const voices = selectMotorSounds(this.train, state.speedMps, state.motorAccelerationMps2);
        const keys = new Set<string>();
        for (const voice of voices) {
            const key = `motor-${voice.table}`;
            keys.add(key);
            this.loop(key, this.train.sounds[`motor${voice.sampleIndex}`] ?? `Motor${voice.sampleIndex}.wav`, voice.pitch, voice.gain, 'motor');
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
                const sound = this.train.sounds[event.sound ?? 'brake'];
                if (sound) this.shot(sound, 'effects');
            }
            if ((event.type === 'announcement' || event.type === 'departureCue' || event.type === 'arrivalCue') && event.assetId)
                this.shot(event.assetId, 'announcements');
        }
    }
    private updateSpatialSounds(state:AudioState){
        const ctx=this.context!;
        for(const sound of this.service.ambientSounds??[]){
            const buffer=this.buffers.get(sound.assetId);if(!buffer)continue;
            const pose=spatialSoundPose(sampleImportedTrack(this.service.geometry,sound.positionMeters),sampleImportedTrack(this.service.geometry,this.environmentDistanceM),sound,{x:this.train.cockpit.xMeters,y:this.train.cockpit.yMeters,z:this.train.cockpit.zMeters},state.speedMps);
            let voice=this.spatialVoices.get(sound.id);
            if(!voice){
                const source=ctx.createBufferSource(),panner=ctx.createPanner();source.buffer=buffer;source.loop=true;
                panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=sound.radiusMeters;panner.rolloffFactor=1;panner.maxDistance=100000;
                source.connect(panner);panner.connect(this.groups.effects);source.start();
                voice={source,panner,assetId:sound.assetId,pose};this.spatialVoices.set(sound.id,voice);
            }
            voice.pose=pose;voice.panner.positionX.setTargetAtTime(pose.x,ctx.currentTime,.035);voice.panner.positionY.setTargetAtTime(pose.y,ctx.currentTime,.035);voice.panner.positionZ.setTargetAtTime(pose.z,ctx.currentTime,.035);
            voice.source.playbackRate.setTargetAtTime(pose.playbackRate,ctx.currentTime,.035);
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
    resources() { return { context: this.context?.state ?? 'not-started', contextTimeSeconds: this.context?.currentTime ?? 0, outputHeadroomGain:this.remastered ? .6 : .75, processedLoopBuffers: this.loopBuffers.size, processedLoopBytes: [...this.loopBuffers.values()].reduce((sum,b)=>sum+b.length*b.numberOfChannels*4,0), buffers: this.buffers.size, decodedBytes: [...this.buffers.values(), ...this.loopBuffers.values()].reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0), durationSeconds: [...this.buffers.values()].reduce((sum, b) => sum + b.duration, 0), spatialVoices:[...this.spatialVoices].map(([id,v])=>({id,assetId:v.assetId,...v.pose})), loopVoices: this.loops.size, activeAndFadingLoops: this.allLoopVoices.size, oneShots: this.shots.size, environment: audioEnvironmentAt(this.environmentDistanceM, this.remastered), remastered: this.remastered, deliveryHeld: this.deliveryHeld, muted: this.muted, enabled: this.enabled, playCounts: this.playCounts, playLog: this.playLog, captureStartContextSeconds: this.captureStartContextSeconds, loopSamples: Object.fromEntries([...this.loops.entries()].map(([key, voice]) => [key, voice.sample])), errors: this.errors }; }
}
