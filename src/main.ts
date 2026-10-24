import './client/style.css';
import { syntheticRoute as route, syntheticTrain as train, syntheticScenario as scenario } from './content/synthetic';
import { createSimulation, createFixedStepRunner } from './core/simulation';
import type { DriverCommand } from './core/contracts';
import { createWorld } from './client/world';
import { instrumentValues } from './client/display';
import { fullServiceReplay } from './content/fullServiceReplay';
const destination = route.stations.find(station => station.id === scenario.destinationStationId)!;
const origin = route.stations[0];
const serviceLength = destination.stopPositionMeters - scenario.startPositionMeters;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
<main>
  <section class="viewport" aria-label="Forward railway view">
    <canvas id="world"></canvas>
    <div class="cab-left"></div><div class="cab-right"></div><div class="sill"></div>
  </section>
  <section class="objective" aria-label="Service objective">
    <div class="objective-title">01 · ${origin.name} → ${destination.name}</div>
    <div class="next"><div><label>NEXT STOP</label><h2>${destination.name}</h2></div><strong><span id="distance">${serviceLength}</span><small> m</small></strong></div>
    <div class="route"><span>${origin.name}</span><div><b id="progress"></b></div><span>${destination.name}</span></div>
    <p id="status" role="status">Close doors before departure.</p>
  </section>
  <nav class="utility" aria-label="Session controls"><button id="pause">Resume <kbd>Space</kbd></button><button id="reset">Reset <kbd>R</kbd></button></nav>
  <section class="instruments" aria-label="Driving instruments">
    <div class="speed"><div><label>SPEED</label><strong id="speed">0.0</strong><small>km/h</small></div><div class="limit"><b>${Math.round(route.speedLimitMps * 3.6)}</b><small>LIMIT</small></div></div>
    <div class="readouts"><div><label>POWER</label><b id="power">P0</b></div><div><label>BRAKE</label><b id="brake">B0</b></div><div><label>DOORS</label><b id="doors">OPEN</b></div><div><label>STOP ERROR</label><b id="error">—</b></div></div>
  </section>
  <section class="controls" aria-label="Driving controls">
    <div class="handle"><label>POWER</label><div><button data-action="powerDown" aria-label="Decrease power">− <kbd>A</kbd></button><button data-action="powerUp" aria-label="Increase power">+ <kbd>D</kbd></button></div></div>
    <div class="handle"><label>BRAKE</label><div><button data-action="brakeDown" aria-label="Release brake">− <kbd>J</kbd></button><button data-action="brakeUp" aria-label="Increase brake">+ <kbd>K</kbd></button></div></div>
    <button data-action="coast">Coast <kbd>C</kbd></button><button data-action="doors">Doors <kbd>O</kbd></button><button class="emergency" data-action="emergency">Emergency <kbd>E</kbd></button>
    <details><summary>Developer</summary><div class="dev"><button id="assist">Run assisted service</button><button id="report">Copy report</button><pre id="metrics"></pre></div></details>
  </section>
  <div id="overlay"><div class="intro"><p class="eyebrow">HARBOUR RAILWAY · M1 PROTOTYPE</p><h1>Harbour to Hill Gardens</h1><p>Close the doors, release the brake and apply power. Stop at the Hill Gardens marker, then open the doors.</p><button id="start">Enter cab <span>→</span></button><small>Keyboard or on-screen controls · ${(serviceLength / 1000).toFixed(2)} km</small></div></div>
