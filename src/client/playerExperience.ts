import './playerExperience.css';
export interface PlayerSettings { volume: number; quality: 'low' | 'high' }
export interface PlayerUpdate { paused: boolean; phase?: string; timeSeconds?: number; servedStops?: number; totalStops?: number }
export interface PlayerResults { timeSeconds?: number; servedStops?: number; totalStops?: number; title?: string }
export interface PlayerExperienceOptions {
  root?: HTMLElement; serviceName: string; trainName: string;
  setPaused(paused: boolean): boolean | void | Promise<boolean | void>;
  setVolume(volume: number): void; setQuality(quality: 'low' | 'high'): void;
  replay(): void | Promise<void>; returnToLibrary(): void;
}
const defaults: PlayerSettings = { volume: .7, quality: 'high' };
export function readPlayerSettings(): PlayerSettings {
  try { const saved = JSON.parse(localStorage.getItem('mtrsim.player.settings') ?? '{}'); return { volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume, quality: saved.quality === 'low' ? 'low' : 'high' }; } catch { return { ...defaults }; }
}
export function mountPlayerExperience(options: PlayerExperienceOptions) {
  const host = options.root ?? document.querySelector<HTMLElement>('main')!;
  host.classList.add('player-session');
  let settings = readPlayerSettings(), paused = true, mode: 'ready' | 'pause' | 'help' | 'settings' | 'results' | null = 'ready';
  const toolbar = document.createElement('nav'); toolbar.className = 'player-toolbar'; toolbar.setAttribute('aria-label', 'Service menu');
  toolbar.innerHTML = '<button data-player="menu">Menu <kbd>Esc</kbd></button><button data-player="help">Controls</button>';
  const dialog = document.createElement('dialog'); dialog.className = 'player-dialog'; dialog.setAttribute('aria-labelledby', 'player-dialog-title');
  host.append(toolbar, dialog);
  let results: PlayerResults = {};
  let openedAt = 0, dialogEpoch = 0;
  const apply = () => { options.setVolume(settings.volume); options.setQuality(settings.quality); try { localStorage.setItem('mtrsim.player.settings', JSON.stringify(settings)); } catch { /* Settings remain usable without browser storage. */ } };
  apply();
  const heading = (text: string) => { const h = document.createElement('h2'); h.id = 'player-dialog-title'; h.textContent = text; return h; };
  const button = (text: string, action: () => void, primary = false) => { const b = document.createElement('button'); b.textContent = text; if (primary) b.className = 'player-primary'; b.addEventListener('click', action); return b; };
  const paragraph = (text: string) => { const p = document.createElement('p'); p.textContent = text; return p; };
  const resume = async () => { const intent = dialogEpoch; try { const resumed = await options.setPaused(false); if (resumed === false || intent !== dialogEpoch) return; paused = false; mode = null; dialog.close(); } catch { dialog.append(paragraph('Sound could not start. Try resuming again.')); } };
  const show = (next: typeof mode) => {
    dialogEpoch++; mode = next; dialog.replaceChildren();
    const kicker = document.createElement('small'); kicker.textContent = options.serviceName; dialog.append(kicker);
    if (next === 'ready') {
      dialog.append(heading('Your cab is ready'), paragraph(options.trainName), paragraph('Wait for boarding, close the doors with O, select Coast with C to release the brake, then add power with D. Brake early with K as you approach the next station.'), paragraph('Watch the service message for departure permission. You can pause at any time with Esc.'), button('Begin service', () => void resume(), true), button('View driving controls', () => show('help')));
    } else if (next === 'help') {
      dialog.append(heading('Driving controls'));
      const list = document.createElement('dl');
      for (const [keys, task] of [['A / D', 'Decrease / increase power'], ['J / K', 'Release / increase brake'], ['C', 'Coast'], ['O', 'Open / close doors'], ['H', 'Horn'], ['E', 'Emergency brake'], ['Q', 'Reset safety'], ['Space', 'Pause / resume'], ['Esc', 'Open service menu']]) { const dt = document.createElement('dt'); dt.textContent = keys; const dd = document.createElement('dd'); dd.textContent = task; list.append(dt, dd); }
      dialog.append(list, paragraph('On-screen cab controls are also available. Painted cab switches may be decorative.'), button('Back to menu', () => show('pause')));
    } else if (next === 'settings') {
      dialog.append(heading('Sound & display'));
      const label = document.createElement('label'); label.textContent = 'Sound volume'; const range = document.createElement('input'); range.type = 'range'; range.min = '0'; range.max = '1'; range.step = '.05'; range.value = String(settings.volume); range.addEventListener('input', () => { settings.volume = Number(range.value); apply(); }); label.append(range);
      const quality = document.createElement('label'); quality.textContent = 'Display quality'; const select = document.createElement('select'); select.innerHTML = '<option value="high">High</option><option value="low">Low · smoother on slower devices</option>'; select.value = settings.quality; select.addEventListener('change', () => { settings.quality = select.value as PlayerSettings['quality']; apply(); }); quality.append(select);
      dialog.append(label, quality, button('Reset settings', () => { settings = { ...defaults }; apply(); show('settings'); }), button('Back to menu', () => show('pause')));
    } else if (next === 'results') {
      dialog.append(heading(results.title ?? 'Service complete'), paragraph(`${results.servedStops ?? 0} of ${results.totalStops ?? 0} stops served`));
      if (results.timeSeconds !== undefined) dialog.append(paragraph(`Service time ${Math.floor(results.timeSeconds / 60)}:${String(Math.floor(results.timeSeconds % 60)).padStart(2, '0')}`));
      dialog.append(button('Drive this service again', () => { void options.replay(); show('ready'); }, true), button('Choose another service', options.returnToLibrary));
    } else {
      dialog.append(heading('Service paused'), paragraph(options.trainName), button('Resume service', () => void resume(), true), button('Driving controls', () => show('help')), button('Sound & display', () => show('settings')), button('Restart service', () => { void options.replay(); show('ready'); }), button('Return to library', options.returnToLibrary));
    }
    if (!dialog.open) { openedAt = performance.now(); dialog.showModal(); }
  };
  const openMenu = async (next: 'pause' | 'help') => { await options.setPaused(true); paused = true; show(next); };
  toolbar.querySelector('[data-player="menu"]')!.addEventListener('click', () => void openMenu('pause'));
  toolbar.querySelector('[data-player="help"]')!.addEventListener('click', () => void openMenu('help'));
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (performance.now() - openedAt < 250) return; if (mode === 'pause') void resume(); else show('pause'); });
  const key = (event: KeyboardEvent) => { if (event.key !== 'Escape' || dialog.open) return; event.preventDefault(); event.stopImmediatePropagation(); void openMenu('pause'); };
  window.addEventListener('keydown', key, true);
  show('ready');
  return {
    update(state: PlayerUpdate) { const wasPaused = paused; paused = state.paused; if (paused && !wasPaused && !dialog.open) show('pause'); if (!paused && wasPaused && mode === 'pause') { mode = null; dialog.close(); } toolbar.querySelector('[data-player="menu"]')!.setAttribute('aria-label', paused ? 'Open paused service menu' : 'Pause and open service menu'); },
    showResults(summary: PlayerResults) { results = summary; void options.setPaused(true); show('results'); },
    dispose() { dialog.close(); dialog.remove(); toolbar.remove(); host.classList.remove('player-session'); window.removeEventListener('keydown', key, true); },
  };
}
