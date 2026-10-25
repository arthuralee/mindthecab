import {itemBaseFamily, libraryFamilies, selectLibraryRoute} from './libraryGroups';
import {libraryRouteLabel, libraryVariantLabel} from './libraryLabels';
import {availabilitySummary} from './libraryAvailability';
import './library.css';
import { CONTENT_LIBRARY_URL, resolveLibraryLaunch, withCompatibleRemasteredTrains, type ContentLibrary } from '../content/library';
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
export function renderLibrary(root: HTMLElement, catalog: ContentLibrary) {
    catalog = withCompatibleRemasteredTrains(catalog);
    let selected = catalog.launches.find(launch => launch.id === catalog.defaultLaunchId) ?? catalog.launches[0];
    const paint = () => {
        const shortTitle = (id: string) => {const route=catalog.routes.find(route=>route.id===id);return route?libraryRouteLabel(route):id;};
        const isExperimental = (id: string) => catalog.routes.find(route => route.id === id)?.availability === 'experimental';
        const presentation = (id: string) => catalog.routes.find(route => route.id === id)?.presentation;
        const theme = (id: string) => presentation(id)?.theme ?? (id.startsWith('nyc-f') ? 'nyc' : id.includes('tsuen') ? 'tsuen' : 'island');
                const routeClass = selected ? theme(selected.routeId) : 'island';
        const previews: Record<string, string> = {
            'island-line': '/content/routes/island-line/preview.png',
            'island-line-remastered': '/content/routes/island-line-remastered/preview.png',
            'nyc-f': '/content/routes/nyc-f/preview.png',
            'tsuen-wan': '/content/routes/tsuen-wan/preview.png',
        };
        const routeImage = (id: string) => presentation(id)?.previewImage ?? previews[id] ?? '';
        const families = libraryFamilies(catalog.routes);
        const selectedRoute = catalog.routes.find(route => route.id === selected?.routeId);
        const selectedFamily = families.find(family => family.id === (selectedRoute && itemBaseFamily(selectedRoute)));
        const playableFamilies = families.filter(family => family.items.some(route => catalog.launches.some(launch => launch.routeId === route.id)));
        const blockedRoutes = catalog.routes.filter(route => !catalog.launches.some(launch => launch.routeId === route.id));
        const pendingFamilies = families.filter(family => !playableFamilies.includes(family));
        const routeCount = playableFamilies.length;
        const badge = selected && presentation(selected.routeId)?.badge;
        const status = selected && isExperimental(selected.routeId) ? 'Experimental'
            : badge && /candidate/i.test(badge) ? (/partial/i.test(badge) ? 'Partial remaster · candidate' : 'Remaster candidate') : '';
        root.innerHTML = `<main class="rail-library ${routeClass}">
      <div class="library-backdrop" style="background-image:url('${selected ? routeImage(selected.routeId) : ''}')" aria-hidden="true">
      </div>
      <header class="library-header">
      <a href="/" aria-label="Mind The Cab home">Mind The <span>Cab</span>
      </a>
      </header>
      <div class="library-layout">
      <section class="library-services" aria-labelledby="library-heading">
      <div class="library-section-heading">
      <h1 id="library-heading">Routes</h1>
      <span>${String(routeCount).padStart(2, '0')} PLAYABLE · ${blockedRoutes.length} PENDING</span>
      </div>
      <div class="library-service-list">${playableFamilies.map(family => {
        const launch = selectLibraryRoute(catalog, family.items.map(item => item.id), selected)!;
        const active = selectedFamily?.id === family.id;
        return `<button class="library-service ${theme(launch.routeId)}${active ? ' selected' : ''}" data-family="${escapeHtml(family.id)}" aria-pressed="${active}">
        <div class="library-card-image" style="background-image:url('${routeImage(launch.routeId)}')"></div>
        <div class="library-card-label"><strong>${escapeHtml(family.title)}</strong><small>${family.items.length} service ${family.items.length === 1 ? 'variant' : 'variants'}</small></div></button>`;
      }).join('')}${pendingFamilies.map(family=>`<article class="library-service library-pending ${theme(family.items[0].id)}" aria-label="${escapeHtml(family.title)} — pending compatibility decision"><div class="library-card-label"><strong>${escapeHtml(family.title)}</strong><em class="library-card-remaster-note">${family.items.length} variants · Pending compatibility decision</em><details class="library-inventory"><summary>View pending variants</summary>${family.items.map(route=>`<div><strong>${escapeHtml(libraryRouteLabel(route))}</strong><p>${escapeHtml(availabilitySummary(route.reason))}</p>${route.reason?`<details><summary>Technical details</summary><p>${escapeHtml(route.reason)}</p></details>`:''}</div>`).join('')}</details></div></article>`).join('')}</div>
      <section class="library-inventory" aria-label="Train source inventory">
      <strong>Train families · ${libraryFamilies(catalog.trains).length}</strong>
      ${libraryFamilies(catalog.trains).map(family=>`<details><summary>${escapeHtml(family.title)} · ${family.items.length} configurations</summary>${family.items.map(train=>`<div><strong>${escapeHtml(train.title)} · ${train.availability==='unsupported'?'Pending':train.availability==='experimental'?'Experimental':'Prepared'}</strong>${train.reason?`<p>${escapeHtml(train.reason)}</p>`:''}</div>`).join('')}</details>`).join('')}
      </section>
      </section>
      <section class="library-briefing" aria-labelledby="briefing-heading">${selected ? `<div class="library-route-heading">
      <h2 id="briefing-heading">${escapeHtml(shortTitle(selected.routeId))}</h2>
      <p class="library-destination">${escapeHtml((selected.stops ?? []).filter((_, i, list) => i === 0 || i === list.length - 1).join(' → '))}</p>
      </div>
      <div class="library-service-panel">
      <div class="library-service-meta">
      <span class="library-badge">${status}</span>
      <span class="library-extent">${selected.distanceMeters !== undefined ? `${(selected.distanceMeters / 1000).toFixed(2)} KM` : ''}${selected.durationSeconds !== undefined ? ` / ${Math.ceil(selected.durationSeconds / 60)} MIN` : ''}</span>
      </div>${selected.stops?.length ? `<ol class="library-stops${selected.stops.length>4?' library-stops-many':''}"${selected.stops.length>4?' tabindex="0" aria-label="Route stops, scroll horizontally to view all"':''}>${selected.stops.map(stop => `<li>${escapeHtml(stop)}</li>`).join('')}</ol>${selected.stops.length>4?`<p class="library-stop-scroll-hint">${selected.stops.length} stops · Scroll to view all</p>`:''}` : ''}<div class="library-configuration">
      <div class="library-route-configuration">
      <label for="library-variant">ROUTE VARIANT</label>
      <select id="library-variant">${(selectedFamily?.items ?? []).map(route => `<option value="${escapeHtml(route.id)}" ${route.id === selected.routeId ? 'selected' : ''} ${catalog.launches.some(launch => launch.routeId === route.id) ? '' : 'disabled'}>${escapeHtml(libraryVariantLabel(route, libraryRouteLabel(route)))}${route.availability === 'unsupported' ? ' · Pending' : catalog.launches.some(launch => launch.routeId === route.id && launch.id.startsWith('bulk-')) ? ' · Experimental' : ''}</option>`).join('')}</select>
      </div><div class="library-train-configuration"><label for="library-train">TRAIN / CONFIGURATION</label>
      <select id="library-train">${libraryFamilies(catalog.trains.filter(train => catalog.launches.some(launch => launch.routeId === selected.routeId && launch.trainId === train.id))).map(family => `<optgroup label="${escapeHtml(family.title)}">${catalog.launches.filter(launch => launch.routeId === selected.routeId && family.items.some(train => train.id === launch.trainId)).map(launch => `<option value="${escapeHtml(launch.id)}" ${launch.id === selected.id ? 'selected' : ''}>${escapeHtml(libraryVariantLabel(catalog.trains.find(train => train.id === launch.trainId)!))}${catalog.trains.find(train => train.id === launch.trainId)?.availability === 'experimental' ? ' · Experimental' : ''}</option>`).join('')}</optgroup>`).join('')}</select>
      </div>
      </div>
      ${isExperimental(selected.routeId) && !selected.notes ? '<p class="library-availability">Some scenery and native train features are unavailable.</p>' : ''}
      <details class="library-inventory">
        <summary>Compatibility notes</summary>
        ${selected.notes ? `<p>${escapeHtml(selected.notes)}</p>` : ''}
        <p>${escapeHtml(selected.description)}</p>
      </details>
      <details class="library-guidance">
        <summary>Controls</summary>
        <p>Wait for boarding. Close doors with O, select Coast with C, then add power with D. Brake early with K.</p>
      </details>
      <button class="library-start" id="library-start">Prepare this service <span aria-hidden="true">→</span>
      </button>
      </div>` : `<h2>No services available</h2>
      <p>Prepare the local content, then reload the library.</p>`}
      </section>
      </div>
      </main>`;
        root.querySelectorAll<HTMLButtonElement>('[data-family]').forEach(button => button.addEventListener('click', () => {
          const family = families.find(family => family.id === button.dataset.family)!;
          selected = selectLibraryRoute(catalog, family.items.map(item => item.id), selected)!;
          const familyId = family.id; paint();
          [...root.querySelectorAll<HTMLButtonElement>('[data-family]')].find(button => button.dataset.family === familyId)?.focus();
        }));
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
