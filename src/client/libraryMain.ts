import {itemBaseFamily, itemEdition, libraryFamilies, selectLibraryRoute} from './libraryGroups';
import {libraryRouteLabel} from './libraryLabels';
import {availabilitySummary} from './libraryAvailability';
import './library.css';
import { CONTENT_LIBRARY_URL, resolveLibraryLaunch, type ContentLibrary } from '../content/library';
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
export function renderLibrary(root: HTMLElement, catalog: ContentLibrary) {
    let selected = catalog.launches.find(launch => launch.id === catalog.defaultLaunchId) ?? catalog.launches[0];
    const paint = () => {
        const shortTitle = (id: string) => {const route=catalog.routes.find(route=>route.id===id);return route?libraryRouteLabel(route):id;};
        const isExperimental = (id: string) => catalog.routes.find(route => route.id === id)?.availability === 'experimental';
        const presentation = (id: string) => catalog.routes.find(route => route.id === id)?.presentation;
        const theme = (id: string) => presentation(id)?.theme ?? (id.startsWith('nyc-f') ? 'nyc' : id.includes('tsuen') ? 'tsuen' : 'island');
                const routeClass = selected ? theme(selected.routeId) : 'island';
        const previews: Record<string, { image: string; caption: string }> = {
            'island-line': { image: '/content/routes/island-line/preview.png', caption: 'SHEUNG WAN · ORIGINAL PREVIEW' },
            'island-line-remastered': { image: '/content/routes/island-line-remastered/preview.png', caption: 'SHEUNG WAN · REMASTERED PREVIEW' },
            'nyc-f': { image: '/content/routes/nyc-f/preview.png', caption: 'CONEY ISLAND · ORIGINAL IN-GAME PREVIEW' },
            'tsuen-wan': { image: '/content/routes/tsuen-wan/preview.png', caption: 'TSUEN WAN · IN-GAME PREVIEW' },
        };
        const routeImage = (id: string) => presentation(id)?.previewImage ?? previews[id]?.image ?? '';
        const previewCaption = (id: string) => presentation(id)?.previewCaption ?? previews[id]?.caption ?? '';
        const families = libraryFamilies(catalog.routes);
        const selectedRoute = catalog.routes.find(route => route.id === selected?.routeId);
        const selectedFamily = families.find(family => family.id === (selectedRoute && itemBaseFamily(selectedRoute)));
        const playableFamilies = families.filter(family => family.items.some(route => catalog.launches.some(launch => launch.routeId === route.id)));
        const editionRoutes = selectedFamily?.items.filter(route => itemEdition(route) === itemEdition(selectedRoute!)) ?? [];
        const editions = [...new Set(selectedFamily?.items.map(itemEdition))];
        const blockedRoutes = catalog.routes.filter(route => !catalog.launches.some(launch => launch.routeId === route.id));
        const pendingFamilies = families.filter(family => !playableFamilies.includes(family));
        const routeCount = playableFamilies.length;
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
      <span>${String(routeCount).padStart(2, '0')} PLAYABLE · ${blockedRoutes.length} PENDING</span>
      </div>
      <div class="library-service-list">${playableFamilies.map((family, index) => {
        const launch = selectLibraryRoute(catalog, family.items.map(item => item.id), selected)!;
        const active = selectedFamily?.id === family.id;
        return `<button class="library-service ${theme(launch.routeId)}${active ? ' selected' : ''}" data-family="${escapeHtml(family.id)}" aria-pressed="${active}">
        <div class="library-card-image" style="background-image:url('${routeImage(launch.routeId)}')"><span class="service-number">${String(index+1).padStart(2,'0')}</span></div>
        <div class="library-card-label"><strong>${escapeHtml(family.title)}</strong><small>${family.items.length} service ${family.items.length === 1 ? 'variant' : 'variants'} · ${[...new Set(family.items.map(itemEdition))].map(edition => edition === 'original' ? 'Original' : 'Remastered').join(' / ')}</small><span>${active ? 'SELECTED' : 'SELECT ROUTE'} <b aria-hidden="true">→</b></span></div></button>`;
      }).join('')}${pendingFamilies.map(family=>`<article class="library-service library-pending ${theme(family.items[0].id)}" aria-label="${escapeHtml(family.title)} — pending compatibility decision"><div class="library-card-label"><strong>${escapeHtml(family.title)}</strong><em class="library-card-remaster-note">${family.items.length} variants · Pending compatibility decision</em><details class="library-inventory"><summary>View pending variants</summary>${family.items.map(route=>`<div><strong>${escapeHtml(libraryRouteLabel(route))}</strong><p>${escapeHtml(availabilitySummary(route.reason))}</p>${route.reason?`<details><summary>Technical details</summary><p>${escapeHtml(route.reason)}</p></details>`:''}</div>`).join('')}</details><span>NOT READY TO DRIVE</span></div></article>`).join('')}</div>
      <section class="library-inventory" aria-label="Train source inventory">
      <strong>Train families · ${libraryFamilies(catalog.trains).length}</strong>
      <p>Choose a prepared train configuration in the service panel. Source configurations awaiting decisions remain visible here.</p>
      ${libraryFamilies(catalog.trains).map(family=>`<details><summary>${escapeHtml(family.title)} · ${family.items.length} configurations</summary>${family.items.map(train=>`<div><strong>${escapeHtml(train.title)} · ${train.availability==='unsupported'?'Pending':train.availability==='experimental'?'Experimental':'Prepared'}</strong><p>${escapeHtml(train.availability==='unsupported'?availabilitySummary(train.reason):train.sourcePath)}</p>${train.reason?`<p>${escapeHtml(train.reason)}</p>`:''}</div>`).join('')}</details>`).join('')}
      </section>
      </section>
      <section class="library-briefing" aria-labelledby="briefing-heading">${selected ? `<div class="library-route-heading">
      <p class="library-kicker">YOUR NEXT SERVICE</p>
      <h2 id="briefing-heading">${escapeHtml(shortTitle(selected.routeId))}</h2>
      ${previewCaption(selected.routeId) ? `<p class="library-preview-note">${escapeHtml(previewCaption(selected.routeId))}</p>` : ''}
      <p class="library-destination">${escapeHtml((selected.stops ?? []).filter((_, i, list) => i === 0 || i === list.length - 1).join(' → '))}</p>
      </div>
      <div class="library-service-panel">
      <div class="library-service-meta">
      <span class="library-badge">${escapeHtml(presentation(selected.routeId)?.badge ?? (selected.routeId === 'island-line-remastered' ? 'Remaster candidate' : isExperimental(selected.routeId) ? 'Experimental · full source route' : 'Original'))}</span>
      <span class="library-extent">${selected.distanceMeters !== undefined ? `${(selected.distanceMeters / 1000).toFixed(2)} KM` : ''}${selected.durationSeconds !== undefined ? ` / ${Math.ceil(selected.durationSeconds / 60)} MIN` : ''}</span>
      </div>${selected.stops?.length ? `<ol class="library-stops${selected.stops.length>4?' library-stops-many':''}"${selected.stops.length>4?' tabindex="0" aria-label="Route stops, scroll horizontally to view all"':''}>${selected.stops.map(stop => `<li>${escapeHtml(stop)}</li>`).join('')}</ol>${selected.stops.length>4?`<p class="library-stop-scroll-hint">${selected.stops.length} stops · Scroll to view all</p>`:''}` : ''}<div class="library-configuration">
      <div>
      <label for="library-edition">EDITION</label>
      <select id="library-edition">${editions.map(edition => `<option value="${edition}" ${edition === itemEdition(selectedRoute!) ? 'selected' : ''} ${selectedFamily!.items.some(route => itemEdition(route) === edition && catalog.launches.some(launch => launch.routeId === route.id)) ? '' : 'disabled'}>${edition === 'original' ? 'Original' : 'Remastered'}</option>`).join('')}</select>
      </div><div><label for="library-variant">SERVICE VARIANT</label>
      <select id="library-variant">${editionRoutes.map(route => `<option value="${escapeHtml(route.id)}" ${route.id === selected.routeId ? 'selected' : ''} ${catalog.launches.some(launch => launch.routeId === route.id) ? '' : 'disabled'}>${escapeHtml(libraryRouteLabel(route))}${route.availability === 'unsupported' ? ' · Pending' : catalog.launches.some(launch => launch.routeId === route.id && launch.id.startsWith('bulk-')) ? ' · Full source · Experimental' : ' · Prepared demo'}</option>`).join('')}</select>
      </div><div class="library-train-configuration"><label for="library-train">TRAIN / CONFIGURATION</label>
      <select id="library-train">${libraryFamilies(catalog.trains.filter(train => catalog.launches.some(launch => launch.routeId === selected.routeId && launch.trainId === train.id))).map(family => `<optgroup label="${escapeHtml(family.title)}">${catalog.launches.filter(launch => launch.routeId === selected.routeId && family.items.some(train => train.id === launch.trainId)).map(launch => `<option value="${escapeHtml(launch.id)}" ${launch.id === selected.id ? 'selected' : ''}>${escapeHtml(catalog.trains.find(train => train.id === launch.trainId)?.title ?? launch.trainId)}${catalog.trains.find(train => train.id === launch.trainId)?.availability === 'experimental' ? ' · Experimental' : ''}</option>`).join('')}</optgroup>`).join('')}</select>
      </div>
      </div>
      ${isExperimental(selected.routeId) && !selected.notes ? '<p class="library-availability">Full source route test drive. Some scenery and native train features are unavailable.</p>' : ''}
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
        root.querySelectorAll<HTMLButtonElement>('[data-family]').forEach(button => button.addEventListener('click', () => {
          const family = families.find(family => family.id === button.dataset.family)!;
          selected = selectLibraryRoute(catalog, family.items.map(item => item.id), selected)!;
          const familyId = family.id; paint();
          [...root.querySelectorAll<HTMLButtonElement>('[data-family]')].find(button => button.dataset.family === familyId)?.focus();
        }));
        root.querySelector<HTMLSelectElement>('#library-edition')?.addEventListener('change', event => {
          const edition = (event.target as HTMLSelectElement).value;
          selected = selectLibraryRoute(catalog, selectedFamily!.items.filter(item => itemEdition(item) === edition).map(item => item.id), selected)!;
          paint(); root.querySelector<HTMLElement>('#library-edition')?.focus();
        });
        root.querySelector<HTMLSelectElement>('#library-variant')?.addEventListener('change', event => {
          selected = selectLibraryRoute(catalog, [(event.target as HTMLSelectElement).value], selected)!;
          paint(); root.querySelector<HTMLElement>('#library-variant')?.focus();
        });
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
