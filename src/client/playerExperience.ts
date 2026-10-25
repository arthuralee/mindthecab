import './playerExperience.css';
import {mountGameFrame} from './gameFrame';

export interface PlayerSettings {
  volume: number;
  quality: 'low' | 'high';
}
export interface PlayerUpdate {
  /** A deliberate paused reference view remains visible without opening the pause menu. */
  inspecting?: boolean;
  paused: boolean;
  phase?: string;
  timeSeconds?: number;
  servedStops?: number;
  totalStops?: number;
}
export interface PlayerResults {
  timeSeconds?: number;
  servedStops?: number;
  totalStops?: number;
  title?: string;
}
export interface PlayerExperienceOptions {
  root?: HTMLElement;
  serviceName: string;
  trainName: string;
  routeId?: string;
  setPaused(paused: boolean): boolean | void | Promise<boolean | void>;
  getResumeError?(): string | undefined;
  setVolume(volume: number): void;
  setQuality(quality: 'low' | 'high'): void;
  replay(): void | Promise<void>;
  returnToLibrary(): void;
}

const defaults: PlayerSettings = { volume: .7, quality: 'high' };
const settingsKey = 'mindthecab.player.settings';
// Read the previous name once so a rename does not discard existing choices.
const legacySettingsKey = 'mtrsim.player.settings';

export function readPlayerSettings(): PlayerSettings {
  try {
    const current = localStorage.getItem(settingsKey);
    const legacy = current === null ? localStorage.getItem(legacySettingsKey) : null;
    const saved = JSON.parse(current ?? legacy ?? '{}');
    const settings: PlayerSettings = {
      volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume)
        ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume,
      quality: saved.quality === 'low' ? 'low' : 'high',
    };
    if (legacy !== null) {
      try {
        localStorage.setItem(settingsKey, JSON.stringify(settings));
        localStorage.removeItem(legacySettingsKey);
      } catch {
        // Keep the restored choices even when storage cannot be updated.
      }
    }
    return settings;
  } catch {
    return { ...defaults };
  }
}

