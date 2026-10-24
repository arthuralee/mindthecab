import './style.css';
import type { ImportedService, ContentManifest } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';
import { createService, type ServiceCommand } from '../core/service';
import { serviceDrivingCommands } from '../core/serviceReplay';
import { createFixedStepRunner } from '../core/simulation';
import { sampleImportedTrack } from '../import/track';
import { createImportedWorld } from './importedWorld';
import { createCab } from './cab';
import { createArtWorld } from './artWorld';
import { createArtCab } from './artCab';
import { TrainAudio } from './audio';
import { serviceStatus } from './serviceStatus';
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = '<main class="loading"><div class="intro"><p class="eyebrow">IMPORTED ISLAND LINE · A246</p><h1>Preparing the railway</h1><p id="loading-status">Loading original route, cab and sounds…</p><small>Local compatibility prototype · comparison in progress</small></div></main>';
async function json<T>(url: string, sha256?: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`${url}: HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    if (sha256) {
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        const actual = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (actual !== sha256)
            throw new Error(`Content version changed while loading ${url}; reload to begin a consistent session.`);
    }
    return JSON.parse(new TextDecoder().decode(bytes));
}
async function boot() {
    const manifest = await json<ContentManifest>('/content/island-line/manifest.json');
    const pinnedJson = <T>(url: string) => json<T>(url, manifest.files.find(file => file.url === url)?.sha256);
    const service = await pinnedJson<ImportedService>(manifest.serviceUrl);
    const train = await pinnedJson<ImportedTrain>(service.trainUrl);
    const panel = await pinnedJson<ImportedPanel>(service.panelUrl ?? '/content/island-line/panel.json');
    const studyAvailable = new URLSearchParams(location.search).get('look') === 'study';
    let artStudy = studyAvailable;
    let cabVisible = true;
    const first = service.serviceStops[0], lastStop = service.serviceStops.at(-1)!;
    app.innerHTML = `<main class="imported${studyAvailable ? ' art-prototype art-study' : ''}"><section class="viewport" aria-label="Imported Island Line forward view"><canvas id="world"></canvas><canvas id="cab" aria-label="Original A246 cab with live speed, brake pressure and door indications"></canvas></section>
  ${studyAvailable ? `<aside class="study-strip" aria-label="Visual study"><div><span class="study-kicker">SHEUNG WAN / VISUAL PROTOTYPE</span><span id="study-status">Platform → tunnel · 400–850 m</span></div><div class="look-switch" role="group" aria-label="Visual appearance"><button id="look-original" aria-pressed="false">Original</button><button id="look-study" aria-pressed="true">Art study</button></div></aside>` : ''}
  <section class="objective" aria-label="Service objective"><div class="objective-title">ISLAND LINE · A246 SUBSTITUTE</div><div class="next"><div><label id="stop-label">BOARDING</label><h2 id="station">${first.name}</h2></div><strong><span id="distance">0</span><small> m</small></strong></div><div class="route"><span>${first.name}</span><div><b id="progress"></b></div><span>${lastStop.name}</span></div><p id="status" role="status">Preparing cab…</p><p class="schedule" id="schedule"></p><p class="signal" id="signal"></p></section>
  <nav class="utility" aria-label="Session controls"><button id="compatibility">Comparison</button><button id="cab-toggle">Cab on</button><button id="mute">Sound on</button><button id="pause">Resume <kbd>Space</kbd></button><button id="reset">Reset <kbd>R</kbd></button></nav>
  <div id="route-markers" aria-label="Original route marker cards">${service.markers.map(marker => `<img data-marker="${marker.id}" src="${service.assets[marker.assetId].url}" alt="Source route marker" hidden>`).join('')}</div><section class="instruments" aria-label="Driving instruments"><div class="speed"><div><label>SPEED</label><strong id="speed">0.0</strong><small>km/h</small></div><div class="limit"><b id="limit">60</b><small>LIMIT</small></div></div><div class="readouts"><div><label>POWER</label><b id="power">P0</b></div><div><label>BRAKE</label><b id="brake">B3</b></div><div><label>DOORS</label><b id="doors">OPEN</b></div><div><label>STOP ERROR</label><b id="error">0.0m</b></div></div></section>
  <section class="controls" aria-label="Driving controls"><div class="handle"><label>POWER${studyAvailable ? '<b id="power-handle">P0</b>' : ''}</label><div><button data-action="powerDown" aria-label="Decrease power">− <kbd>A</kbd></button><button data-action="powerUp" aria-label="Increase power">+ <kbd>D</kbd></button></div></div><div class="handle"><label>BRAKE${studyAvailable ? '<b id="brake-handle">B3</b>' : ''}</label><div><button data-action="brakeDown" aria-label="Release brake">− <kbd>J</kbd></button><button data-action="brakeUp" aria-label="Increase brake">+ <kbd>K</kbd></button></div></div><button data-action="coast">Coast <kbd>C</kbd></button><button data-action="doors">Doors <kbd>O</kbd></button><button data-action="horn">Horn <kbd>H</kbd></button><button class="emergency" data-action="emergency">Emergency <kbd>E</kbd></button><button data-action="ack">Reset safety <kbd>Q</kbd></button><details><summary>Developer</summary><div class="dev"><label>Reference camera (pauses simulation)<select id="reference-view"><option value="live">Live cab</option><option value="445">Sheung Wan · 445m</option>${studyAvailable ? '<option value="505">Platform exit · 505m</option><option value="650">Art study tunnel · 650m</option><option value="860">Sample boundary · 860m</option>' : ''}<option value="1420">Central · 1420m</option><option value="2270">Admiralty · 2270m</option></select></label><button id="assist">Run assisted service</button><button id="training">Restrictive signal training</button><button id="capture" disabled>Record audio output</button><p id="audio-message" role="status"></p><audio id="audio-recording" controls preload="none" hidden></audio><button id="report">Copy report</button><p>Authored timetable and training signal; original source has decorative signal models only.</p><label>Motor <input type="range" data-group="motor" min="0" max="1" step=".05" value=".55"></label><label>Running <input type="range" data-group="running" min="0" max="1" step=".05" value=".45"></label><label>Effects <input type="range" data-group="effects" min="0" max="1" step=".05" value=".65"></label><label>Announcements <input type="range" data-group="announcements" min="0" max="1" step=".05" value=".8"></label><pre id="metrics"></pre><p><a href="/content/island-line/service.json" target="_blank">Normalized source and diagnostics</a> · <a href="?demo=synthetic">M1 synthetic demo</a></p></div></details></section>
  <aside id="compatibility-report" class="compatibility hidden"><button id="close-compatibility">Close comparison</button><h2>${studyAvailable ? 'Bounded visual study / original baseline' : 'Original baseline / deliberate differences'}</h2><p>${studyAvailable ? 'The Art study replaces the cab and the 400–850 m platform-to-tunnel view. The imported route, service simulation and sound remain the comparison baseline. Original assets still load; this prototype does not implement scenery streaming.' : 'Imported Island Line geometry and original textures: Sheung Wan → Central → Admiralty. This is a private compatibility prototype, not a remaster.'}</p><ul><li>A246 explicitly replaces absent mtr_p1_rn. Four native OpenBVE handling cases met the declared 2m/0.05m/s tolerance. Source front-car flag0 is explicitly repaired to1 to retain eight powered cars; per-car physics and wheel slip remain approximations.</li><li>Departure times and dwell are authored because the source timetable fields are blank.</li><li>Source signal and beacon objects are decorative. Optional restrictive-signal training is an authored scenario.</li><li>The original 2D cab uses live speed, BC/MR pressure, doors and combined-handle readings. Other painted buttons and lamps remain static source artwork.</li><li>Motor samples follow the four imported tables. Running mix and global gain/crossfades are browser adaptations; perceptual audio comparison is pending.</li></ul><p>Use Developer → Reference camera for exact source-chainage views. Original content notices are preserved in the content build.</p></aside><div id="overlay"><div class="intro"><p class="eyebrow">${studyAvailable ? 'SHEUNG WAN · ART DIRECTION SAMPLE' : 'ORIGINAL ASSETS · BVE2 COMPATIBILITY STUDY'}</p><h1>Sheung Wan to Admiralty</h1><p id="intro-text">Board at Sheung Wan, call at Central, then Admiralty. Keep doors open for dwell; close and depart when the timetable permits.</p><button id="start" disabled>Preparing scenery…</button><small>${studyAvailable ? '400–850 m visual sample · same service, controls and sound. Switch Original / Art study to compare.' : 'A246 replaces absent source train · four native handling cases verified. Audio listening review pending.'}</small></div></div></main>`;
    const byId = (id: string) => document.getElementById(id)!;
    const errors: string[] = [];
    window.addEventListener('error', event => errors.push(event.message));
    let comparisonDistance: number | null = null;
    let training = false;
    let assist = false;
    let started = false;
    let resumeEpoch = 0;
    let muted = false;
    let recording = false;
    const configuration = () => ({ startPositionMeters: service.scenario.startPositionMeters, stops: service.serviceStops, announcements: service.announcements, adhesionEvents: service.adhesionEvents, trainingOverspeedProtection: training, trainingSignal: training ? { id: 'training-red', positionMeters: 1800, protectedSectionStartMeters: 1800, protectedSectionEndMeters: 1950, releaseSeconds: 185 } : undefined });
    const makeSimulation = () => createService(service.route, train, configuration());
    let sim = makeSimulation();
    sim.dispatch({ type: 'pause' });
    let previous = sim.state;
    const audio = new TrainAudio(train, service);
    let events = sim.drainEvents();
    let last = performance.now();
    let metricsTime = 0;
    let firstFrame: number | null = null;
    let frames: number[] = [];
    let movingFrames: number[] = [];
    const world = await createImportedWorld(document.querySelector<HTMLCanvasElement>('#world')!, service, distance => sampleImportedTrack(service.geometry, distance), train.cockpit);
    const artWorld = studyAvailable ? createArtWorld(world.scene, distance => sampleImportedTrack(service.geometry, distance)) : null;
    const artCab = studyAvailable ? createArtCab(world.scene, world.camera) : null;
    const cab = await createCab(document.querySelector<HTMLCanvasElement>('#cab')!, service, panel);
    await world.scene.whenReadyAsync();
    let viewDistance = sim.state.positionMeters;
    function updateStudyBeforeSceneRender() {
        artWorld?.render(viewDistance);
        artCab?.render(sim.state);
    }
    function renderVisuals(distance: number) {
        viewDistance = distance;
        const sampleVisible = artStudy && distance >= 390 && distance <= 850;
        world.setBaselineEnabled(!sampleVisible);
        world.setStudyAtmosphere(sampleVisible);
        artWorld?.setEnabled(sampleVisible);
        artCab?.setEnabled(artStudy && cabVisible);
        byId('cab').classList.toggle('hidden', artStudy || !cabVisible);
        world.render(distance, updateStudyBeforeSceneRender);
        if (!artStudy) cab.render(sim.state);
    }
    function setLook(study: boolean) {
        artStudy = study;
        document.querySelector('main')!.classList.toggle('art-study', study);
        byId('look-original').setAttribute('aria-pressed', String(!study));
        byId('look-study').setAttribute('aria-pressed', String(study));
        renderVisuals(comparisonDistance ?? sim.state.positionMeters);
        renderUi();
    }
    byId('look-original')?.addEventListener('click', () => setLook(false));
    byId('look-study')?.addEventListener('click', () => setLook(true));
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
    function pause() { resumeEpoch++; command({ type: 'pause' }); runner.reset(); audio.pause(); last = performance.now(); renderUi(); }
    async function resume() {
        comparisonDistance = null;
        document.querySelector('main')!.classList.remove('comparison');
        (byId('reference-view') as HTMLSelectElement).value = 'live';
        const intent = ++resumeEpoch;
        byId('start').textContent = 'Preparing audio…';
        try {
            await audio.start();
            (byId('capture') as HTMLButtonElement).disabled = false;
            if (intent !== resumeEpoch) {
                audio.pause();
                return;
            }
            started = true;
            command({ type: 'resume' });
            runner.reset();
            last = performance.now();
            renderUi();
        }
        catch (error) {
            errors.push(String(error));
            byId('intro-text').textContent = `Audio could not initialize: ${error}`;
            byId('start').textContent = 'Retry start';
        }
    }
    function reset() {
        const recordedPlayer = byId('audio-recording') as HTMLAudioElement;
        recordedPlayer.pause();
        if (recordedPlayer.src)
            URL.revokeObjectURL(recordedPlayer.src);
        recordedPlayer.removeAttribute('src');
        recordedPlayer.hidden = true;
        resumeEpoch++;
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
        frames = [];
        movingFrames = [];
        runner = createFixedStepRunner(sim, () => {
            previous = sim.state;
            if (assist)
                drive();
        });
        last = performance.now();
        renderUi();
        renderVisuals(sim.state.positionMeters);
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
        const s = sim.state;
        const viewedDistance = comparisonDistance ?? s.positionMeters;
        const studyStatus = document.getElementById('study-status');
        if (studyStatus) studyStatus.textContent = !artStudy ? 'Original imported route & A246 panel' : viewedDistance > 850 ? 'Sample ended · original route continues' : viewedDistance < 400 ? 'Approaching visual sample · 400–850 m' : viewedDistance < 520 ? 'Platform study · Sheung Wan' : 'Tunnel study · towards Central';
        for (const marker of service.markers) {
            const image = document.querySelector<HTMLImageElement>(`[data-marker="${marker.id}"]`)!;
            const markerDistance = comparisonDistance ?? s.positionMeters;
            image.hidden = !(markerDistance >= marker.startMeters && markerDistance <= marker.endMeters);
        }
        byId('station').textContent = s.nextStop?.name ?? 'Service complete';
        byId('stop-label').textContent = s.phase === 'boarding' ? 'BOARDING' : s.phase === 'arrived' ? 'AT STATION' : 'NEXT STOP';
        byId('distance').textContent = Math.max(0, (s.nextStop?.positionMeters ?? lastStop.positionMeters) - s.positionMeters).toFixed(0);
        byId('speed').textContent = (s.speedMps * 3.6).toFixed(1);
        byId('limit').textContent = Math.round(s.speedLimitMps * 3.6).toString();
        byId('power').textContent = `P${s.powerNotch}`;
        byId('brake').textContent = s.emergencyBrake ? 'EMG' : `B${s.brakeNotch}`;
        if (studyAvailable) {
            byId('power-handle').textContent = `P${s.powerNotch}`;
            byId('brake-handle').textContent = s.emergencyBrake ? 'EMG' : `B${s.brakeNotch}`;
        }
        byId('doors').textContent = s.doorsOpen ? 'OPEN' : 'CLOSED';
        byId('error').textContent = s.stopErrorMeters === null ? '—' : `${s.stopErrorMeters.toFixed(1)}m`;
        byId('progress').style.width = `${Math.min(100, Math.max(0, (s.positionMeters - first.positionMeters) / (lastStop.positionMeters - first.positionMeters) * 100))}%`;
        byId('status').textContent = serviceStatus(s, lastStop.positionMeters);
        byId('schedule').textContent = `Authored timetable · ${Math.floor(s.timeSeconds / 60)}:${Math.floor(s.timeSeconds % 60).toString().padStart(2, '0')} elapsed · ${s.scheduleErrorSeconds === null ? `depart in ${Math.ceil(Math.max(0, (s.nextStop?.departureSeconds ?? 0) - s.timeSeconds))}s` : `arrival ${s.scheduleErrorSeconds >= 0 ? '+' : ''}${s.scheduleErrorSeconds.toFixed(0)}s`}`;
        byId('signal').textContent = training ? `TRAINING FIXTURE · signal ${s.signalAspect.toUpperCase()} at 1800m` : 'Source signalling unverified · no operational source beacons';
        byId('overlay').classList.toggle('hidden', started && !s.paused);
        byId('pause').innerHTML = `${s.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd>`;
        byId('start').textContent = started ? 'Resume service' : 'Enter cab · enable audio';
        document.querySelector('h1')!.textContent = started ? 'Service paused' : 'Sheung Wan to Admiralty';
        byId('intro-text').textContent = started ? 'The train is held. Resume when ready; audio will resume from the current state.' : studyAvailable ? 'Keep doors open for 15 seconds, then O to close. C releases the brake; D adds power. The visual sample continues into the tunnel.' : 'Board at Sheung Wan, call at Central, then Admiralty. Keep doors open for dwell; close and depart when the timetable permits.';
    }
    byId('reference-view').addEventListener('change', () => {
        const value = (byId('reference-view') as HTMLSelectElement).value;
        comparisonDistance = value === 'live' ? null : Number(value);
        if (comparisonDistance !== null)
            pause();
        document.querySelector('main')!.classList.toggle('comparison', comparisonDistance !== null);
    });
    byId('compatibility').addEventListener('click', () => { pause(); byId('compatibility-report').classList.remove('hidden'); });
    byId('close-compatibility').addEventListener('click', () => byId('compatibility-report').classList.add('hidden'));
    byId('start').addEventListener('click', () => void resume());
    byId('pause').addEventListener('click', () => sim.state.paused ? void resume() : pause());
    byId('reset').addEventListener('click', reset);
    byId('mute').addEventListener('click', () => { muted = !muted; audio.setMuted(muted); byId('mute').textContent = muted ? 'Sound muted' : 'Sound on'; byId('mute').title = muted ? 'Brake release and other effects are muted. Click to enable sound.' : 'Audio enabled; effect volume is adjustable in Developer.'; });
    byId('cab-toggle').addEventListener('click', () => { cabVisible = !cabVisible; byId('cab-toggle').textContent = cabVisible ? 'Cab on' : 'Cab off'; renderVisuals(comparisonDistance ?? sim.state.positionMeters); });
    document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => button.addEventListener('click', () => action(button.dataset.action!)));
    document.querySelectorAll<HTMLInputElement>('[data-group]').forEach(input => input.addEventListener('input', () => audio.setVolume(input.dataset.group as 'motor' | 'running' | 'effects' | 'announcements', Number(input.value))));
    const keys: Record<string, string> = { a: 'powerDown', d: 'powerUp', j: 'brakeDown', k: 'brakeUp', c: 'coast', o: 'doors', e: 'emergency', h: 'horn', q: 'ack' };
    window.addEventListener('keydown', event => {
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
        if (document.hidden)
            pause();
    });
    window.addEventListener('blur', () => {
        if (started)
            pause();
    });
    window.addEventListener('resize', world.resize);
    byId('assist').addEventListener('click', () => { reset(); assist = true; void resume(); });
    byId('training').addEventListener('click', () => { training = !training; reset(); byId('training').textContent = training ? 'Normal service scenario' : 'Restrictive signal training'; });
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
    const report = () => ({ serviceId: service.id, buildId: manifest.buildId, backend: `WebGL ${world.engine.webGLVersion}`, snapshot: sim.state, comparisonDistance, appearance: artStudy ? 'study' : 'original', artStudy: artWorld && artCab ? { sampleStartMeters: 400, sampleEndMeters: 850, world: artWorld.resources(), cab: artCab.resources(), cabVisible } : null, camera: { verticalFovDegrees: 45, driverEye: train.cockpit, sourceDriverPitchRadians: -.191986217719376 }, frameCount: frames.length, p95Ms: [...frames].sort((a, b) => a - b)[Math.floor(frames.length * .95)] ?? 0, movingFrameCount: movingFrames.length, movingP95Ms: [...movingFrames].sort((a, b) => a - b)[Math.floor(movingFrames.length * .95)] ?? 0, firstFrameSinceNavigationMs: firstFrame, world: world.resources(), cab: cab.resources(), audio: audio.resources(), contentBytes: Object.values(service.assets).reduce((sum, a) => sum + a.bytes, 0), assetCount: Object.keys(service.assets).length, errors });
    byId('report').addEventListener('click', () => void navigator.clipboard.writeText(JSON.stringify(report(), null, 2)));
    Object.defineProperty(window, 'mtrDebug', { value: Object.freeze({ snapshot: () => sim.state, report, recording: () => audio.lastRecording }), writable: false });
    (byId('start') as HTMLButtonElement).disabled = false;
    renderUi();
    world.engine.runRenderLoop(() => {
        const now = performance.now(), delta = (now - last) / 1000;
        last = now;
        if (delta > .25 && started)
            pause();
        if (document.hidden)
            return;
        if (delta < .25) {
            frames.push(delta * 1000);
            if (frames.length > 3600)
                frames.shift();
            if (started && !sim.state.paused && sim.state.speedMps > .1) {
                movingFrames.push(delta * 1000);
                if (movingFrames.length > 3600) movingFrames.shift();
            }
        }
        runner.advance(delta);
        events.push(...sim.drainEvents());
        const s = sim.state;
        renderVisuals(comparisonDistance ?? (previous.positionMeters + (s.positionMeters - previous.positionMeters) * runner.interpolationAlpha));
        audio.update({ ...s, rollingSoundIndex: service.runSoundEvents?.filter(event => event.positionMeters <= s.positionMeters).at(-1)?.runIndex ?? 0 }, events);
        events = [];
        firstFrame ??= performance.now();
        renderUi();
        if (now - metricsTime > 250) {
            byId('metrics').textContent = JSON.stringify(report(), null, 2);
            metricsTime = now;
        }
    });
}
void boot().catch(error => {
    const status = document.querySelector('#loading-status');
    if (status)
        status.textContent = `Could not load imported service: ${error}`;
    else
        app.innerHTML = `<main class="loading"><div class="intro"><h1>Service could not load</h1><p>${String(error)}</p><a href="?demo=synthetic">Open M1 synthetic demo</a></div></main>`;
    console.error(error);
});
