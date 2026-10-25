import './library.css';
import { CONTENT_LIBRARY_URL, resolveLibraryLaunch, type ContentLibrary } from '../content/library';
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
export function renderLibrary(root: HTMLElement, catalog: ContentLibrary) {
    let selected = catalog.launches.find(launch => launch.id === catalog.defaultLaunchId) ?? catalog.launches[0];
    const paint = () => {
        const routeTitle = (id: string) => catalog.routes.find(route => route.id === id)?.title ?? id;
        const shortTitle = (id: string) => routeTitle(id).split(' · ')[0];
        const presentation = (id: string) => catalog.routes.find(route => route.id === id)?.presentation;
        const theme = (id: string) => presentation(id)?.theme ?? (id.startsWith('nyc-f') ? 'nyc' : id.includes('tsuen') ? 'tsuen' : 'island');
        const remasterNote = (id: string) => presentation(id)?.remasterNote ?? (id === 'island-line-remastered' ? '390–870 m remastered · rest original' : '');
        const routeClass = selected ? theme(selected.routeId) : 'island';
        const previews: Record<string, { image: string; caption: string }> = {
            'island-line': { image: '/content/ui/library-island-original.png', caption: 'SHEUNG WAN · ORIGINAL PREVIEW' },
            'island-line-remastered': { image: '/content/ui/library-island.png', caption: 'SHEUNG WAN · REMASTERED PREVIEW' },
            'nyc-f': { image: '/content/ui/library-nyc-f.png', caption: 'CONEY ISLAND · ORIGINAL IN-GAME PREVIEW' },
            'tsuen-wan': { image: '/content/ui/library-tsuen.png', caption: 'TSUEN WAN · IN-GAME PREVIEW' },
        };
        const routeImage = (id: string) => presentation(id)?.previewImage ?? previews[id]?.image ?? '';
        const previewCaption = (id: string) => presentation(id)?.previewCaption ?? previews[id]?.caption ?? '';
        const routeCount = new Set(catalog.launches.map(launch => launch.routeId)).size;
        root.innerHTML = `<main class="rail-library ${routeClass}">
      <div class="library-backdrop" style="background-image:url('${selected ? routeImage(selected.routeId) : ''}')" aria-hidden="true">
      </div>
      <header class="library-header">
      <a href="/" aria-label="Railway simulator home">MTR<span>SIM</span>
      </a>
      <span class="library-header-section">SELECT SERVICE</span>
      <span class="library-header-note">RAILWAY SIMULATOR</span>
      </header>
      <div class="library-layout">
      <section class="library-services" aria-labelledby="library-heading">
      <div class="library-section-heading">
      <h1 id="library-heading">Take the driving seat.</h1>
      <span>${String(routeCount).padStart(2, '0')} ROUTES</span>
      </div>
      <div class="library-service-list">${catalog.launches.filter((launch, index, list) => list.findIndex(item => item.routeId === launch.routeId) === index).map((launch, index) => `<button class="library-service ${theme(launch.routeId)}${remasterNote(launch.routeId) ? ' library-remastered-service' : ''}${selected?.routeId === launch.routeId ? ' selected' : ''}" data-launch="${escapeHtml(launch.id)}" aria-pressed="${selected?.routeId === launch.routeId}">
      <div class="library-card-image" style="background-image:url('${routeImage(launch.routeId)}')">
      <span class="service-number">${String(index + 1).padStart(2, '0')}</span>
      <span class="library-card-selected">${selected?.routeId === launch.routeId ? 'SELECTED' : 'SELECT ROUTE'}</span>
      </div>
      <div class="library-card-label">
      <strong>${escapeHtml(shortTitle(launch.routeId))}</strong>
      ${remasterNote(launch.routeId) ? `<em class="library-card-remaster-note">${escapeHtml(remasterNote(launch.routeId))}</em>` : ''}
      <small>${escapeHtml((launch.stops ?? []).filter((_, i, list) => i === 0 || i === list.length - 1).join(' → '))}</small>
      <span>${catalog.launches.filter(item => item.routeId === launch.routeId).length} ${catalog.launches.filter(item => item.routeId === launch.routeId).length === 1 ? 'TRAIN' : 'TRAINS'} <b aria-hidden="true">→</b>
      </span>
      </div>
      </button>`).join('')}</div>
      <details class="library-inventory">
      <summary>Other routes and trains</summary>
      <p>Only prepared services can be driven.</p>${[...catalog.routes, ...catalog.trains].filter(item => item.availability === 'unsupported').map(item => `<div>
      <strong>${escapeHtml(item.title)}</strong>
      <p>${escapeHtml(item.reason ?? 'This content is not available to drive yet.')}</p>
      </div>`).join('') || '<p>All prepared content is listed above.</p>'}</details>
      </section>
      <section class="library-briefing" aria-labelledby="briefing-heading">${selected ? `<div class="library-route-heading">
      <p class="library-kicker">YOUR NEXT SERVICE</p>
      <h2 id="briefing-heading">${escapeHtml(shortTitle(selected.routeId))}</h2>
      ${previewCaption(selected.routeId) ? `<p class="library-preview-note">${escapeHtml(previewCaption(selected.routeId))}</p>` : ''}
      <p class="library-destination">${escapeHtml((selected.stops ?? []).filter((_, i, list) => i === 0 || i === list.length - 1).join(' → '))}</p>
      </div>
      <div class="library-service-panel">
      <div class="library-service-meta">
      <span class="library-badge">${escapeHtml(presentation(selected.routeId)?.badge ?? (selected.routeId === 'island-line-remastered' ? 'Partial remaster · 390–870 m' : 'Original'))}</span>
      <span class="library-extent">${selected.distanceMeters !== undefined ? `${(selected.distanceMeters / 1000).toFixed(2)} KM` : ''}${selected.durationSeconds !== undefined ? ` / ${Math.ceil(selected.durationSeconds / 60)} MIN` : ''}</span>
      </div>${selected.stops?.length ? `<ol class="library-stops">${selected.stops.map(stop => `<li>${escapeHtml(stop)}</li>`).join('')}</ol>` : ''}<div class="library-configuration">
      <div>
      <label for="library-train">YOUR TRAIN</label>
      <select id="library-train">${catalog.launches.filter(launch => launch.routeId === selected.routeId).map(launch => `<option value="${escapeHtml(launch.id)}" ${launch.id === selected.id ? 'selected' : ''}>${escapeHtml(catalog.trains.find(train => train.id === launch.trainId)?.title ?? launch.trainId)}</option>`).join('')}</select>
      </div>
      </div>
      ${selected.notes ? `<p class="library-availability">${escapeHtml(selected.notes)}</p>` : ''}
      <details class="library-inventory">
        <summary>Compatibility notes</summary>
        <p>${escapeHtml(selected.description)}</p>
      </details>
      <details class="library-guidance">
        <summary>First time driving?</summary>
        <p>Wait for boarding. Close doors with O, select Coast with C, then add power with D. Brake early with K. The cab includes a full controls guide.</p>
      </details>
      <button class="library-start" id="library-start">Prepare this service <span aria-hidden="true">→</span>
      </button>
      <p class="library-footnote">STARTS PAUSED · CONTROLS GUIDE IN CAB</p>
      </div>` : `<h2>No services available</h2>
      <p>Prepare the local content, then reload the library.</p>`}
      </section>
      </div>
      <footer class="library-footer">
        <span>LOCAL CONTENT LIBRARY</span>
        <span>SELECT A ROUTE · CHOOSE YOUR TRAIN · DRIVE</span>
      </footer>
      </main>`;
        root.querySelectorAll<HTMLButtonElement>('[data-launch]').forEach(button => button.addEventListener('click', () => { selected = catalog.launches.find(launch => launch.id === button.dataset.launch)!; paint(); root.querySelector<HTMLButtonElement>(`[data-launch="${catalog.launches.find(item => item.routeId === selected.routeId)!.id}"]`)?.focus(); }));
        root.querySelector<HTMLSelectElement>('#library-train')?.addEventListener('change', event => { selected = catalog.launches.find(launch => launch.id === (event.target as HTMLSelectElement).value)!; paint(); root.querySelector<HTMLElement>('#library-train')?.focus(); });
        root.querySelector('#library-start')?.addEventListener('click', () => { const launch = resolveLibraryLaunch(catalog, selected.id); location.assign(`?service=${encodeURIComponent(launch.id)}`); });
    };
    paint();
}
async function bootLibrary() {
    const root = document.querySelector<HTMLElement>('#app')!;
    root.innerHTML = `<main class="rail-library">
      <p role="status">Opening the service library…</p>
      </main>`;
    try {
        const response = await fetch(CONTENT_LIBRARY_URL);
        if (!response.ok)
            throw new Error('The service library could not be loaded.');
        const catalog = await response.json() as ContentLibrary;
        if (catalog.schemaVersion !== 1)
            throw new Error('The service library needs an update.');
        renderLibrary(root, catalog);
    }
    catch (error) {
        root.innerHTML = `<main class="rail-library">
      <h1>Library unavailable</h1>
      <p role="alert">${escapeHtml(error instanceof Error ? error.message : 'Unable to open the library.')}</p>
      <button onclick="location.reload()">Try again</button>
      </main>`;
    }
}
void bootLibrary();
