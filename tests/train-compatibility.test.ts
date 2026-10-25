import {afterEach, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {withCompatibleRemasteredTrains, resolveLibraryLaunch, type ContentLibrary} from '../src/content/library';
import {loadSessionContent} from '../src/client/sessionContent';

const catalog = (): ContentLibrary => ({schemaVersion: 1, defaultLaunchId: 'recommended',
  routes: [{id: 'route', title: 'Route', sourcePath: '', availability: 'supported'}],
  trains: [
    {id: 'source', title: 'Source', sourcePath: '', availability: 'supported'},
    {id: 'remaster', title: 'Remastered', sourcePath: '', availability: 'supported', familyId: 'remaster', manifestUrl: '/content/trains/remaster/manifest.json', remasterOfTrainIds: ['source']},
    {id: 'unrelated', title: 'Unrelated', sourcePath: '', availability: 'supported'},
  ], launches: [{id: 'recommended', routeId: 'route', trainId: 'source', title: 'Recommended', description: 'Route details',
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
it('loads the saved remastered A246 on compatible original services with original scenery and operating data', async () => {
  const source = JSON.parse(readFileSync('public/content/catalog.json', 'utf8')) as ContentLibrary;
  // The metadata is also emitted by the saved-remaster publisher.
  source.trains.find(train => train.id === 'a246-remastered')!.remasterOfTrainIds = ['a246', 'train-island-line-a246'];
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('fetch', async (url: string) => new Response(url === '/content/catalog.json' ? JSON.stringify(source) : readFileSync('public' + url)));
  const additions = withCompatibleRemasteredTrains(source).launches.filter(launch => launch.id.startsWith('compatible:') && launch.trainId === 'a246-remastered');
  const sourceIds = source.trains.find(train=>train.id==='a246-remastered')!.remasterOfTrainIds!;
  const expected = source.launches.filter(launch=>sourceIds.includes(launch.trainId)&&!source.launches.some(other=>other.routeId===launch.routeId&&other.trainId==='a246-remastered'));
  expect(additions.map(launch=>launch.routeId).sort()).toEqual([...new Set(expected.map(launch=>launch.routeId))].sort());
  for (const launch of additions) {
    const original = source.launches.find(item => item.routeId === launch.routeId && sourceIds.includes(item.trainId))!;
    const baseline = await loadSessionContent('?service=' + encodeURIComponent(original.id));
    const session = await loadSessionContent('?service=' + encodeURIComponent(launch.id));
    expect(session.service.route).toEqual(baseline.service.route);
    expect(session.service.placements).toEqual(baseline.service.placements);
    expect(session.service.serviceStops).toEqual(baseline.service.serviceStops);
    expect(session.train.definition.id).toBe('a246-remastered');
    expect(session.service.scenario.trainId).toBe('a246-remastered');
    expect(session.deliveryManifest).toBeNull();
    expect(session.cabDeliveryManifest?.cab.resourceId).toBeTruthy();
  }
}, 30000);
