import {islandAudioEnvironment} from '../tools/remaster/islandPresentation';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { TrainAudio } from '../src/client/audio';
import type { ImportedTrain } from '../src/import/train';
import type { ImportedService } from '../src/content/imported';
class Param {
    value = 0;
    setTargetAtTime(value: number) { this.value = value; }
}
class Node {
    gain = new Param();
    threshold = new Param();
    knee = new Param();
    ratio = new Param();
    connect() { }
    disconnect() { this.disconnected = true; }
    disconnected = false;
}
class Source extends Node {
    buffer: unknown;
    loop = false;
    playbackRate = new Param();
    onended: (() => void) | null = null;
    stops: number[] = [];
    start() { }
    stop(time = 0) { this.stops.push(time); }
}
class BufferMock {
    data: Float32Array;
    constructor(public numberOfChannels=1, public length=100, public sampleRate=48000) { this.data=Float32Array.from({length},(_,i)=>i/length-.5); }
    get duration() { return this.length/this.sampleRate; }
    getChannelData() { return this.data; }
    copyToChannel(data: Float32Array) { this.data.set(data); }
}
class Context {
    currentTime = 0;
    state = 'suspended';
    destination = new Node();
    sources: Source[] = [];
    createPanner(){return {...new Node(),positionX:new Param(),positionY:new Param(),positionZ:new Param(),connect(){},disconnect(){},panningModel:'',distanceModel:'',refDistance:0,rolloffFactor:0,maxDistance:0};}
    createGain() { return new Node(); }
    createDelay() { return { ...new Node(), delayTime: new Param(), connect() {} }; }
    createBiquadFilter() { return { ...new Node(), frequency: new Param(), type: '', connect() {} }; }
    createDynamicsCompressor() { return new Node(); }
    createMediaStreamDestination() { return { stream: {}, connect() { } }; }
    createBufferSource() { const source = new Source(); this.sources.push(source); return source; }
    createBuffer(channels:number,length:number,rate:number) { return new BufferMock(channels,length,rate); }
    async decodeAudioData() { return new BufferMock(); }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
}
const entries = Array.from({ length: 400 }, (_, i) => ({ sampleIndex: i < 150 ? 0 : 1, pitch: 1, gain: 1 }));
const train = { accelerationCurves: [{ initialAccelerationMps2: 1, stageOneAccelerationMps2: 1 }], serviceDecelerationMps2: 1, motorTables: { p1: entries, p2: entries, b1: entries, b2: entries }, sounds: { loop: 'Loop.wav', run4: 'Run4.wav', brake: 'Brake.wav', air: 'Air.wav', airZero: 'AirZero.wav', doorOpen: 'DoorOpn.wav', doorClose: 'DoorCls.wav', departure: 'Leave.wav' } } as unknown as ImportedTrain;
const service = { assets: Object.fromEntries(['Motor0.wav', 'Motor1.wav', 'Loop.wav', 'Run4.wav', 'Brake.wav', 'Air.wav', 'AirZero.wav', 'DoorOpn.wav', 'DoorCls.wav', 'Leave.wav'].map(name => [name, { id: name, kind: 'audio', url: name, sourcePath: `A246/${name}` }])) } as unknown as ImportedService;
const state = { speedMps: 5, motorAccelerationMps2: 1, actualBrakeNotch: 0, paused: false, phase: 'driving', brakeCylinderPressurePa: 0, rollingSoundIndex: 4 };
afterEach(() => { vi.unstubAllGlobals(); });
describe('WebAudio lifecycle', () => {
    it('prepares shared audio downloads silently and reuses decoded buffers when Play unlocks output', async () => {
        let context!: Context;
        const resume = vi.fn(async () => { context.state = 'running'; });
        vi.stubGlobal('AudioContext', class extends Context {
            constructor() { super(); context = this; }
            override resume = resume;
        });
        let release!: () => void;
        const downloads = new Promise<void>(resolve => { release = resolve; });
        vi.stubGlobal('fetch', vi.fn(async () => {
            await downloads;
            return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
        }));
        const audio = new TrainAudio(train, service);
        const first = audio.prepare(), second = audio.prepare();
        expect(fetch).toHaveBeenCalledTimes(6);
        expect(resume).not.toHaveBeenCalled();
        release();
        await Promise.all([first, second]);
        expect(fetch).toHaveBeenCalledTimes(10);
        expect(audio.resources()).toMatchObject({ buffers: 10, enabled: false, context: 'suspended' });
        audio.update(state, [{ id: 'before-play', type: 'doorsClosed' }]);
        expect(context.sources).toHaveLength(0);
        const decodedBytes = audio.resources().decodedBytes;
        await audio.start();
        expect(resume).toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledTimes(10);
        expect(audio.resources()).toMatchObject({ enabled: true, context: 'running', decodedBytes });
    });
    it('cleans up a failed preparation and allows a fresh initialization on retry', async () => {
        let fail = true;
        const contexts: Context[] = [];
        vi.stubGlobal('AudioContext', class extends Context {
            constructor() { super(); contexts.push(this); }
            override createGain() { if (fail) throw new Error('Audio device unavailable'); return super.createGain(); }
        });
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio(train, service);
        await expect(audio.prepare()).rejects.toThrow('Audio device unavailable');
        expect(contexts[0].state).toBe('closed');
        expect(audio.resources()).toMatchObject({ context: 'not-started', buffers: 0, enabled: false });
        fail = false;
        await audio.prepare();
        expect(contexts).toHaveLength(2);
        expect(audio.resources()).toMatchObject({ context: 'suspended', buffers: 10, enabled: false });
        await audio.start();
        expect(audio.resources().context).toBe('running');
    });
    it('keeps a route ambient loop world-fixed, preserves it on pause, and cleans up on reset',async()=>{
        vi.stubGlobal('AudioContext',Context);vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})));
        const selected={...service,geometry:[{startMeters:0,lengthMeters:1000,position:{x:0,y:0,z:0},headingRadians:0,entryHeadingRadians:0,radiusMeters:0,gradient:0,heightMeters:0}],ambientSounds:[{id:'crowd',assetId:'Loop.wav',positionMeters:500,xMeters:4,yMeters:0,radiusMeters:15,sourceLine:4}]} as unknown as ImportedService;
        const audio=new TrainAudio({...train,cockpit:{xMeters:0,yMeters:2,zMeters:0}},selected);await audio.start();
        audio.setEnvironment(400);audio.update({...state,speedMps:20},[]);let voices=audio.resources().spatialVoices;
        expect(voices).toHaveLength(1);expect(voices[0]).toMatchObject({id:'crowd',assetId:'Loop.wav',x:4,y:-2,z:-100});expect(voices[0].playbackRate).toBeGreaterThan(1);
        audio.update(state,[]);expect(audio.resources().spatialVoices).toHaveLength(1);
        audio.setEnvironment(600);audio.update({...state,speedMps:20},[]);voices=audio.resources().spatialVoices;expect(voices[0].z).toBe(100);expect(voices[0].playbackRate).toBeLessThan(1);
        const beforePause=audio.resources().spatialVoices;
        audio.pause();expect(audio.resources().spatialVoices).toEqual(beforePause);audio.resume();audio.update(state,[]);expect(audio.resources().spatialVoices).toHaveLength(1);audio.reset();expect(audio.resources().spatialVoices).toEqual([]);
    });
    it('uses canonical motor asset IDs from normalized source sound.cfg roles', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const selectedTrain = { ...train, sounds: {...train.sounds, motor0: 'r46-motor-zero'} };
        const selectedService = { assets: {...service.assets, 'r46-motor-zero': {id:'r46-motor-zero',kind:'audio',url:'motor-zero',sourcePath:'Trains/R46/sounds/traction-zero.wav'}} } as unknown as ImportedService;
        const audio = new TrainAudio(selectedTrain, selectedService, 'Trains/R46/');
        await audio.start();audio.update(state, []);
        expect(Object.values(audio.resources().loopSamples)).toContain('r46-motor-zero');
        expect(Object.values(audio.resources().loopSamples)).not.toContain('Motor0.wav');
        expect(audio.resources().errors).toEqual([]);
    });
    it('plays a normalized station departure cue once independently of train door/pilot sounds', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const selectedService = { assets: {...service.assets, stationCue: {id:'stationCue',kind:'audio',url:'cue',sourcePath:'Routes/F/departure.wav'}} } as unknown as ImportedService;
        const audio = new TrainAudio(train, selectedService, 'A246/');
        await audio.start();
        const cue={id:'1:departure-cue',type:'departureCue',assetId:'stationCue'};
        audio.update({...state,phase:'boarding'},[cue]);audio.update({...state,phase:'boarding'},[cue]);
        expect(audio.resources().playCounts.stationCue).toBe(1);
        expect(audio.resources().playCounts['Leave.wav']).toBeUndefined();
        audio.update(state,[{id:'1:doors',type:'doorsClosed'}]);
        expect(audio.resources().playCounts['DoorCls.wav']).toBe(1);
        expect(audio.resources().playCounts['Leave.wav']).toBe(1);
        expect(audio.resources().errors).toEqual([]);
    });

    it('plays a source arrival cue once through the announcement audio group', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const selectedService = { assets: {...service.assets, stationCue: {id:'stationCue',kind:'audio',url:'cue',sourcePath:'Routes/F/arrival.wav'}} } as unknown as ImportedService;
        const audio = new TrainAudio(train, selectedService, 'A246/');await audio.start();
        const cue={id:'1:arrival',type:'arrivalCue',assetId:'stationCue'};
        audio.update(state,[cue]);audio.update(state,[cue]);expect(audio.resources().playCounts.stationCue).toBe(1);
    });
    it('allows source trains without optional departure or equipment sounds', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const selected = { ...train, sounds: { doorClose: 'DoorCls.wav' } };
        const audio = new TrainAudio(selected, service, 'A246/');
        await audio.start();
        expect(() => audio.update(state, [{ id: 'closed', type: 'doorsClosed' }])).not.toThrow();
        expect(audio.resources().playCounts['DoorCls.wav']).toBe(1);
        expect(audio.resources().errors).toEqual([]);
    });
    it('resolves conventional sounds from the selected train even when route names collide and decode later', async () => {
        vi.stubGlobal('AudioContext', Context);
        const routeAsset = { id: 'route-motor', kind: 'audio', url: 'route-motor', sourcePath: 'Routes/Other/Motor0.wav' };
        const selectedService = { assets: { ...service.assets, route: routeAsset } } as unknown as ImportedService;
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            if (url === 'route-motor') await new Promise(resolve => setTimeout(resolve, 10));
            return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
        }));
        const audio = new TrainAudio(train, selectedService, 'A246/');
        await audio.start(); audio.update(state, []);
        expect(Object.values(audio.resources().loopSamples)).toContain('Motor0.wav');
        expect(Object.values(audio.resources().loopSamples)).not.toContain('route-motor');
        expect(audio.resources().buffers).toBe(11);
    });

    it('reads saved route acoustics without refetch, event duplication or buffer disposal', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio({...train,playback:{outputGain:.6}}, {...service,audioEnvironment:islandAudioEnvironment});
        await audio.start(); audio.update(state, [{ id: 'one', type: 'doorsOpened' }]);
        const before = audio.resources();
        audio.setEnvironment(650);
        audio.update(state, [{ id: 'one', type: 'doorsOpened' }]);
        expect(audio.resources().environment.reflectionGain).toBeCloseTo(.13);
        expect(audio.resources().loopSamples).toEqual(before.loopSamples);
        expect(audio.resources().activeAndFadingLoops).toBeLessThanOrEqual(before.activeAndFadingLoops * 2);
        expect(audio.resources().playCounts).toEqual(before.playCounts);
        audio.setDeliveryHeld(true);
        expect(audio.resources().activeAndFadingLoops).toBeLessThanOrEqual(before.activeAndFadingLoops * 2);
        expect(audio.resources().deliveryHeld).toBe(true);
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources().context).toBe('suspended');
        expect(audio.resources().oneShots).toBe(1);
        audio.setDeliveryHeld(false);
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources().context).toBe('running');
        audio.setEnvironment(2000);
        expect(audio.resources().environment.reflectionGain).toBe(0);
        expect(audio.resources().outputHeadroomGain).toBe(.6);
        audio.setEnvironment(650); audio.update(state, []);
        audio.pause(); expect(audio.resources().decodedBytes).toBe(before.decodedBytes);
        audio.resume(); audio.update(state, []); audio.reset();
        expect(audio.resources().buffers).toBe(before.buffers);
        expect(fetch).toHaveBeenCalledTimes(10);
    });
    it('freezes active announcements, effects and loops on pause, resumes once, and disposes them on reset', async () => {
        let context!: Context;
        vi.stubGlobal('AudioContext', class extends Context {
            constructor() { super(); context = this; }
        });
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio(train, service);
        await Promise.all([audio.start(), audio.start()]);
        const events = [{ id: '1:door', type: 'doorsOpened' }, { id: '1:call', type: 'announcement', assetId: 'Leave.wav' }];
        audio.update(state, events);
        audio.update({ ...state, speedMps: 10 }, events);
        const before = audio.resources(), sources = [...context.sources];
        expect(before.activeAndFadingLoops).toBeGreaterThan(before.loopVoices);
        expect(before.oneShots).toBe(2);
        audio.update({ ...state, paused: true }, []);
        audio.pause(); // Repeated paused frames must preserve the same sources too.
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources()).toMatchObject({ context: 'suspended', enabled: false, oneShots: 2, activeAndFadingLoops: before.activeAndFadingLoops });
        expect(sources.some(source => source.disconnected || source.stops.includes(0))).toBe(false);
        await audio.start(); // Normal player resumes through start(), reusing its decoded buffers.
        audio.update({ ...state, speedMps: 10 }, events);
        expect(audio.resources()).toMatchObject({ context: 'running', oneShots: 2, playCounts: before.playCounts });
        expect(context.sources).toEqual(sources);
        expect(fetch).toHaveBeenCalledTimes(10);
        audio.pause(); audio.reset();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources()).toMatchObject({ context: 'suspended', loopVoices: 0, activeAndFadingLoops: 0, oneShots: 0, playCounts: {} });
        expect(sources.every(source => source.stops.includes(0) && source.disconnected)).toBe(true);
    });
    it('stays suspended until both game pause and delivery hold are released in either order', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio(train, service); await audio.start();
        for (const releasePauseFirst of [false, true]) {
            audio.pause(); audio.setDeliveryHeld(true);
            await new Promise(resolve => setTimeout(resolve, 0));
            if (releasePauseFirst) audio.resume(); else audio.setDeliveryHeld(false);
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(audio.resources().context).toBe('suspended');
            if (releasePauseFirst) audio.setDeliveryHeld(false); else audio.resume();
            await new Promise(resolve => setTimeout(resolve, 0));
            expect(audio.resources().context).toBe('running');
        }
        audio.pause(); audio.resume(); audio.pause();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources().context).toBe('suspended');
    });
    it('serializes rapidly toggled delivery holds and clears suspension on reset', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio(train, service); await audio.start(); audio.update(state, []);
        audio.setDeliveryHeld(true); audio.setDeliveryHeld(false); audio.setDeliveryHeld(true);
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources().context).toBe('suspended');
        audio.pause(); audio.reset(); audio.resume();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(audio.resources().context).toBe('running');
        expect(audio.resources().deliveryHeld).toBe(false);
        expect(audio.resources().loopVoices).toBe(0);
    });
    it('keeps handle release and pneumatic exhaust as distinct imported one-shots', async () => {
        vi.stubGlobal('AudioContext', Context);
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
        const audio = new TrainAudio(train, service);
        await audio.start();
        audio.update(state, [{ id: '1:1', type: 'brakeRelease', sound: 'brake' }]);
        expect(audio.resources().playCounts['Brake.wav']).toBe(1);
        expect(audio.resources().playCounts['AirZero.wav']).toBeUndefined();
        audio.update(state, [{ id: '1:2', type: 'brakeRelease', sound: 'air' }, { id: '1:3', type: 'brakeRelease', sound: 'airZero' }]);
        expect(audio.resources().playCounts['Brake.wav']).toBe(1);
        expect(audio.resources().playCounts['Air.wav']).toBe(1);
        expect(audio.resources().playCounts['AirZero.wav']).toBe(1);
        audio.update(state, [{ id: '1:4', type: 'brakeRelease', sound: 'airHigh' }]);
        expect(audio.resources().errors).toEqual([]);
    });
    it('mutes a corrupt recording while retaining valid audio and pause/resume behavior',async()=>{
        let fail=true;vi.stubGlobal('AudioContext',class extends Context{override async decodeAudioData(){if(fail){fail=false;throw new Error('bad sample');}return super.decodeAudioData();}});
        vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})));
        const audio=new TrainAudio(train,service);await audio.start();expect(audio.resources().buffers).toBe(9);expect(audio.resources().errors).toEqual([expect.stringContaining('Audio recording muted: A246/Motor0.wav')]);
        audio.update(state,[{id:'1:valid',type:'doorsClosed'}]);expect(audio.resources().playCounts['DoorCls.wav']).toBe(1);
        audio.pause();expect(audio.resources().enabled).toBe(false);await audio.start();expect(audio.resources().buffers).toBe(9);expect(fetch).toHaveBeenCalledTimes(10);
    });
    it('bounds audio requests and isolates a missing recording without cancelling peers',async()=>{
        vi.stubGlobal('AudioContext',Context);let active=0,max=0;
        vi.stubGlobal('fetch',vi.fn(async(url:string)=>{active++;max=Math.max(max,active);await new Promise(resolve=>setTimeout(resolve,1));active--;return {ok:url!=='Motor1.wav',status:404,arrayBuffer:async()=>new ArrayBuffer(1)};}));
        const audio=new TrainAudio(train,service);await audio.start();expect(max).toBe(6);expect(audio.resources().buffers).toBe(9);expect(audio.resources().errors[0]).toContain('HTTP 404');
    });
    it('exposes genuine AudioContext resume failures and allows retry with decoded buffers intact',async()=>{
        let fail=true;vi.stubGlobal('AudioContext',class extends Context{override async resume(){if(fail){fail=false;throw new Error('output permission denied');}return super.resume();}});
        vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})));const audio=new TrainAudio(train,service);
        await expect(audio.start()).rejects.toThrow('output permission denied');expect(audio.resources().buffers).toBe(10);await audio.start();expect(audio.resources().context).toBe('running');expect(fetch).toHaveBeenCalledTimes(10);
    });
});
