import { createSourceCab } from './sourceCab';
import { hasSourceCab } from '../import/legacyPanel';
import './style.css';
import type { ImportedService, ContentManifest } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';
import { createService, type ServiceCommand } from '../core/service';
import { serviceDrivingCommands } from '../core/serviceReplay';
import { createFixedStepRunner } from '../core/simulation';
import { sampleImportedTrack } from '../import/track';
import { createRemasteredWorld } from './remasteredWorld';
import { createImportedWorld } from './importedWorld';
import { createCab } from './cab';
import { TrainAudio } from './audio';
import { serviceStatus } from './serviceStatus';
import { loadSessionContent, sessionAppearance } from './sessionContent';
import { createGenericCab } from './genericCab';
import { createSavedCab } from './savedCab';
import { mountPlayerExperience } from './playerExperience';
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = '<main class="loading"><div class="intro"><p class="eyebrow">CONTENT LIBRARY</p><h1>Preparing the railway</h1><p id="loading-status">Loading selected route, cab and sounds…</p><small>Local compatibility prototype · comparison in progress</small></div></main>';
function byReferenceViews(service: ImportedService) {
    return '<option value="live">Live cab</option>' + service.serviceStops.map(stop => `<option value="${stop.positionMeters}">${stop.name} · ${stop.positionMeters}m</option>`).join('');
}
async function boot() {
    const session = await loadSessionContent();
    let { service, train, panel } = session;
    const { manifest, launch } = session;
    const selected = launch !== null;
    const appearance = sessionAppearance(session);
    // Dimensional cab and acoustic mix belong to the existing streamed HK delivery.
    const remastered = appearance === 'remastered';
    const independentRemasteredCab = !!session.cabDeliveryManifest;
    const sceneryRemaster = manifest.presentation?.remasterCoverage;
    const studyAvailable = appearance === 'study';
    const comparisonAvailable = !selected && (studyAvailable || remastered);
    let deliveryManifest = session.deliveryManifest;
    const completeRemaster = deliveryManifest?.worldBindings?.stations?.length === service.serviceStops.length;
    const remasterScope = completeRemaster ? 'Sheung Wan → Central → Admiralty scenery, source station layouts and artwork, moving platform doors' : '390–870 m scene sample; original scenery continues beyond';
    const baseline = !selected || launch.id === 'island-line-a246' || launch.id === 'island-line-remastered-a246-remastered';
    const genericCab = !remastered && (manifest.presentation?.cabKind === 'generic' || !hasSourceCab(panel, service.assets));
    const cameraEye = manifest.presentation?.cameraEye ?? train.cockpit;
    const cameraPitchRadians = manifest.presentation?.cameraPitchRadians ?? (baseline || panel.animatedCab ? .191986217719376 : 0);
    let artStudy = studyAvailable;
    let restoredLook = remastered;
    let cabVisible = true;
    const first = service.serviceStops[0], lastStop = service.serviceStops.at(-1)!;
    const initialLimitMps=service.speedLimitEvents?.filter(event=>event.positionMeters<=service.scenario.startPositionMeters).at(-1)?.speedMps??service.route.speedLimitMps;
    app.innerHTML = `<main class="imported${(studyAvailable || remastered) ? ' art-prototype art-study' : ''}"><section class="viewport" aria-label="${service.title} forward view"><canvas id="world"></canvas><canvas id="cab" aria-label="${genericCab ? 'Generic instruments' : train.definition.name} cab with live speed, brake pressure and door indications"></canvas></section>
  ${comparisonAvailable ? `<aside class="study-strip" aria-label="Visual study"><div><span class="study-kicker">SHEUNG WAN / VISUAL PROTOTYPE</span><span id="study-status">Platform → tunnel · 400–850 m</span></div><div class="look-switch" role="group" aria-label="Visual appearance"><button id="look-original" aria-pressed="false">Original</button><button id="look-study" aria-pressed="true">Art study</button></div></aside>` : ''}
  <section class="objective" aria-label="Service objective"><div class="objective-title">${service.route.name} · ${train.definition.name}</div><div class="next"><div><label id="stop-label">BOARDING</label><h2 id="station">${first.name}</h2></div><strong><span id="distance">0</span><small> m</small></strong></div><div class="route"><span>${first.name}</span><div><b id="progress"></b></div><span>${lastStop.name}</span></div><p id="status" role="status">Preparing cab…</p><p class="schedule" id="schedule"></p><p class="signal" id="signal"></p></section>
  <nav class="utility" aria-label="Session controls"><button id="compatibility">Comparison</button><button id="cab-toggle">Cab on</button><button id="mute">Sound on</button><button id="pause">Resume <kbd>Space</kbd></button><button id="reset">Reset <kbd>R</kbd></button></nav>
  <div id="route-markers" aria-label="Original route marker cards">${service.markers.map(marker => `<img data-marker="${marker.id}" src="${service.assets[marker.assetId].url}" alt="Source route marker" hidden>`).join('')}</div><section class="instruments" aria-label="Driving instruments"><div class="speed"><div><label>SPEED</label><strong id="speed">0.0</strong><small>km/h</small></div><div class="limit"><b id="limit">${Math.round(initialLimitMps*3.6)}</b><small>LIMIT</small></div></div><div class="readouts"><div><label>POWER</label><b id="power">P0</b></div><div><label>BRAKE</label><b id="brake">B${train.definition.maxBrakeNotch}</b></div><div><label>DOORS</label><b id="doors">OPEN</b></div><div><label>STOP ERROR</label><b id="error">0.0m</b></div></div></section>
  <section class="controls" aria-label="Driving controls"><div class="handle"><label>POWER${(studyAvailable || remastered) ? '<b id="power-handle">P0</b>' : ''}</label><div><button data-action="powerDown" aria-label="Decrease power">− <kbd>A</kbd></button><button data-action="powerUp" aria-label="Increase power">+ <kbd>D</kbd></button></div></div><div class="handle"><label>BRAKE${(studyAvailable || remastered) ? `<b id="brake-handle">B${train.definition.maxBrakeNotch}</b>` : ''}</label><div><button data-action="brakeDown" aria-label="Release brake">− <kbd>J</kbd></button><button data-action="brakeUp" aria-label="Increase brake">+ <kbd>K</kbd></button></div></div><button data-action="coast">Coast <kbd>C</kbd></button><button data-action="doors">Doors <kbd>O</kbd></button><button data-action="horn">Horn <kbd>H</kbd></button><button class="emergency" data-action="emergency">Emergency <kbd>E</kbd></button><button data-action="ack">Reset safety <kbd>Q</kbd></button><details><summary>Developer</summary><div class="dev"><label>Reference camera (pauses simulation)<select id="reference-view"><option value="live">Live cab</option><option value="420">Screen doors · 420m</option><option value="430">Screen doors · 430m</option><option value="445">Sheung Wan · 445m</option>${(studyAvailable || remastered) ? '<option value="505">Platform exit · 505m</option><option value="650">Art study tunnel · 650m</option><option value="820">Boundary approach · 820m</option><option value="860">Sample boundary · 860m</option><option value="890">Original continuation · 890m</option>' : ''}<option value="1420">Central · 1420m</option><option value="2270">Admiralty · 2270m</option></select></label><button id="assist">Run assisted service</button><button id="training">Restrictive signal training</button><button id="capture" disabled>Record audio output</button><p id="audio-message" role="status"></p><audio id="audio-recording" controls preload="none" hidden></audio><button id="report">Copy report</button><p>Authored timetable and training signal; original source has decorative signal models only.</p><label>Motor <input type="range" data-group="motor" min="0" max="1" step=".05" value=".55"></label><label>Running <input type="range" data-group="running" min="0" max="1" step=".05" value=".45"></label><label>Effects <input type="range" data-group="effects" min="0" max="1" step=".05" value=".65"></label><label>Announcements <input type="range" data-group="announcements" min="0" max="1" step=".05" value=".8"></label><pre id="metrics"></pre><p><a href="${manifest.serviceUrl}" target="_blank">Normalized source and diagnostics</a> · <a href="?demo=synthetic">M1 synthetic demo</a></p></div></details></section>
  <aside id="compatibility-report" class="compatibility hidden"><button id="close-compatibility">Close comparison</button><h2>${(studyAvailable || remastered) ? 'Bounded visual study / original baseline' : 'Original baseline / deliberate differences'}</h2><p>${(studyAvailable || remastered) ? 'The Art study replaces the cab and the 400–850 m platform-to-tunnel view. The imported route, service simulation and sound remain the comparison baseline. Original assets still load; this prototype does not implement scenery streaming.' : 'Imported Island Line geometry and original textures: Sheung Wan → Central → Admiralty. This is a private compatibility prototype, not a remaster.'}</p><ul><li>A246 explicitly replaces absent mtr_p1_rn. Four native OpenBVE handling cases met the declared 2m/0.05m/s tolerance. Source front-car flag0 is explicitly repaired to1 to retain eight powered cars; per-car physics and wheel slip remain approximations.</li><li>Departure times and dwell are authored because the source timetable fields are blank.</li><li>Source signal and beacon objects are decorative. Optional restrictive-signal training is an authored scenario.</li><li>The original 2D cab uses live speed, BC/MR pressure, doors and combined-handle readings. Other painted buttons and lamps remain static source artwork.</li><li>Motor samples follow the four imported tables. Running mix and global gain/crossfades are browser adaptations; perceptual audio comparison is pending.</li></ul><p>Use Developer → Reference camera for exact source-chainage views. Original content notices are preserved in the content build.</p></aside><div id="overlay"><div class="intro"><p class="eyebrow">${(studyAvailable || remastered) ? 'SHEUNG WAN · ART DIRECTION SAMPLE' : 'ORIGINAL ASSETS · BVE2 COMPATIBILITY STUDY'}</p><h1>${service.title}</h1><p id="intro-text">Board at ${first.name}, then continue to ${lastStop.name} · ${service.serviceStops.length} stops. Keep doors open for dwell; close and depart when the timetable permits.</p><button id="start" disabled>Preparing scenery…</button><small>${(studyAvailable || remastered) ? '400–850 m visual sample · same service, controls and sound. Switch Original / Art study to compare.' : 'A246 replaces absent source train · four native handling cases verified. Audio listening review pending.'}</small></div></div></main>`;
    if (remastered) { const notice = document.createElement('aside'); notice.id = 'delivery-notice'; notice.className = 'delivery-notice hidden'; notice.setAttribute('role', 'status'); notice.innerHTML = '<span>Loading railway ahead · train and timetable held</span><button id="retry-delivery">Retry scenery</button>'; document.querySelector('main')!.append(notice); }
    if (selected) {
        if (remastered) document.querySelector('#compatibility-report h2')!.textContent = 'Remastered service details';
        document.querySelector('#overlay h1')!.textContent = service.title;
        document.querySelector('#overlay .eyebrow')!.textContent = train.definition.name;
        document.querySelector('#overlay small')!.textContent = sceneryRemaster?.summary ?? (remastered ? `Remastered A246 cab · ${remasterScope}` : genericCab ? 'Generic instruments · animated source cab unsupported' : 'Imported source cab and train handling');
        document.querySelector('#compatibility-report p')!.textContent = launch.description;
        document.querySelector('#compatibility-report ul')!.textContent = remastered ? `This package includes the remastered A246 cab and ${remasterScope}. Original station-specific textures and source placement are retained. Train handling, source recordings and the authored service are unchanged.` : genericCab ? 'The source animated cab and native plugins are unsupported. This service explicitly uses generic instruments; imported train handling and available source sounds are retained.' : 'Imported route, cab, train handling and available source sounds. Timetable and dwell are authored compatibility data.';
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
        const views = byReferenceViews(service) + (completeRemaster ? [350,420,650,890,1100,1210,1300,1400,1600,1940,2080,2200].map(distance=>`<option value="${distance}">Route inspection · ${distance}m</option>`).join('') : '') + (sceneryRemaster?.referenceViews ?? []).map(view => `<option value="${view.distanceMeters}">${view.label} · ${view.distanceMeters}m</option>`).join('');
        document.querySelector('#reference-view')!.innerHTML = views;
        document.querySelector('.dev a')!.setAttribute('href', manifest.serviceUrl);
        if (!baseline) { const trainingButton = document.querySelector<HTMLButtonElement>('#training')!; trainingButton.disabled = true; trainingButton.title = 'This authored training fixture is available only on the Island Line checkpoint.'; }
    }
    const byId = (id: string) => document.getElementById(id)!;
    const errors: string[] = [];
    window.addEventListener('error', event => errors.push(event.message));
    let comparisonDistance: number | null = null;
    let training = false;
    let assist = false;
    let started = false;
    let resumeEpoch = 0;
    let latestResumeIntent = 0;
    let muted = false;
    let recording = false;
    let player: ReturnType<typeof mountPlayerExperience> | null = null;
    let resultsShown = false;
    const configuration = () => ({ startPositionMeters: service.scenario.startPositionMeters, stops: service.serviceStops, announcements: service.announcements, speedLimits: service.speedLimitEvents, routeSignals: service.routeSignals, adhesionEvents: service.adhesionEvents, trainingOverspeedProtection: training, trainingSignal: training ? { id: 'training-red', positionMeters: 1800, protectedSectionStartMeters: 1800, protectedSectionEndMeters: 1950, releaseSeconds: 185 } : undefined });
    const makeSimulation = () => createService(service.route, train, configuration());
    let sim = makeSimulation();
    sim.dispatch({ type: 'pause' });
    let previous = sim.state;
    const audio = new TrainAudio(train, service, manifest.presentation?.assetSourcePrefix ?? 'Trains/Island Line A246/');
    audio.setRemastered(remastered || independentRemasteredCab);
    let events = sim.drainEvents();
    let last = performance.now();
    let metricsTime = 0;
    let firstFrame: number | null = null;
    let frames: number[] = [];
    let allFrames: number[] = [];
    let streamingFrames: number[] = [];
    let traversalFrames: number[] = [];
    let traversalStreamingFrames: number[] = [];
    let startupStreamingFrames: number[] = [];
    let everStarted = false;
    let startupReadyMs: number | null = null;
    let recentlyStreamingUntil = 0;
    let movingFrames: number[] = [];
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
    const streamed = deliveryManifest ? await createRemasteredWorld(canvas, service, distance => sampleImportedTrack(service.geometry, distance), cameraEye, deliveryManifest) : null;
    const world = streamed ?? await createImportedWorld(canvas, service, distance => sampleImportedTrack(service.geometry, distance), cameraEye, cameraPitchRadians, manifest.presentation?.sourceBackground, manifest.presentation?.sceneryLighting, !remastered && !genericCab && !session.cabDeliveryManifest ? panel.cab : undefined);
    if (!remastered && !session.cabDeliveryManifest && panel.animatedCab && !genericCab) world.camera.fov = Math.PI / 3;
    const artWorld = studyAvailable ? (await import('./artWorld')).createArtWorld(world.scene, distance => sampleImportedTrack(service.geometry, distance)) : null;
    const artCab = studyAvailable ? (await import('./artCab')).createArtCab(world.scene, world.camera) : null;
    const savedCab = session.cabDeliveryManifest ? await createSavedCab(world.scene, world.camera, session.cabDeliveryManifest) : null;
    const sourceCab = !remastered && !savedCab && !genericCab && panel.animatedCab ? await createSourceCab(world.scene, world.camera, service, panel.animatedCab, train.cockpit, train.car.lengthMeters, cameraPitchRadians) : null;
    const makeCab = () => genericCab ? Promise.resolve(createGenericCab(document.querySelector<HTMLCanvasElement>('#cab')!, train.definition.name)) : createCab(document.querySelector<HTMLCanvasElement>('#cab')!, service, panel, manifest.presentation?.assetSourcePrefix, train.definition.maxBrakeNotch,train.definition.maxPowerNotch);
    let cab = remastered || savedCab || sourceCab ? null : await makeCab();
    let cabLoading: Promise<void> | null = null;
    function ensureOriginalCab() { cabLoading ??= makeCab().then(value => { cab = value; }); return cabLoading; }
    await world.scene.whenReadyAsync();
    let viewDistance = sim.state.positionMeters;
    function updateStudyBeforeSceneRender() {
        artWorld?.render(viewDistance);
        artCab?.render(sim.state);
        savedCab?.render(sim.state);
        sourceCab?.render(sim.state);
    }
    function renderVisuals(distance: number) {
        viewDistance = distance;
        if ('setSignalStates' in world) world.setSignalStates(sim.state.routeSignals ?? []);
        if (streamed) { streamed.update(distance, sim.state.speedMps); streamed.setCabEnabled(cabVisible); streamed.renderCab(sim.state); }
        const sampleVisible = artStudy && distance >= 390 && distance <= 850;
        world.setBaselineEnabled(!sampleVisible);
        world.setStudyAtmosphere(sampleVisible);
        artWorld?.setEnabled(sampleVisible);
        artCab?.setEnabled(artStudy && cabVisible);
        savedCab?.setEnabled(cabVisible);
        sourceCab?.setEnabled(cabVisible);
        byId('cab').classList.toggle('hidden', !!savedCab || !!sourceCab || artStudy || (remastered && restoredLook) || !cabVisible);
        world.render(distance, updateStudyBeforeSceneRender);
        if (!artStudy) cab?.render(sim.state);
    }
    function setLook(study: boolean) {
        if (!comparisonAvailable) return;
        if (streamed) { restoredLook = study; if (!study) void ensureOriginalCab(); audio.setRemastered(study); streamed.setOriginal(!study); byId('look-original').setAttribute('aria-pressed', String(!study)); byId('look-study').setAttribute('aria-pressed', String(study)); return; }
        artStudy = study;
        document.querySelector('main')!.classList.toggle('art-study', study);
        byId('look-original').setAttribute('aria-pressed', String(!study));
        byId('look-study').setAttribute('aria-pressed', String(study));
        renderVisuals(comparisonDistance ?? sim.state.positionMeters);
        renderUi();
    }
    byId('look-original')?.addEventListener('click', () => setLook(false));
    byId('look-study')?.addEventListener('click', () => setLook(true));
    if (comparisonAvailable && remastered) { byId('look-study').textContent = 'Remastered'; byId('study-status').textContent = 'Versioned scenery · loading on approach'; document.querySelector('.study-kicker')!.textContent = 'SHEUNG WAN / REMASTERED DELIVERY'; document.querySelector('#overlay small')!.textContent = `Live dimensional cab · ${remasterScope}.`; document.querySelector('#overlay .eyebrow')!.textContent = 'REMASTERED ASSETS · STREAMED ON APPROACH'; document.querySelector('#compatibility-report h2')!.textContent = 'Original / remastered comparison'; document.querySelector('#compatibility-report p')!.textContent = `${completeRemaster ? 'The complete three-stop service retains the original station sides, artwork and placement.' : 'The remastered sample covers 390–870 m.'} Scenery loads and unloads on approach. Original comparison loads source scenery for the same viewpoint. Both modes share the same operating data.`; }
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
    let preparingAudio=false;
    let audioStartError='';
    async function resume() {
        if(preparingAudio)return false;
        preparingAudio=true;audioStartError='';
        comparisonDistance = null;
        document.querySelector('main')!.classList.remove('comparison');
        (byId('reference-view') as HTMLSelectElement).value = 'live';
        const intent = ++resumeEpoch;
        latestResumeIntent = intent;
        byId('start').textContent = 'Preparing audio…';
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
        traversalFrames = [];
        traversalStreamingFrames = [];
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
        player?.update({ inspecting: comparisonDistance !== null, paused: s.paused, phase: s.phase, timeSeconds: s.timeSeconds, servedStops: s.completedStopIds.length, totalStops: service.serviceStops.length });
        if (s.phase === 'completed' && !resultsShown && player) {
            resultsShown = true;
            player.showResults({ timeSeconds: s.timeSeconds, servedStops: s.completedStopIds.length, totalStops: service.serviceStops.length });
        }
        const viewedDistance = comparisonDistance ?? s.positionMeters;
        const studyStatus = document.getElementById('study-status');
        if (studyStatus && remastered) studyStatus.textContent = restoredLook ? 'Remastered · versioned scenery delivery' : 'Original · lazy source comparison';
        else if (studyStatus) studyStatus.textContent = !artStudy ? 'Original imported route & A246 panel' : viewedDistance > 850 ? 'Sample ended · original route continues' : viewedDistance < 400 ? 'Approaching visual sample · 400–850 m' : viewedDistance < 520 ? 'Platform study · Sheung Wan' : 'Tunnel study · towards Central';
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
        if (studyAvailable || remastered) {
            byId('power-handle').textContent = `P${s.powerNotch}`;
            byId('brake-handle').textContent = s.emergencyBrake ? 'EMG' : `B${s.brakeNotch}`;
        }
        byId('doors').textContent = s.doorsOpen ? 'OPEN' : 'CLOSED';
        byId('error').textContent = s.stopErrorMeters === null ? '—' : `${s.stopErrorMeters.toFixed(1)}m`;
        byId('progress').style.width = `${Math.min(100, Math.max(0, (s.positionMeters - first.positionMeters) / (lastStop.positionMeters - first.positionMeters) * 100))}%`;
        byId('status').textContent = serviceStatus(s, lastStop.positionMeters);
        byId('schedule').textContent = `Authored timetable · ${Math.floor(s.timeSeconds / 60)}:${Math.floor(s.timeSeconds % 60).toString().padStart(2, '0')} elapsed · ${s.scheduleErrorSeconds === null ? `depart in ${Math.ceil(Math.max(0, (s.nextStop?.departureSeconds ?? 0) - s.timeSeconds))}s` : `arrival ${s.scheduleErrorSeconds >= 0 ? '+' : ''}${s.scheduleErrorSeconds.toFixed(0)}s`}`;
        byId('signal').textContent = service.routeSignals?.length ? `Source signal ${s.signalAspect.toUpperCase()} · single train, ahead sections clear` : training ? `TRAINING FIXTURE · signal ${s.signalAspect.toUpperCase()} at 1800m` : 'Source signalling unverified · no operational source beacons';
        byId('overlay').classList.toggle('hidden', started && !s.paused);
        byId('pause').innerHTML = `${s.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd>`;
        byId('start').textContent = started ? 'Resume service' : 'Enter cab · enable audio';
        document.querySelector('h1')!.textContent = started ? 'Service paused' : service.title;
        byId('intro-text').textContent = started ? 'The train is held. Resume when ready; audio will resume from the current state.' : remastered ? `Keep doors open for 15 seconds, then O to close. C releases the brake; D adds power. ${completeRemaster ? 'Remastered scenery continues through Central to Admiralty.' : 'The remastered sample continues to 870 m.'} Scenery loads on approach.` : studyAvailable ? 'Keep doors open for 15 seconds, then O to close. C releases the brake; D adds power. The visual sample continues into the tunnel.' : `Board at ${first.name}, then continue to ${lastStop.name}. Keep doors open for dwell; close and depart when the timetable permits.${genericCab ? ' Generic instruments are used because this train’s animated source cab is unsupported.' : ''}`;
        (byId('start') as HTMLButtonElement).disabled=preparingAudio;
        if(preparingAudio){byId('start').textContent='Preparing audio…';byId('intro-text').textContent='Preparing the selected recordings. Your train and timetable are held.';}
        else if(audioStartError){byId('overlay').classList.remove('hidden');byId('intro-text').textContent=audioStartError;byId('start').textContent='Retry audio';}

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
    byId('retry-delivery')?.addEventListener('click', () => {streamed?.retry();if('retryDelivery' in world)world.retryDelivery();});
    byId('start').addEventListener('click', () => { streamed?.retry(); if('retryDelivery' in world)world.retryDelivery(); void resume(); });
    byId('pause').addEventListener('click', () => sim.state.paused ? void resume() : pause());
    byId('reset').addEventListener('click', reset);
    byId('mute').addEventListener('click', () => { muted = !muted; audio.setMuted(muted); byId('mute').textContent = muted ? 'Sound muted' : 'Sound on'; byId('mute').title = muted ? 'Brake release and other effects are muted. Click to enable sound.' : 'Audio enabled; effect volume is adjustable in Developer.'; });
    byId('cab-toggle').addEventListener('click', () => { cabVisible = !cabVisible; byId('cab-toggle').textContent = cabVisible ? 'Cab on' : 'Cab off'; renderVisuals(comparisonDistance ?? sim.state.positionMeters); });
    document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => button.addEventListener('click', () => action(button.dataset.action!)));
    document.querySelectorAll<HTMLInputElement>('[data-group]').forEach(input => input.addEventListener('input', () => audio.setVolume(input.dataset.group as 'motor' | 'running' | 'effects' | 'announcements', Number(input.value))));
    const keys: Record<string, string> = { a: 'powerDown', d: 'powerUp', j: 'brakeDown', k: 'brakeUp', c: 'coast', o: 'doors', e: 'emergency', h: 'horn', q: 'ack' };
    window.addEventListener('keydown', event => {
        if (document.querySelector('dialog[open]')) return;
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
        if (started || selected)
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
    const report = () => ({ serviceId: service.id, routeId: service.route.id, launchId: launch?.id ?? null, trainId: train.definition.id, trainName: train.definition.name, cabKind: savedCab || (remastered && restoredLook) ? 'remastered' : genericCab ? 'generic' : 'source', manifestId: manifest.id, deliveryManifestUrl: manifest.presentation?.deliveryManifestUrl ?? null, buildId: deliveryManifest?.buildId ?? manifest.buildId, sourceBuildId: sceneryRemaster?.sourceBuildId ?? manifest.buildId, backend: `WebGL ${world.engine.webGLVersion}`, snapshot: sim.state, comparisonDistance, presentation: sceneryRemaster ?? null, appearance: sceneryRemaster ? 'scenery-remastered' : remastered && restoredLook ? 'remastered' : artStudy ? 'study' : 'original', artStudy: artWorld && artCab ? { sampleStartMeters: 400, sampleEndMeters: 850, world: artWorld.resources(), cab: artCab.resources(), cabVisible } : null, camera: { verticalFovDegrees: world.camera.fov * 180 / Math.PI, driverEye: cameraEye, sourceDriverPitchRadians: -cameraPitchRadians }, startupReadyMs, traversalFrameCount:traversalFrames.length,traversalP95Ms:[...traversalFrames].sort((a,b)=>a-b)[Math.floor(traversalFrames.length*.95)]??0,traversalStreamingMaxFrameMs:Math.max(0,...traversalStreamingFrames),traversalStreamingFramesOver100Ms:traversalStreamingFrames.filter(ms=>ms>100).length,startupStreamingMaxFrameMs:Math.max(0,...startupStreamingFrames),startupStreamingFramesOver100Ms:startupStreamingFrames.filter(ms=>ms>100).length,allFrameCount: allFrames.length, allFrameP95Ms: [...allFrames].sort((a,b)=>a-b)[Math.floor(allFrames.length*.95)] ?? 0, maxFrameMs: Math.max(0,...allFrames), streamingMaxFrameMs: Math.max(0,...streamingFrames), streamingFramesOver100Ms: streamingFrames.filter(ms=>ms>100).length, heapBytes: (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize ?? null, frameCount: frames.length, p95Ms: [...frames].sort((a, b) => a - b)[Math.floor(frames.length * .95)] ?? 0, movingFrameCount: movingFrames.length, movingP95Ms: [...movingFrames].sort((a, b) => a - b)[Math.floor(movingFrames.length * .95)] ?? 0, firstFrameSinceNavigationMs: firstFrame, world: world.resources(), cab: sourceCab?.resources() ?? savedCab?.resources() ?? cab?.resources() ?? { images: 0, estimatedDecodedBytes: 0 }, audio: audio.resources(), contentBytes: Object.values(service.assets).reduce((sum, a) => sum + a.bytes, 0), assetCount: Object.keys(service.assets).length, errors });
    byId('report').addEventListener('click', () => void navigator.clipboard.writeText(JSON.stringify(report(), null, 2)));
    Object.defineProperty(window, 'mindthecabDebug', { value: Object.freeze({ snapshot: () => sim.state, report, recording: () => audio.lastRecording }), writable: false });
    (byId('start') as HTMLButtonElement).disabled = false;
    if (selected) player = mountPlayerExperience({
        serviceName: service.title, trainName: train.definition.name, routeId: service.route.id,
        setPaused: value => value ? pause() : resume(),
        getResumeError:()=>audioStartError||undefined,
        setVolume: value => audio.setMasterVolume(value),
        setQuality: value => { world.engine.setHardwareScalingLevel(value === 'low' ? 2 : 1); world.resize(); },
        replay: reset, returnToLibrary: () => { pause(); location.assign('/'); },
    });
    renderUi();
    world.engine.runRenderLoop(() => {
        const now = performance.now(), delta = (now - last) / 1000;
        last = now;
        allFrames.push(delta*1000); if (allFrames.length>36000) allFrames.shift();
        if (streamed?.resources().delivery.pending.length) recentlyStreamingUntil=now+250;
        if (now<recentlyStreamingUntil) { streamingFrames.push(delta*1000); if(!everStarted) startupStreamingFrames.push(delta*1000); }
        if(started&&!sim.state.paused&&comparisonDistance===null){traversalFrames.push(delta*1000);if(now<recentlyStreamingUntil)traversalStreamingFrames.push(delta*1000);}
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
        const contentReady = world.update(comparisonDistance ?? sim.state.positionMeters, sim.state.speedMps);
        if (contentReady) { startupReadyMs ??= performance.now(); runner.advance(delta); }
        else runner.reset();
        events.push(...sim.drainEvents());
        const s = sim.state;
        renderVisuals(comparisonDistance ?? (previous.positionMeters + (s.positionMeters - previous.positionMeters) * runner.interpolationAlpha));
        audio.setDeliveryHeld(!contentReady);
        audio.setEnvironment(s.positionMeters);
        audio.update({ ...s, rollingSoundIndex: service.runSoundEvents?.filter(event => event.positionMeters <= s.positionMeters).at(-1)?.runIndex ?? 0 }, events);
        events = [];
        firstFrame ??= performance.now();
        renderUi();
        byId('delivery-notice')?.classList.toggle('hidden', contentReady);
        if (!contentReady) { byId('overlay').classList.remove('hidden'); byId('intro-text').textContent = 'getDeliveryErrors' in world && world.getDeliveryErrors().length ? `Scenery could not load. Your train and timetable are held. Retry scenery to continue. ${world.getDeliveryErrors()[0]}` : 'Loading the railway ahead. Your train and timetable are held safely.'; byId('start').textContent = 'Retry scenery'; }
        if (now - metricsTime > 250) {
            byId('metrics').textContent = JSON.stringify(report(), null, 2);
            metricsTime = now;
        }
    });
}
void boot().catch(error => {
    app.innerHTML = '<main class="loading"><div class="intro"><h1>Service could not load</h1><p id="load-error" role="alert"></p><button id="retry-session">Retry service</button><a href="/">Return to library</a></div></main>';
    document.getElementById('load-error')!.textContent = String(error);
    document.getElementById('retry-session')!.addEventListener('click', () => location.reload());
    console.error(error);
});
