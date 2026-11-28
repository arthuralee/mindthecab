import {afterEach, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {withCompatibleRemasteredTrains, resolveLibraryLaunch, type ContentLibrary} from '../src/content/library';
import {loadSessionContent} from '../src/client/sessionContent';

const catalog = (): ContentLibrary => ({schemaVersion: 1, defaultLaunchId: 'recommended',
  routes: [{id: 'route', familyId: 'route', title: 'Route', sourcePath: '', availability: 'supported'}],
  trains: [
    {id: 'source', familyId: 'source', title: 'Source', sourcePath: '', availability: 'supported'},
    {id: 'remaster', title: 'Remastered', sourcePath: '', availability: 'supported', familyId: 'remaster', manifestUrl: '/content/trains/remaster/manifest.json', remasterOfTrainIds: ['source']},
    {id: 'unrelated', title: 'Unrelated', sourcePath: '', availability: 'supported'},
  ], launches: [{id: 'recommended', routeId: 'route', routeFamilyId: 'route', trainId: 'source', trainFamilyId: 'source', title: 'Recommended', description: 'Route details',
    manifestUrl: '/content/routes/route/manifest.json', routeManifestUrl: '/content/routes/route/manifest.json', trainManifestUrl: '/content/trains/source/manifest.json', stops: ['First', 'Last']}],
});
afterEach(() => vi.unstubAllGlobals());
it('inherits only explicit source compatibility and preserves defaults, route data and stable links', () => {
  const source = catalog(), expanded = withCompatibleRemasteredTrains(source);
  expect(source.launches).toHaveLength(1);
  expect(expanded.defaultLaunchId).toBe('recommended');
  expect(expanded.launches).toHaveLength(2);
  const added = expanded.launches[1];
  expect(added).toMatchObject({routeId: 'route', trainId: 'remaster', trainFamilyId: 'remaster', stops: ['First', 'Last'], trainManifestUrl: '/content/trains/remaster/manifest.json'});
  expect(resolveLibraryLaunch(source, added.id)).toEqual(added);
  expect(withCompatibleRemasteredTrains(expanded)).toEqual(expanded);
  source.trains[1].availability = 'unsupported';
  expect(withCompatibleRemasteredTrains(source).launches).toHaveLength(1);
  expect(() => resolveLibraryLaunch(source, added.id)).toThrow('unavailable');
});
it('does not infer compatibility from a shared family or replace an authored pairing', () => {
  const source = catalog();
  source.trains[1].remasterOfTrainIds = undefined;
  source.trains[0].baseFamilyId = source.trains[1].baseFamilyId = 'same-family';
  expect(withCompatibleRemasteredTrains(source).launches).toHaveLength(1);
  source.trains[1].remasterOfTrainIds = ['source'];
  source.launches.push({...source.launches[0], id: 'authored-remaster', trainId: 'remaster'});
  expect(withCompatibleRemasteredTrains(source).launches.map(launch => launch.id)).toEqual(['recommended', 'authored-remaster']);
});
it('loads the published A246 replacement on retained routes', async () => {
  const catalogBytes = readFileSync('public/content/catalog.json');
  const source = JSON.parse(catalogBytes.toString()) as ContentLibrary;
  expect(source.trains.some(train=>['a246','train-island-line-a246'].includes(train.id))).toBe(false);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('fetch', async (url: string) => new Response(url === '/content/catalog.json' ? JSON.stringify(source) : readFileSync('public' + url)));
  const launches=source.launches.filter(launch=>launch.trainId==='a246-remastered');
  expect(launches.map(launch=>launch.id)).toEqual(expect.arrayContaining(['island-line-full-remastered-a246-remastered']));
  expect(source.launches.some(launch=>launch.id==='tsuen-wan-a246')).toBe(false);
  const retiredIslandRoutes=['island-line','island-line-remastered','route-1d9108616e2c03da'];
  expect(source.routes.some(route=>retiredIslandRoutes.includes(route.id))).toBe(false);
  expect(source.launches.some(launch=>retiredIslandRoutes.includes(launch.routeId))).toBe(false);
  for (const launch of launches) {
    const owner=JSON.parse(readFileSync('public'+launch.routeManifestUrl!,'utf8'));
    const baseline=JSON.parse(readFileSync('public'+owner.variants[launch.routeId].serviceUrl,'utf8'));
    const session = await loadSessionContent('?service=' + encodeURIComponent(launch.id));
    expect(session.service.route).toEqual(baseline.route);
    expect(session.service.placements).toEqual(baseline.placements);
    expect(session.service.serviceStops).toEqual(launch.scenarioOverride?.serviceStops??baseline.serviceStops);
    expect(session.train.definition.id).toBe('a246-remastered');
    expect(session.service.scenario.trainId).toBe('a246-remastered');
    expect(session.cabDeliveryManifest?.cab.resourceId).toBeTruthy();
    expect(resolveLibraryLaunch(source,launch.id).id).toBe(launch.id);
  }
}, 30000);