</main>`;
const sim = createSimulation(route, train, scenario);
sim.dispatch({ type: 'pause' });
let previous = sim.state;
let assist = false;
let started = false;
let last = performance.now();
let frames: number[] = [];
let ticks = 0;
const errors: string[] = [];
const boot = performance.now();
const command = (cmd: DriverCommand) => { sim.dispatch(cmd); previous = sim.state; };
const runner = createFixedStepRunner(sim, () => {
    previous = sim.state;
    if (assist)
        for (const input of fullServiceReplay)
            if (input.tick === sim.state.tick)
                sim.dispatch(input.command);
});
const world = createWorld(document.querySelector<HTMLCanvasElement>('#world')!);
const byId = (id: string) => document.getElementById(id)!;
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
    if (name === 'emergency') {
        command({ type: 'setPower', notch: 0 });
        command({ type: 'setBrake', notch: train.maxBrakeNotch });
    }
    if (name === 'doors')
        command({ type: 'toggleDoors' });
}
function pause() { command({ type: 'pause' }); runner.reset(); last = performance.now(); renderUi(); }
function resume() { started = true; command({ type: 'resume' }); runner.reset(); last = performance.now(); renderUi(); }
function reset() { assist = false; sim.reset(); sim.dispatch({ type: 'pause' }); previous = sim.state; runner.reset(); last = performance.now(); started = false; frames = []; ticks = 0; renderUi(); world.render(sim.state.positionMeters); }
function renderUi() {
    const s = sim.state;
    const values = instrumentValues(s, destination.stopPositionMeters);
    for (const [id, value] of Object.entries(values))
        byId(id).textContent = value;
    byId('progress').style.width = `${Math.max(0, Math.min(100, (s.positionMeters - scenario.startPositionMeters) / serviceLength * 100))}%`;
    byId('pause').innerHTML = `${s.paused ? 'Resume' : 'Pause'} <kbd>Space</kbd>`;
    byId('overlay').classList.toggle('hidden', started && !s.paused);
    if (started) {
        byId('start').innerHTML = 'Resume service <span>→</span>';
        document.querySelector('h1')!.innerHTML = 'Service paused.';
        document.querySelector('.intro > p:not(.eyebrow)')!.textContent = 'Your train is held. Resume when you are ready.';
    }
    else {
        byId('start').innerHTML = 'Enter cab <span>→</span>';
        document.querySelector('h1')!.innerHTML = 'Harbour to Hill Gardens';
        document.querySelector('.intro > p:not(.eyebrow)')!.innerHTML = 'Close the doors, release the brake and apply power. Stop at the Hill Gardens marker, then open the doors.';
    }
    byId('status').textContent = s.phase === 'completed' ? 'Service complete. Welcome to Hill Gardens. Reset to drive again.' : s.phase === 'arrived' ? 'At Hill Gardens. Open doors and allow passengers to alight.' : s.doorsOpen ? 'Doors open · traction interlocked. Close doors to depart.' : s.paused ? 'Service paused.' : s.brakeNotch > 0 ? 'Braking · power handle is interlocked with the brake.' : s.positionMeters > destination.stopPositionMeters + 5 ? 'Stop marker passed · this service cannot reverse. Reset to try again.' : s.speedMps > .1 ? (s.powerNotch > 0 ? 'Under power · watch your speed and prepare to coast.' : 'Coasting · allow room to brake for Hill Gardens.') : 'Doors closed · ready to drive.';
}
byId('start').addEventListener('click', resume);
byId('pause').addEventListener('click', () => sim.state.paused ? resume() : pause());
byId('reset').addEventListener('click', reset);
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b => b.addEventListener('click', () => { action(b.dataset.action!); renderUi(); }));
const keys: Record<string, string> = { a: 'powerDown', d: 'powerUp', j: 'brakeDown', k: 'brakeUp', c: 'coast', e: 'emergency', o: 'doors' };
window.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey)
        return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        return;
    const key = e.key.toLowerCase();
    if (key === ' ') {
        e.preventDefault();
        sim.state.paused ? resume() : pause();
    }
    else if (key === 'r') {
        e.preventDefault();
        reset();
    }
    else if (keys[key]) {
        e.preventDefault();
        action(keys[key]);
        renderUi();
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
window.addEventListener('error', e => errors.push(e.message));
byId('assist').addEventListener('click', () => { reset(); assist = true; resume(); });
const startupMs = performance.now() - boot;
let firstFrameSinceNavigationMs: number | null = null;
let lastMetricsUpdate = 0;
const report = () => ({ backend: `WebGL ${world.engine.webGLVersion}`, snapshot: sim.state, frameCount: frames.length, p95Ms: [...frames].sort((a, b) => a - b)[Math.floor(frames.length * .95)] ?? 0, ticks, sceneInitializationMs: startupMs, firstFrameSinceNavigationMs, meshes: world.scene.meshes.length, errors, assets: 'Procedural meshes only; no external assets' });
byId('report').addEventListener('click', () => navigator.clipboard?.writeText(JSON.stringify(report(), null, 2)));
Object.defineProperty(window, 'mtrDebug', { value: Object.freeze({ snapshot: () => sim.state, report }), writable: false });
world.engine.runRenderLoop(() => {
    const now = performance.now();
    const delta = (now - last) / 1000;
    last = now;
    if (delta > .25 && started)
        pause();
    if (!document.hidden) {
        if (delta < .25) {
            frames.push(delta * 1000);
            if (frames.length > 3600)
                frames.shift();
        }
        ticks += runner.advance(delta);
        const s = sim.state;
        world.render(previous.positionMeters + (s.positionMeters - previous.positionMeters) * runner.interpolationAlpha);
        firstFrameSinceNavigationMs ??= performance.now();
        renderUi();
        if (now - lastMetricsUpdate > 250) {
            byId('metrics').textContent = JSON.stringify(report(), null, 2);
            lastMetricsUpdate = now;
        }
    }
});
renderUi();
