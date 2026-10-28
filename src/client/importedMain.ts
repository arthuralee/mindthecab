import {displayName,escapeHtml} from './displayNames';
import {FrameSeries, RuntimePerformance} from './runtimePerformance';
import { stoppingPanel, updateStoppingPanel } from './display';
import { createSourceCab } from './sourceCab';
import { hasSourceCab } from '../import/legacyPanel';
import './style.css';
import type { ImportedService } from '../content/imported';
import { createService, type ServiceCommand } from '../core/service';
import { serviceDrivingCommands } from '../core/serviceReplay';
import { createFixedStepRunner } from '../core/simulation';
import { sampleImportedTrack } from '../import/track';
import { createImportedWorld } from './importedWorld';
import { createCab } from './cab';
import { TrainAudio } from './audio';
import { serviceStatus } from './serviceStatus';
import { loadSessionContent } from './sessionContent';
import {contentUrl} from './contentTransport';
import { createGenericCab } from './genericCab';
import { createSavedCab } from './savedCab';
import { mountPlayerExperience, readPlayerSettings } from './playerExperience';
import { mountRouteScanner } from './routeScanner';
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `<main class="imported" data-loading="true"><div id="session-loading"><div class="loading-content">
    <p class="loading-title" role="status">Loading…</p><progress id="loading-progress" max="100" value="0" aria-label="Approximate loading progress"></progress>
</div></div></main>`;
const sessionRoot = app.querySelector<HTMLElement>('main')!;
const loadingBar = sessionRoot.querySelector<HTMLProgressElement>('#loading-progress')!;
// Approximate completed work, not elapsed time. Parallel completions add independently.
const loadingWeights = { service: 15, scenery: 40, sound: 25, cab: 15, ready: 5 };
const completedLoadingWork = new Set<keyof typeof loadingWeights>();
function finishLoadingWork(work: keyof typeof loadingWeights) {
    completedLoadingWork.add(work);
    loadingBar.value = [...completedLoadingWork].reduce((sum, key) => sum + loadingWeights[key], 0);
}
function byReferenceViews(service: ImportedService) {
    return '<option value="live">Live cab</option>' + service.serviceStops.map(stop => `<option value="${stop.positionMeters}">${displayName(stop.name)} · ${stop.positionMeters}m</option>`).join('');
}
async function boot() {
    const session = await loadSessionContent();
    finishLoadingWork('service');
    if(session.deliveryManifest)throw new Error('This historical delivery requires offline migration to standard route assets.');
    let { service, train, panel } = session;
    const { manifest, launch } = session;
    const selected = launch !== null;
    const scanning = new URLSearchParams(location.search).get('inspect') === 'route';
    let scanner: ReturnType<typeof mountRouteScanner> | null = null;
    let profileSample: {start:number;last:number;frames:number[];drawCalls:number;activeMeshMs:number;drawMs:number;hidden:boolean;initial:ReturnType<RuntimePerformance['report']>;resolve:(value:unknown)=>void} | null = null;
    const sceneryRemaster = manifest.presentation?.remasterCoverage;
    const hasSavedCab = !!session.cabDeliveryManifest;
    const genericCab = !hasSavedCab && (manifest.presentation?.cabKind === 'generic' || !hasSourceCab(panel, service.assets));
    const cameraEye = manifest.presentation?.cameraEye ?? train.cockpit;
    const cameraPitchRadians = manifest.presentation?.cameraPitchRadians ?? (panel.animatedCab ? .191986217719376 : 0);
    const serviceName = session.labels.service, routeName = session.labels.route, trainName = session.labels.train;
    let cabVisible = true;
    const first = service.serviceStops[0], lastStop = service.serviceStops.at(-1)!;
    const initialLimitMps=service.speedLimitEvents?.filter(event=>event.positionMeters<=service.scenario.startPositionMeters).at(-1)?.speedMps??service.route.speedLimitMps;
    sessionRoot.insertAdjacentHTML('beforeend', `<section class="viewport" aria-busy="true" aria-label="${escapeHtml(serviceName)} forward view"><canvas id="world"></canvas><canvas id="cab" aria-label="${escapeHtml(genericCab ? 'Generic instruments' : trainName)} cab with live speed, brake pressure and door indications"></canvas></section>

  <section class="objective" aria-label="Service objective"><div class="objective-title">${escapeHtml(routeName)} · ${escapeHtml(trainName)}</div><div class="route"><span>${displayName(first.name)}</span><div><b id="progress"></b></div><span>${displayName(lastStop.name)}</span></div><p id="status" role="status">Loading…</p><p class="schedule" id="schedule"></p><p class="signal" id="signal"></p></section>
  <nav class="utility" aria-label="Session controls"><button id="compatibility">Comparison</button><button id="cab-toggle">Cab on</button><button id="mute">Sound on</button><button id="pause">Resume <kbd>Space</kbd></button><button id="reset">Reset <kbd>R</kbd></button></nav>
  <div id="route-markers" aria-label="Original route marker cards">${service.markers.map(marker => `<img data-marker="${marker.id}" src="${contentUrl(service.assets[marker.assetId].url)}" alt="Source route marker" hidden>`).join('')}</div><section class="instruments" aria-label="Driving instruments"><div class="speed"><div><label>SPEED</label><strong id="speed">0.0</strong><small>km/h</small></div><div class="limit"><b id="limit">${Math.round(initialLimitMps*3.6)}</b><small>LIMIT</small></div></div><div class="readouts"><div><label>POWER</label><b id="power">P0</b></div><div><label>BRAKE</label><b id="brake">B${train.definition.maxBrakeNotch}</b></div><div><label>DOORS</label><b id="doors">OPEN</b></div></div></section>
  ${stoppingPanel}<section class="controls" aria-label="Controls"><div class="handle"><label>ACCELERATION<b id="power-handle">P0</b></label><div><button data-action="powerDown" aria-label="Decrease power"><span>−</span> <kbd>A</kbd></button><button data-action="powerUp" aria-label="Increase power"><span>+</span> <kbd>D</kbd></button></div></div><div class="handle"><label>BRAKING<b id="brake-handle">B${train.definition.maxBrakeNotch}</b></label><div><button data-action="brakeDown" aria-label="Release brake"><span>−</span> <kbd>J</kbd></button><button data-action="brakeUp" aria-label="Increase brake"><span>+</span> <kbd>K</kbd></button></div></div><button data-action="coast">Coast <kbd>C</kbd></button><button data-action="doors">Doors <kbd>O</kbd></button><button data-action="horn">Horn <kbd>H</kbd></button><button class="emergency" data-action="emergency">Emergency <kbd>E</kbd></button><button data-action="ack">Reset safety <kbd>Q</kbd></button><details><summary>Developer</summary><div class="dev"><label>Reference camera (pauses simulation)<select id="reference-view">${byReferenceViews(service)}</select></label><button id="open-route-scanner">Route scanner ↗</button><button id="assist">Run assisted service</button><button id="capture" disabled>Record audio output</button><p id="audio-message" role="status"></p><audio id="audio-recording" controls preload="none" hidden></audio><button id="report">Copy report</button><p>Authored package operations and source diagnostics.</p><label>Motor <input type="range" data-group="motor" min="0" max="1" step=".05" value=".55"></label><label>Running <input type="range" data-group="running" min="0" max="1" step=".05" value=".45"></label><label>Effects <input type="range" data-group="effects" min="0" max="1" step=".05" value=".65"></label><label>Announcements <input type="range" data-group="announcements" min="0" max="1" step=".05" value=".8"></label><pre id="metrics"></pre><p><a href="${contentUrl(manifest.serviceUrl)}" target="_blank">Normalized source and diagnostics</a> · <a href="?demo=synthetic">M1 synthetic demo</a></p></div></details></section>
  <aside id="compatibility-report" class="compatibility hidden"><button id="close-compatibility">Close</button><h2>Service details</h2><p></p><ul></ul></aside><div id="overlay"><div class="intro"><h1>${serviceName}</h1><p id="intro-text">Board at ${displayName(first.name)}, then continue to ${displayName(lastStop.name)} · ${service.serviceStops.length} stops. Keep doors open for dwell, then close and depart. Early departure is allowed.</p><button id="start" disabled>Loading…</button></div></div>`);
    if (selected) {
        document.querySelector('#overlay h1')!.textContent = serviceName;
        document.querySelector('#compatibility-report p')!.textContent = launch.description;
        if (service.routeSignals?.length) {
            document.querySelector('.dev > p')!.textContent = 'Normalized source signals use single-train clear sections, station departure holds and approach timers. Native plugin safety, rain and wipers are unsupported.';
            document.querySelector('#compatibility-report ul')!.textContent = 'Source cab instruments, declared handling, route speed limits and source approach timers are normalized. Native ATS plugin safety, rain and wipers are unsupported; pipe propagation is an aggregate approximation.';
            const genericHeads=service.routeSignals.filter(signal=>!signal.placementId).length;
            if(genericHeads)document.querySelector('#compatibility-report ul')!.textContent+=` ${genericHeads} native built-in signal heads use generic red/yellow/green visualization at a default right-side offset because source meshes are absent.`;
        }
        if (sceneryRemaster) {
            // Keep the same cab control and listener reachable during paused scenery inspection.
            document.querySelector('.dev')!.prepend(document.querySelector('#cab-toggle')!);
            document.querySelector('#compatibility-report h2')!.textContent = sceneryRemaster.label;
            document.querySelector('#compatibility-report p')!.textContent = sceneryRemaster.summary;
            document.querySelector('#compatibility-report ul')!.textContent = `Saved scenery candidate at ${sceneryRemaster.startMeters}–${sceneryRemaster.endMeters} m. Original source cab, train handling and sounds are retained. Scenery outside the mapped replacements is original. Candidate status: ${sceneryRemaster.candidateStatus}.`;
        }
        document.querySelector('#reference-view')!.innerHTML = byReferenceViews(service) + (sceneryRemaster?.referenceViews??[]).map(view=>`<option value="${view.distanceMeters}">${view.label} · ${view.distanceMeters}m</option>`).join('');
        document.querySelector('.dev a')!.setAttribute('href', contentUrl(manifest.serviceUrl));
    }
    const notice=document.createElement('aside');notice.id='delivery-notice';notice.className='delivery-notice hidden';notice.setAttribute('role','status');notice.innerHTML='<span class="delivery-spinner" aria-hidden="true"></span><span class="delivery-message">Loading scenery</span><button id="retry-delivery" hidden>Retry scenery</button>';document.querySelector('main')!.append(notice);
    const deliverySpinner=notice.querySelector<HTMLElement>('.delivery-spinner')!;
    const deliveryMessage=notice.querySelector<HTMLElement>('.delivery-message')!;
    const deliveryRetry=notice.querySelector<HTMLButtonElement>('#retry-delivery')!;
    const byId = (id: string) => document.getElementById(id)!;
    const errors: string[] = [];
    window.addEventListener('error', event => errors.push(event.message));
    let comparisonDistance: number | null = null;
    let signalEnforcement = readPlayerSettings().signalEnforcement;
    let pauseWhenUnfocused = readPlayerSettings().pauseWhenUnfocused;
    let assist = false;
    let started = false;
    let resumeEpoch = 0;
    let latestResumeIntent = 0;
    let muted = false;
    let recording = false;
    let player: ReturnType<typeof mountPlayerExperience> | null = null;
    let resultsShown = false;
    const configuration = () => ({ startPositionMeters: service.scenario.startPositionMeters, stops: service.serviceStops, announcements: service.announcements, speedLimits: service.speedLimitEvents, routeSignals: service.routeSignals, adhesionEvents: service.adhesionEvents });
    const makeSimulation = () => createService(service.route, train, {...configuration(), signalEnforcement});
    let sim = makeSimulation();
    sim.dispatch({ type: 'pause' });
    let previous = sim.state;
    const audio = new TrainAudio(train, service, manifest.presentation?.assetSourcePrefix);
    let events = sim.drainEvents();
    let last = performance.now();
    let metricsTime = 0;
    let firstFrame: number | null = null;
    const runtimePerformance = new RuntimePerformance();
    const frames = new FrameSeries();
    const allFrames = new FrameSeries();
    const streamingFrames = new FrameSeries();
    const traversalFrames = new FrameSeries();
    const traversalStreamingFrames = new FrameSeries();
    const startupStreamingFrames = new FrameSeries();
    let everStarted = false;
    let startupReadyMs: number | null = null;
    let recentlyStreamingUntil = 0;
    const movingFrames = new FrameSeries();
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
    const [world] = await Promise.all([
        createImportedWorld(canvas, service, distance => sampleImportedTrack(service.geometry, distance), cameraEye, cameraPitchRadians, manifest.presentation?.sourceBackground, manifest.presentation?.sceneryLighting, !genericCab && !hasSavedCab ? panel.cab : undefined, runtimePerformance).then(world => { finishLoadingWork('scenery'); return world; }),
        (scanning ? Promise.resolve() : audio.prepare()).then(() => finishLoadingWork('sound')),
    ]);
    if (!hasSavedCab && panel.animatedCab && !genericCab) world.camera.fov = Math.PI / 3;
    const savedCab = session.cabDeliveryManifest ? await createSavedCab(world.scene, world.camera, session.cabDeliveryManifest, train.definition.maxBrakeNotch,service.brightnessEvents,service.scenery?.lighting) : null;
    const sourceCab = !savedCab && !genericCab && panel.animatedCab ? await createSourceCab(world.scene, world.camera, service, panel.animatedCab, train.cockpit, train.car.lengthMeters, cameraPitchRadians) : null;
    const makeCab = () => genericCab ? Promise.resolve(createGenericCab(document.querySelector<HTMLCanvasElement>('#cab')!, trainName)) : createCab(document.querySelector<HTMLCanvasElement>('#cab')!, service, panel, manifest.presentation?.assetSourcePrefix, train.definition.maxBrakeNotch,train.definition.maxPowerNotch);
    let cab = savedCab || sourceCab ? null : await makeCab();
    finishLoadingWork('cab');
    await world.scene.whenReadyAsync();
    function updateCabBeforeSceneRender(distance:number) {
        savedCab?.render(sim.state,distance);
        sourceCab?.render(sim.state,distance);
    }
    function renderVisuals(distance: number, deltaSeconds?: number) {
        world.setSignalStates(sim.state.routeSignals ?? []);
        world.updatePresentation(scanner ? {doorsOpen:false,positionMeters:scanner.scan.positionMeters,speedMps:0} : sim.state);
        savedCab?.setEnabled(cabVisible);
        sourceCab?.setEnabled(cabVisible);
        byId('cab').classList.toggle('hidden', !!savedCab || !!sourceCab || !cabVisible);
        world.render(distance, ()=>updateCabBeforeSceneRender(distance), deltaSeconds);
        cab?.render(sim.state,distance);
    }
    const command = (value: ServiceCommand) => { sim.dispatch(value); events.push(...sim.drainEvents()); previous = sim.state; };
    function drive() {
        for (const input of serviceDrivingCommands(sim.state, train, configuration()))
            command(input);
    }
    let runner = createFixedStepRunner(sim, () => {
        previous = sim.state;
        if (assist)
            drive();
    });
    function pause(reason = 'manual') { if (!sim.state.paused) runtimePerformance.pause(reason, sim.state); resumeEpoch++; command({ type: 'pause' }); runner.reset(); audio.pause(); last = performance.now(); renderUi(); }
    let preparingAudio=false;
    let audioStartError='';
    async function resume() {
        if(scanning||preparingAudio)return false;
        preparingAudio=true;audioStartError='';
        comparisonDistance = null;
        document.querySelector('main')!.classList.remove('comparison');
        (byId('reference-view') as HTMLSelectElement).value = 'live';
        const intent = ++resumeEpoch;
        latestResumeIntent = intent;
        byId('start').textContent = 'Starting…';
        try {
            await audio.start();
            if(audio.errors.length)byId('audio-message').textContent=`${audio.errors.length} unavailable audio recordings are muted; available recordings remain active. Details are in the session report.`;
            (byId('capture') as HTMLButtonElement).disabled = false;
            if (intent !== resumeEpoch) {
                if (latestResumeIntent === intent) audio.pause();
                return false;
            }
            started = true;
            everStarted = true;
            command({ type: 'resume' });
            runner.reset();
            last = performance.now();
            renderUi();
            return true;
        }
        catch (error) {
            errors.push(String(error));
            audioStartError=`Audio could not initialize: ${error}`;
            byId('intro-text').textContent = audioStartError;
            byId('start').textContent = 'Retry start';
            return false;
        }finally{preparingAudio=false;renderUi();}
    }
    function reset() {
        const recordedPlayer = byId('audio-recording') as HTMLAudioElement;
        recordedPlayer.pause();
        if (recordedPlayer.src)
            URL.revokeObjectURL(recordedPlayer.src);
        recordedPlayer.removeAttribute('src');
        recordedPlayer.hidden = true;
        resumeEpoch++;
        resultsShown = false;
        comparisonDistance = null;
        document.querySelector('main')!.classList.remove('comparison');
        (byId('reference-view') as HTMLSelectElement).value = 'live';
        audio.reset();
        audio.pause();
        sim = makeSimulation();
        sim.dispatch({ type: 'pause' });
        previous = sim.state;
        events = [];
        assist = false;
        started = false;
        traversalFrames.reset();
        traversalStreamingFrames.reset();
        frames.reset();
        movingFrames.reset();
        runner = createFixedStepRunner(sim, () => {
            previous = sim.state;
            if (assist)
                drive();
        });
        last = performance.now();
        renderUi();
        renderVisuals(sim.state.positionMeters);
    }
    function jumpToStation(stationId: string) {
        // Validate first so an invalid selection cannot disturb the running service.
        if (!service.serviceStops.some(stop => stop.id === stationId)) throw new Error('Station unavailable.');
        resumeEpoch++;
        audio.pause();
        audio.reset();
        sim.jumpToStop(stationId);
        events = sim.drainEvents();
        previous = sim.state;
        runner.reset();
        comparisonDistance = null;
        document.querySelector('main')!.classList.remove('comparison');
        (byId('reference-view') as HTMLSelectElement).value = 'live';
        resultsShown = false;
        assist = false;
        frames.reset(); movingFrames.reset(); traversalFrames.reset(); traversalStreamingFrames.reset();
        last = performance.now();
        world.update(sim.state.positionMeters, 0);
        renderVisuals(sim.state.positionMeters);
        renderUi();
    }
    function action(name: string) {
        const s = sim.state;
        if (name === 'powerUp')
            command({ type: 'setPower', notch: s.powerNotch + 1 });
        if (name === 'powerDown')
            command({ type: 'setPower', notch: s.powerNotch - 1 });
        if (name === 'brakeUp')
            command({ type: 'setBrake', notch: s.brakeNotch + 1 });
        if (name === 'brakeDown')
            command({ type: 'setBrake', notch: s.brakeNotch - 1 });
        if (name === 'coast') {
            command({ type: 'setPower', notch: 0 });
            command({ type: 'setBrake', notch: 0 });
        }
        if (name === 'doors')
            command({ type: 'toggleDoors' });
        if (name === 'horn')
            command({ type: 'horn' });
        if (name === 'emergency')
            command({ type: 'emergency', active: true });
        if (name === 'ack') {
            command({ type: 'acknowledge' });
            command({ type: 'emergency', active: false });
        }
        renderUi();
    }
    function renderUi() {
        if(scanner){
            const distance=scanner.scan.positionMeters;
            for(const marker of service.markers)document.querySelector<HTMLImageElement>(`[data-marker="${marker.id}"]`)!.hidden=!(distance>=marker.startMeters&&distance<=marker.endMeters);
            byId('status').textContent=`Inspection camera · ${distance.toFixed(1)} m · service paused`;
            byId('progress').style.width=`${100*(distance-scanner.scan.startMeters)/(scanner.scan.endMeters-scanner.scan.startMeters)}%`;
            return;
        }
        const s = sim.state;
        player?.update({ inspecting: comparisonDistance !== null, paused: s.paused, phase: s.phase, timeSeconds: s.timeSeconds, servedStops: s.completedStopIds.length, totalStops: service.serviceStops.length, stationId:s.nextStop?.id });
        if (s.phase === 'completed' && !resultsShown && player) {
            resultsShown = true;
            player.showResults({ timeSeconds: s.timeSeconds, servedStops: s.completedStopIds.length, totalStops: service.serviceStops.length });
        }
        for (const marker of service.markers) {
            const image = document.querySelector<HTMLImageElement>(`[data-marker="${marker.id}"]`)!;
            const markerDistance = comparisonDistance ?? s.positionMeters;
            image.hidden = !(markerDistance >= marker.startMeters && markerDistance <= marker.endMeters);
        }
        updateStoppingPanel(s.positionMeters, s.nextStop?.positionMeters ?? lastStop.positionMeters, s.nextStop?.name ?? lastStop.name);
        byId('speed').textContent = (s.speedMps * 3.6).toFixed(1);
        byId('limit').textContent = Math.round(s.speedLimitMps * 3.6).toString();
        byId('power').textContent = `P${s.powerNotch}`;
        byId('brake').textContent = s.emergencyBrake ? 'EMG' : `B${s.brakeNotch}`;
        {
            byId('power-handle').textContent = `P${s.powerNotch}`;
            byId('brake-handle').textContent = s.emergencyBrake ? 'EMG' : `B${s.brakeNotch}`;
        }
        byId('doors').textContent = s.doorsOpen ? 'OPEN' : 'CLOSED';
        byId('progress').style.width = `${Math.min(100, Math.max(0, (s.positionMeters - first.positionMeters) / (lastStop.positionMeters - first.positionMeters) * 100))}%`;
        byId('status').textContent = serviceStatus(s, lastStop.positionMeters);
        byId('schedule').textContent = `Authored timetable · ${Math.floor(s.timeSeconds / 60)}:${Math.floor(s.timeSeconds % 60).toString().padStart(2, '0')} elapsed · ${s.scheduleErrorSeconds === null ? `depart in ${Math.ceil(Math.max(0, (s.nextStop?.departureSeconds ?? 0) - s.timeSeconds))}s` : `arrival ${s.scheduleErrorSeconds >= 0 ? '+' : ''}${s.scheduleErrorSeconds.toFixed(0)}s`}`;
        byId('signal').textContent = service.routeSignals?.length ? `Source signal ${s.signalAspect.toUpperCase()} · single train, ahead sections clear` : 'Source signalling unverified · no operational source beacons';
        byId('overlay').classList.toggle('hidden', started && !s.paused);
        byId('pause').innerHTML = `${s.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd>`;
        byId('start').textContent = started ? 'Resume' : 'Play';
        document.querySelector('h1')!.textContent = started ? 'Paused' : serviceName;
        byId('intro-text').textContent = started ? 'The train is held. Resume when ready; audio will resume from the current state.' : `Board at ${displayName(first.name)}, then continue to ${displayName(lastStop.name)}. Keep doors open for dwell, then close and depart. Early departure is allowed.`;
        (byId('start') as HTMLButtonElement).disabled=preparingAudio;
        if(preparingAudio){byId('start').textContent='Starting…';byId('intro-text').textContent='Starting. Simulation paused.';}
        else if(audioStartError){byId('overlay').classList.remove('hidden');byId('intro-text').textContent=audioStartError;byId('start').textContent='Retry audio';}

    }
    byId('reference-view').addEventListener('change', () => {
        const value = (byId('reference-view') as HTMLSelectElement).value;
        comparisonDistance = value === 'live' ? null : Number(value);
        if (comparisonDistance !== null)
            pause('reference-camera');
        document.querySelector('main')!.classList.toggle('comparison', comparisonDistance !== null);
    });
    byId('compatibility').addEventListener('click', () => { pause('service-details'); byId('compatibility-report').classList.remove('hidden'); });
    byId('close-compatibility').addEventListener('click', () => byId('compatibility-report').classList.add('hidden'));
    byId('retry-delivery')?.addEventListener('click', () => {world.retryDelivery();});
    byId('start').addEventListener('click', () => {  world.retryDelivery(); void resume(); });
    byId('pause').addEventListener('click', () => sim.state.paused ? void resume() : pause());
    byId('reset').addEventListener('click', reset);
    byId('mute').addEventListener('click', () => { muted = !muted; audio.setMuted(muted); byId('mute').textContent = muted ? 'Sound muted' : 'Sound on'; byId('mute').title = muted ? 'Brake release and other effects are muted. Click to enable sound.' : 'Audio enabled; effect volume is adjustable in Developer.'; });
    byId('cab-toggle').addEventListener('click', () => { cabVisible = !cabVisible; byId('cab-toggle').textContent = cabVisible ? 'Cab on' : 'Cab off'; renderVisuals(comparisonDistance ?? sim.state.positionMeters, comparisonDistance === null ? 0 : undefined); });
    document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => button.addEventListener('click', () => action(button.dataset.action!)));
    document.querySelectorAll<HTMLInputElement>('[data-group]').forEach(input => input.addEventListener('input', () => audio.setVolume(input.dataset.group as 'motor' | 'running' | 'effects' | 'announcements', Number(input.value))));
    const keys: Record<string, string> = { a: 'powerDown', d: 'powerUp', j: 'brakeDown', k: 'brakeUp', c: 'coast', o: 'doors', e: 'emergency', h: 'horn', q: 'ack' };
    window.addEventListener('keydown', event => {
        if (scanning || document.querySelector('dialog[open]')) return;
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement))
            return;
        const key = event.key.toLowerCase();
        if (key === ' ') {
            event.preventDefault();
            sim.state.paused ? void resume() : pause();
        }
        else if (key === 'r') {
            event.preventDefault();
            reset();
        }
        else if (keys[key]) {
            event.preventDefault();
            action(keys[key]);
        }
    });
    document.addEventListener('visibilitychange', () => {
        if(document.hidden&&profileSample)profileSample.hidden=true;
        if (document.hidden && pauseWhenUnfocused)
            pause('visibility-hidden');
    });
    window.addEventListener('blur', () => {
        if (pauseWhenUnfocused && (started || selected))
            pause('window-blur');
    });
    window.addEventListener('resize', world.resize);
    byId('open-route-scanner').addEventListener('click', () => {
        const url=new URL(location.href);url.searchParams.set('inspect','route');url.searchParams.set('at',String(comparisonDistance??sim.state.positionMeters));
        pause('open-route-scanner');window.open(url.href,'_blank','noopener');
    });
    byId('assist').addEventListener('click', () => { reset(); assist = true; void resume(); });
    byId('capture').addEventListener('click', async () => {
        try {
            if (!recording) {
                audio.startCapture();
                recording = true;
                byId('capture').textContent = 'Stop audio recording';
            }
            else {
                const blob = await audio.stopCapture();
                const player = byId('audio-recording') as HTMLAudioElement;
                if (player.src)
                    URL.revokeObjectURL(player.src);
                player.src = URL.createObjectURL(blob);
                player.hidden = false;
                recording = false;
                byId('capture').textContent = 'Record audio output';
            }
        }
        catch (error) {
            byId('audio-message').textContent = `Recording could not start: ${error}. Enter the cab first.`;
        }
    });
    const report = () => {
        const traversal = traversalFrames.summary(), streamingTraversal = traversalStreamingFrames.summary();
        const startup = startupStreamingFrames.summary(), all = allFrames.summary(), streaming = streamingFrames.summary();
        const recent = frames.summary(), moving = movingFrames.summary();
        return {
            serviceId: service.id, routeId: service.route.id, launchId: launch?.id ?? null,
            trainId: train.definition.id, trainName: train.definition.name,
            cabKind: savedCab ? 'saved-dimensional' : genericCab ? 'generic' : 'source',
            manifestId: manifest.id, deliveryManifestUrl: manifest.presentation?.deliveryManifestUrl ?? null,
            buildId: manifest.buildId, sourceBuildId: sceneryRemaster?.sourceBuildId ?? manifest.buildId,
            backend: `WebGL ${world.engine.webGLVersion}`, snapshot: sim.state, comparisonDistance,
            routeScanner:scanner?.report()??null,
            presentation: sceneryRemaster ?? null, appearance: sceneryRemaster ? 'scenery-remastered' : 'package',
            camera: {verticalFovDegrees: world.camera.fov * 180 / Math.PI, driverEye: cameraEye, sourceDriverPitchRadians: -cameraPitchRadians},
            startupReadyMs, traversalFrameCount: traversal.count, traversalP95Ms: traversal.p95Ms,
            traversalStreamingMaxFrameMs: streamingTraversal.maxMs, traversalStreamingFramesOver100Ms: streamingTraversal.over100Ms,
            startupStreamingMaxFrameMs: startup.maxMs, startupStreamingFramesOver100Ms: startup.over100Ms,
            allFrameCount: all.count, allFrameP95Ms: all.p95Ms, maxFrameMs: all.maxMs,
            streamingMaxFrameMs: streaming.maxMs, streamingFramesOver100Ms: streaming.over100Ms,
            heapBytes: (performance as Performance & {memory?: {usedJSHeapSize: number}}).memory?.usedJSHeapSize ?? null,
            frameCount: recent.count, p95Ms: recent.p95Ms, movingFrameCount: moving.count, movingP95Ms: moving.p95Ms,
            framePercentileWindow: 'latest 3600 samples per category; counts and maxima cover the whole recording',
            performance: runtimePerformance.report(), firstFrameSinceNavigationMs: firstFrame,
            world: world.resources(), cab: sourceCab?.resources() ?? savedCab?.resources() ?? cab?.resources() ?? {images: 0, estimatedDecodedBytes: 0},
            audio: audio.resources(), contentBytes: Object.values(service.assets).reduce((sum, asset) => sum + asset.bytes, 0),
            assetCount: Object.keys(service.assets).length, errors,
        };
    };
    byId('report').addEventListener('click', () => void navigator.clipboard.writeText(JSON.stringify(report(), null, 2)));
    Object.defineProperty(window, 'mindthecabDebug', { value: Object.freeze({ snapshot: () => sim.state, report, recording: () => audio.lastRecording }), writable: false });
    (byId('start') as HTMLButtonElement).disabled = false;
    if (scanning) {
        const startMeters=Math.min(...service.geometry.map(block=>block.startMeters)),endMeters=Math.max(...service.geometry.map(block=>block.startMeters+block.lengthMeters));
        scanner=mountRouteScanner({host:document.querySelector<HTMLElement>('main')!,title:serviceName,startMeters,endMeters,stops:service.serviceStops,setCab:visible=>{cabVisible=visible;},retry:()=>world.retryDelivery(),
            profile:()=>new Promise(resolve=>{world.measureRendering(true);const now=performance.now();profileSample={start:now,last:0,frames:[],drawCalls:0,activeMeshMs:0,drawMs:0,hidden:false,initial:runtimePerformance.report(),resolve};}),
            capture:async()=>{
                renderVisuals(scanner!.scan.positionMeters);
                const output=document.createElement('canvas');output.width=canvas.width;output.height=canvas.height;
                const context=output.getContext('2d');if(!context)throw Error('Image capture unavailable');context.drawImage(canvas,0,0);
                const cabCanvas=byId('cab') as HTMLCanvasElement;if(cabVisible&&!cabCanvas.classList.contains('hidden'))context.drawImage(cabCanvas,0,0,output.width,output.height);
                const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(value=>value?resolve(value):reject(Error('PNG encoding failed')),'image/png'));
                const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`${(launch?.id??service.id).replace(/[^a-z0-9_-]/gi,'-')}-${scanner!.scan.positionMeters.toFixed(1)}m.png`;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
            }});
        comparisonDistance=scanner.scan.positionMeters;document.querySelector('main')!.classList.add('comparison');world.resize();
    } else if (selected) player = mountPlayerExperience({
        serviceName, trainName, routeId: service.route.id,
        setPaused: value => value ? pause('player-menu') : resume(),
        getResumeError:()=>audioStartError||undefined,
        setVolume: value => audio.setMasterVolume(value),
        setQuality: value => { world.engine.setHardwareScalingLevel(value === 'low' ? 2 : 1); world.resize(); },
        setSignalEnforcement: value => { signalEnforcement = value; sim.setSignalEnforcement(value); },
        setPauseWhenUnfocused: value => { pauseWhenUnfocused = value; },
        replay: reset, returnToLibrary: () => { pause('return-to-library'); location.assign('/'); },
        stations: service.serviceStops.map(stop => ({id:stop.id, name:stop.name})), jumpToStation,
    });
    renderUi();
    finishLoadingWork('ready');
    byId('session-loading').remove();
    sessionRoot.querySelector('.viewport')!.removeAttribute('aria-busy');
    sessionRoot.removeAttribute('data-loading');
    world.engine.runRenderLoop(() => {
        const now = performance.now(), delta = (now - last) / 1000;
        if(profileSample){
            const p=profileSample;
            if(p.last){const stats=world.renderStats();p.frames.push(now-p.last);p.drawCalls+=stats.drawCalls;p.activeMeshMs+=stats.activeMeshEvaluationMs;p.drawMs+=stats.drawMs;}p.last=now;p.hidden ||= document.hidden;
            if(now-p.start>=10000&&p.frames.length){
                const sorted=[...p.frames].sort((a,b)=>a-b),elapsed=p.frames.reduce((a,b)=>a+b,0);
                const phases=Object.fromEntries(Object.entries(runtimePerformance.report().phases).map(([name,phase])=>{const previous=p.initial.phases[name];const calls=phase.calls-(previous?.calls??0);return [name,{calls,averageMs:calls?(phase.totalMs-(previous?.totalMs??0))/calls:0}];}));
                p.resolve({positionMeters:comparisonDistance,viewport:{width:canvas.width,height:canvas.height},backgrounded:p.hidden,frames:p.frames.length,fps:p.frames.length*1000/elapsed,p50Ms:sorted[Math.floor(sorted.length*.5)],p95Ms:sorted[Math.floor(sorted.length*.95)],maxMs:Math.max(...p.frames),averageDrawCalls:p.drawCalls/p.frames.length,averageActiveMeshEvaluationMs:p.activeMeshMs/p.frames.length,averageDrawMs:p.drawMs/p.frames.length,...world.renderStats(),delivery:world.deliveryStatus(),phases});profileSample=null;world.measureRendering(false);
            }
        }
        last = now;
        allFrames.add(delta * 1000);
        const delivery = world.deliveryStatus();
        runtimePerformance.frame(delta * 1000, {positionMeters: sim.state.positionMeters, timeSeconds: sim.state.timeSeconds, running: started && !sim.state.paused && comparisonDistance === null && delivery.ready, pendingAssets: delivery.pendingCount});
        if (delivery.pendingCount) recentlyStreamingUntil=now+250;
        if (now<recentlyStreamingUntil) { streamingFrames.add(delta * 1000); if(!everStarted) startupStreamingFrames.add(delta * 1000); }
        if(started&&!sim.state.paused&&comparisonDistance===null){traversalFrames.add(delta * 1000);if(now<recentlyStreamingUntil)traversalStreamingFrames.add(delta * 1000);}
        if (document.hidden)
            return;
        if (delta < .25) {
            frames.add(delta * 1000);
            if (started && !sim.state.paused && sim.state.speedMps > .1) {
                movingFrames.add(delta * 1000);
            }
        }
        if(scanner){
            scanner.frame(delta);comparisonDistance=scanner.scan.positionMeters;
            const ready=world.update(comparisonDistance,0);
            if(ready)runtimePerformance.measure('render',()=>renderVisuals(comparisonDistance!));
            scanner.update(ready,world.getDeliveryErrors());
            if(ready)startupReadyMs??=performance.now();
            runtimePerformance.measure('ui',renderUi);
            return;
        }
        const contentReady = world.update(comparisonDistance ?? sim.state.positionMeters, sim.state.speedMps);
        const timeBeforeAdvance = sim.state.timeSeconds;
        if (contentReady) { startupReadyMs ??= performance.now(); runtimePerformance.measure('simulation', () => runner.advance(delta)); if (delta > .25) previous = sim.state; }
        else runner.reset();
        events.push(...sim.drainEvents());
        const s = sim.state;
        runtimePerformance.measure('render', () => renderVisuals(comparisonDistance ?? (previous.positionMeters + (s.positionMeters - previous.positionMeters) * runner.interpolationAlpha), comparisonDistance === null ? s.timeSeconds - timeBeforeAdvance : undefined));
        runtimePerformance.measure('audio', () => {
            audio.setDeliveryHeld(!contentReady);
            audio.setEnvironment(s.positionMeters);
            audio.update({ ...s, rollingSoundIndex: service.runSoundEvents?.filter(event => event.positionMeters <= s.positionMeters).at(-1)?.runIndex ?? 0 }, events);
            events = [];
        });
        firstFrame ??= performance.now();
        runtimePerformance.measure('ui', renderUi);
        notice.classList.toggle('hidden', contentReady);
        if (!contentReady) {
            const failed=world.getDeliveryErrors().length>0;
            const message=failed?'Scenery could not load':'Loading scenery';
            if(deliveryMessage.textContent!==message)deliveryMessage.textContent=message;
            deliverySpinner.hidden=failed;
            deliveryRetry.hidden=!failed;
        }
        if (now - metricsTime > 1000 && byId('metrics').closest('details')?.open) {
            runtimePerformance.measure('diagnostics', () => { byId('metrics').textContent = JSON.stringify(report(), null, 2); });
            metricsTime = now;
        }
    });
}
void boot().catch(error => {
    app.innerHTML = '<main class="loading"><div class="intro"><h1>Service could not load</h1><p id="load-error" role="alert"></p><button id="retry-session">Retry</button><a href="/">Routes</a></div></main>';
    document.getElementById('load-error')!.textContent = String(error);
    document.getElementById('retry-session')!.addEventListener('click', () => location.reload());
    console.error(error);
});
