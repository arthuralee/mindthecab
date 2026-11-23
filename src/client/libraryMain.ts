import {displayName,escapeHtml} from './displayNames';
import {itemBaseFamily, itemEdition, libraryFamilies, libraryTrainChoices, selectLibraryRoute} from './libraryGroups';
import {isShortenedTestRoute, libraryRouteLabel, libraryVariantLabel} from './libraryLabels';
import './library.css';
import { CONTENT_LIBRARY_URL, resolveLibraryLaunch, withCompatibleRemasteredTrains, type ContentLibrary } from '../content/library';
import { contentUrl, setContentVersions } from './contentTransport';
const selectionKey = 'mindthecab.library.selection';
export function renderLibrary(root: HTMLElement, catalog: ContentLibrary) {
    catalog = withCompatibleRemasteredTrains(catalog);
    let selected = catalog.launches.find(launch => launch.id === catalog.defaultLaunchId) ?? catalog.launches[0];
    try {
        const savedId = localStorage.getItem(selectionKey);
        if (savedId) selected = resolveLibraryLaunch(catalog, savedId);
    } catch {
        // Unavailable services and blocked storage retain the catalog default.
    }
    const paint = () => {
        if (selected) {
            try {
                localStorage.setItem(selectionKey, selected.id);
            } catch {
                // Selection still works when browser storage is unavailable.
            }
        }
        const shortTitle = (id: string) => {const route=catalog.routes.find(route=>route.id===id);return route?libraryRouteLabel(route):id;};
        const presentation = (id: string) => catalog.routes.find(route => route.id === id)?.presentation;
        const theme = (id: string) => presentation(id)?.theme ?? '';
        const routeClass = selected ? theme(selected.routeId) : '';
        const routeImage = (id: string) => { const logical = presentation(id)?.previewImage; return logical ? contentUrl(logical) : ''; };
        const playableRoutes = catalog.routes.filter(route => catalog.launches.some(launch => launch.routeId === route.id));
        const families = libraryFamilies(playableRoutes, catalog.launches.find(launch => launch.id === catalog.defaultLaunchId)?.routeId);
        const selectedRoute = catalog.routes.find(route => route.id === selected?.routeId);
        const selectedTrain = catalog.trains.find(train => train.id === selected?.trainId);
        const selectedFamily = families.find(family => family.id === (selectedRoute && itemBaseFamily(selectedRoute)));
        const routeOptions = (routes: typeof catalog.routes) => routes.map(route => `<option value="${escapeHtml(route.id)}" ${route.id === selected.routeId ? 'selected' : ''}>${escapeHtml(libraryRouteLabel(route))}${isShortenedTestRoute(route) ? ' · Shortened test route' : ''}</option>`).join('');
        const routeVariants = selectedFamily?.items ?? [];
        const originalRoutes = routeVariants.filter(route => itemEdition(route) === 'original');
        const remasteredRoutes = routeVariants.filter(route => itemEdition(route) === 'remastered');
        const variantOptions = originalRoutes.length && remasteredRoutes.length
            ? `<optgroup label="Original routes">${routeOptions(originalRoutes)}</optgroup><optgroup label="Remastered routes">${routeOptions(remasteredRoutes)}</optgroup>`
            : routeOptions(routeVariants);
        const trainChoices = selected ? libraryTrainChoices(catalog,selected.routeId) : [];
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
      </div>
      <div class="library-service-list">${families.map(family => {
        const launch = selectLibraryRoute(catalog, family.items.map(item => item.id), selected)!;
        const active = selectedFamily?.id === family.id;
        const variantCount = family.items.length;
        const city = family.items[0]?.presentation?.city;
        const shortened = isShortenedTestRoute(family.items.find(route => route.id === launch.routeId)!);
        return `<button class="library-service ${theme(launch.routeId)}${active ? ' selected' : ''}" data-family="${escapeHtml(family.id)}" aria-pressed="${active}">
        <div class="library-card-image" style="background-image:url('${routeImage(launch.routeId)}')"></div>
        <div class="library-card-label"><strong>${escapeHtml(family.title)}</strong><small>${city ? `${escapeHtml(city)} · ` : ''}${variantCount} service ${variantCount === 1 ? 'variant' : 'variants'}</small>${shortened ? '<span class="library-card-scope">Shortened test route</span>' : ''}</div></button>`;
      }).join('')}</div>
      </section>
      <section class="library-briefing" aria-labelledby="briefing-heading">${selected ? `<div class="library-route-heading">
      <h2 id="briefing-heading">${escapeHtml(shortTitle(selected.routeId))}</h2>
      <p class="library-destination">${escapeHtml((selected.stops ?? []).filter((_, i, list) => i === 0 || i === list.length - 1).map(displayName).join(' → '))}</p>
      </div>
      <div class="library-service-panel">
      <div class="library-service-meta">
      ${selectedRoute && isShortenedTestRoute(selectedRoute) ? '<span class="library-route-scope">Shortened test route</span>' : ''}
      ${selectedRoute?.edition === 'remastered' ? '<span class="library-route-edition">Remastered BVE route</span>' : ''}
      <span class="library-extent">${selected.distanceMeters !== undefined ? `${(selected.distanceMeters / 1000).toFixed(2)} KM` : ''}${selected.durationSeconds !== undefined ? ` / ${Math.ceil(selected.durationSeconds / 60)} MIN` : ''}</span>
      </div>${selected.stops?.length ? `<ol class="library-stops${selected.stops.length>4?' library-stops-many':''}"${selected.stops.length>4?' tabindex="0" aria-label="Route stops, scroll horizontally to view all"':''}>${selected.stops.map(stop => `<li>${escapeHtml(displayName(stop))}</li>`).join('')}</ol>${selected.stops.length>4?`<p class="library-stop-scroll-hint">${selected.stops.length} stops · Scroll to view all</p>`:''}` : ''}<div class="library-configuration">
      <div class="library-route-configuration">
      <label for="library-variant">ROUTE VARIANT</label>
      <select id="library-variant">${variantOptions}</select>
      </div><div class="library-train-configuration"><label for="library-train">TRAIN / CONFIGURATION</label>
      <select id="library-train">${libraryFamilies(catalog.trains.filter(train => trainChoices.some(launch => launch.trainId === train.id))).map(family => `<optgroup label="${escapeHtml(family.title)}">${trainChoices.filter(launch => family.items.some(train => train.id === launch.trainId)).map(launch => `<option value="${escapeHtml(launch.id)}" ${launch.trainId === selected.trainId ? 'selected' : ''}>${escapeHtml(libraryVariantLabel(catalog.trains.find(train => train.id === launch.trainId)!))}</option>`).join('')}</optgroup>`).join('')}</select>
      ${selectedTrain?.edition === 'remastered' ? '<span class="library-route-edition">Remastered BVE cab</span>' : ''}
      </div>
      </div>
      <button class="library-start" id="library-start">Play <span aria-hidden="true">→</span>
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
        setContentVersions(catalog);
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