export function mountPlayerExperience(options: PlayerExperienceOptions) {
  const host = options.root ?? document.querySelector<HTMLElement>('main')!;
  const previousTabIndex = host.getAttribute('tabindex');
  host.tabIndex = -1;
  host.classList.add('player-session');
  const disposeGameFrame=mountGameFrame(host);
  const previousRoute = host.dataset.route;
  if (options.routeId) host.dataset.route = options.routeId;

  // Reuse the live instruments and command buttons; simulation bindings keep their IDs.
  const hud = document.createElement('header');
  hud.className = 'player-hud';
  hud.setAttribute('aria-label', 'Service status');
  const objective = host.querySelector<HTMLElement>('.objective')!;
  const instruments = host.querySelector<HTMLElement>('.instruments')!;
  const readouts = instruments.querySelector<HTMLElement>('.readouts')!;
  const controls = host.querySelector<HTMLElement>('.controls')!;
  const driving = document.createElement('footer');
  driving.className = 'player-driving';
  driving.setAttribute('aria-label', 'Train controls and state');
  const diagnostics = ['schedule', 'signal'].map(id => host.querySelector<HTMLElement>(`#${id}`))
    .filter((element): element is HTMLElement => element !== null);
  const routeMarkers = host.querySelector<HTMLElement>('#route-markers');
  const instrumentRail = document.createElement('aside');
  instrumentRail.className = 'player-instrument-rail';
  instrumentRail.setAttribute('aria-label', 'Speed and route markers');
  const originalPositions = [objective, instruments, controls, readouts, ...diagnostics, ...(routeMarkers ? [routeMarkers] : [])].map(element => ({
    element, parent: element.parentNode!, next: element.nextSibling,
  }));
  hud.append(objective);
  instruments.classList.add('player-speed');
  instrumentRail.append(instruments);
  if (routeMarkers) instrumentRail.append(routeMarkers);
  driving.append(controls, readouts);
  host.append(hud, instrumentRail, driving);
  const developer = controls.querySelector('.dev')!;
  const developerSummary = controls.querySelector('summary')!;
  const previousSummaryText = developerSummary.textContent;
  developerSummary.textContent = 'Dev';
  developerSummary.setAttribute('aria-label', 'Developer tools');
  developerSummary.title = 'Developer tools and diagnostics';
  for (const diagnostic of diagnostics) developer.prepend(diagnostic);

  let settings = readPlayerSettings();
  let paused = true;
  type MenuMode = 'ready' | 'pause' | 'help' | 'settings' | 'results' | null;
  let mode: MenuMode = 'ready';
  let parentMenu: 'ready' | 'pause' = 'ready';
  const focusedItems = new Map<MenuMode, string>();
  const toolbar = document.createElement('nav');
  toolbar.className = 'player-toolbar';
  toolbar.setAttribute('aria-label', 'Service menu');
  toolbar.innerHTML = '<button data-player="menu">Menu <kbd>Esc</kbd></button><button data-player="help">Controls</button>';
  const dialog = document.createElement('dialog');
  dialog.className = 'player-dialog';
  dialog.setAttribute('aria-labelledby', 'player-dialog-title');
  host.append(toolbar, dialog);
  let results: PlayerResults = {};
  let dialogEpoch = 0;
  let preparing=false;

  function apply() {
    options.setVolume(settings.volume);
    options.setQuality(settings.quality);
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch {
      // Settings remain usable without browser storage.
    }
  }
  apply();

  function heading(text: string) {
    const element = document.createElement('h2');
    element.id = 'player-dialog-title';
    element.textContent = text;
    return element;
  }
  function button(text: string, action: () => void, primary = false) {
    const element = document.createElement('button');
    element.textContent = text;
    element.dataset.menuItem = text;
    if (primary) element.className = 'player-primary';
    element.addEventListener('click', action);
    return element;
  }
  function menuItems() {
    return [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
      .filter(element => element.getClientRects().length > 0);
  }
  function closeMenu() {
    dialog.close();
    host.focus({ preventScroll: true });
  }
  function submenu(next: 'help' | 'settings') {
    parentMenu = mode === 'ready' ? 'ready' : 'pause';
    show(next);
  }
  function back() {
    if (mode === 'help' || mode === 'settings') show(parentMenu, true);
    else if (mode === 'pause') void resume();
  }
  function paragraph(text: string) {
    const element = document.createElement('p');
    element.textContent = text;
    return element;
  }
  async function resume() {
    if(preparing)return;
    preparing=true;
    const intent = dialogEpoch;
    const buttons=[...dialog.querySelectorAll('button')];
    for(const item of buttons)item.disabled=true;
    const primary=dialog.querySelector<HTMLButtonElement>('.player-primary');
    const previousLabel=primary?.textContent;
    if(primary)primary.textContent='Loading…';
    dialog.setAttribute('aria-busy','true');
    dialog.querySelector('[data-player-status]')?.remove();
    const status=paragraph('Loading sound. Simulation paused.');
    status.dataset.playerStatus='';status.setAttribute('role','status');dialog.append(status);
    try {
      const resumed = await options.setPaused(false);
      if(intent!==dialogEpoch)return;
      if(resumed===false)throw new Error(options.getResumeError?.()||'Could not start. Try again.');
      paused = false;
      mode = null;
      closeMenu();
    } catch(error) {
      if(intent===dialogEpoch){status.textContent=String(error);status.setAttribute('role','alert');if(primary)primary.textContent='Retry';}
    } finally {
      preparing=false;dialog.removeAttribute('aria-busy');
      for(const item of buttons)item.disabled=false;
      if(intent===dialogEpoch&&status.getAttribute('role')!=='alert'){status.remove();if(primary)primary.textContent=previousLabel??'Resume';}
      if (intent === dialogEpoch && dialog.open) primary?.focus();
    }
  }

  function show(next: MenuMode, restoreFocus = false) {
    const active = document.activeElement as HTMLElement | null;
    if (active && dialog.contains(active) && active.dataset.menuItem) focusedItems.set(mode, active.dataset.menuItem);
    dialogEpoch++;
    mode = next;
    dialog.replaceChildren();
    const kicker = document.createElement('small');
    kicker.textContent = options.serviceName;
    dialog.append(kicker);
    if (next === 'ready') {
      dialog.append(
        heading('Start'),
        paragraph(options.trainName),
        paragraph('Watch the departure message. Close the doors with O, release the brake with C, then add power with D.'),
        button('Play', () => void resume(), true),
        button('Controls', () => submenu('help')),
        button('Settings', () => submenu('settings')),
        button('Routes', options.returnToLibrary),
      );
    } else if (next === 'help') {
      dialog.append(heading('Controls'));
      const list = document.createElement('dl');
      const commands = [
        ['A / D', 'Decrease / increase power'],
        ['J / K', 'Release / increase brake'],
        ['C', 'Coast'], ['O', 'Open / close doors'], ['H', 'Horn'],
        ['E', 'Emergency brake'], ['Q', 'Reset safety'],
        ['Space', 'Pause / resume'], ['Esc', 'Open service menu'],
      ];
      for (const [keys, task] of commands) {
        const term = document.createElement('dt');
        term.textContent = keys;
        const description = document.createElement('dd');
        description.textContent = task;
        list.append(term, description);
      }
      dialog.append(
        list,
        paragraph('On-screen cab controls are also available. Painted cab switches may be decorative.'),
        button('Back', back),
      );
    } else if (next === 'settings') {
      dialog.append(heading('Settings'));
      const label = document.createElement('label');
      label.textContent = 'Volume';
      const range = document.createElement('input');
      range.type = 'range';
      range.dataset.menuItem = 'volume';
      range.min = '0'; range.max = '1'; range.step = '.05';
      range.value = String(settings.volume);
      range.addEventListener('input', () => {
        settings.volume = Number(range.value);
        apply();
      });
      label.append(range);
      const quality = document.createElement('label');
      quality.textContent = 'Quality';
      const select = document.createElement('select');
      select.dataset.menuItem = 'quality';
      select.innerHTML = '<option value="high">High</option><option value="low">Low</option>';
      select.value = settings.quality;
      select.addEventListener('change', () => {
        settings.quality = select.value as PlayerSettings['quality'];
        apply();
      });
      quality.append(select);
      dialog.append(
        label, quality,
        button('Reset', () => { settings = { ...defaults }; apply(); show('settings', true); }),
        button('Back', back),
      );
    } else if (next === 'results') {
      dialog.append(
        heading(results.title ?? 'Service complete'),
        paragraph(`${results.servedStops ?? 0} of ${results.totalStops ?? 0} stops served`),
      );
      if (results.timeSeconds !== undefined) {
        const minutes = Math.floor(results.timeSeconds / 60);
        const seconds = String(Math.floor(results.timeSeconds % 60)).padStart(2, '0');
        dialog.append(paragraph(`Service time ${minutes}:${seconds}`));
      }
      dialog.append(
        button('Restart', () => { void options.replay(); show('ready'); }, true),
        button('Routes', options.returnToLibrary),
      );
    } else {
      dialog.append(
        heading('Paused'), paragraph(options.trainName),
        button('Resume', () => void resume(), true),
        button('Controls', () => submenu('help')),
        button('Settings', () => submenu('settings')),
        button('Restart', () => { void options.replay(); show('ready'); }),
        button('Routes', options.returnToLibrary),
      );
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    const items = menuItems();
    const remembered = restoreFocus && focusedItems.get(next);
    (items.find(item => item.dataset.menuItem === remembered) ?? items[0])?.focus();
  }

  async function openMenu(next: 'pause' | 'help') {
    if(preparing)return;
    await options.setPaused(true);
    paused = true;
    if (next === 'help') {
      parentMenu = 'pause';
      focusedItems.set('pause', 'Controls');
    }
    show(next);
  }
  toolbar.querySelector('[data-player="menu"]')!.addEventListener('click', () => void openMenu('pause'));
  toolbar.querySelector('[data-player="help"]')!.addEventListener('click', () => void openMenu('help'));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if(preparing)return;
    back();
  });
  const key = (event: KeyboardEvent) => {
    if (dialog.open) {
      // Menu actions must never reach the train's global driving shortcuts.
      event.stopImmediatePropagation();
      if (preparing) { event.preventDefault(); return; }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!event.repeat) back();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); return; }
      const items = menuItems();
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === 'Tab') {
        event.preventDefault();
        const next = index < 0 ? (event.shiftKey ? items.length - 1 : 0)
          : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
        items[next]?.focus();
        return;
      }
      // Keep native arrow, Home/End and Enter behavior for form controls.
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
          : index < 0 ? 0 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        items[next]?.focus();
      }
      return;
    }
    if (event.key !== 'Escape' || event.repeat) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void openMenu('pause');
  };
  // Handle modal keys after the focused control so native sliders/dropdowns work.
  dialog.addEventListener('keydown', key);
  const windowKey = (event: KeyboardEvent) => {
    if (!dialog.open || preparing) key(event);
  };
  window.addEventListener('keydown', windowKey, true);
  show('ready');

  return {
    update(state: PlayerUpdate) {
      const wasPaused = paused;
      paused = state.paused;
      if (paused && !wasPaused && !dialog.open && !state.inspecting) show('pause');
      if (!paused && wasPaused && mode === 'pause') {
        mode = null;
        closeMenu();
      }
      toolbar.querySelector('[data-player="menu"]')!.setAttribute(
        'aria-label', paused ? 'Open paused service menu' : 'Pause and open service menu',
      );
    },
    showResults(summary: PlayerResults) {
      results = summary;
      void options.setPaused(true);
      show('results');
    },
    dispose() {
      disposeGameFrame();
      dialog.close();
      dialog.remove();
      toolbar.remove();
      for (const { element, parent, next } of [...originalPositions].reverse()) {
        parent.insertBefore(element, next?.parentNode === parent ? next : null);
      }
      developerSummary.textContent = previousSummaryText;
      developerSummary.removeAttribute('aria-label');
      developerSummary.removeAttribute('title');
      instruments.classList.remove('player-speed');
      instrumentRail.remove();
      hud.remove();
      driving.remove();
      if (previousRoute === undefined) delete host.dataset.route;
      else host.dataset.route = previousRoute;
      host.classList.remove('player-session');
      if (previousTabIndex === null) host.removeAttribute('tabindex');
      else host.setAttribute('tabindex', previousTabIndex);
      window.removeEventListener('keydown', windowKey, true);
    },
  };
}
