import {describe, expect, it} from 'vitest';
import type {ContentLibrary} from '../src/content/library';
import {assertRetainedFamilyVariants, mergeCatalog} from '../tools/hosting/publisherCatalog';

const item = (id: string, familyId: string) => ({id, familyId, title: id, availability: 'supported' as const, sourcePath: id});
const launch = (id: string, routeId: string, routeFamilyId: string) => ({id, title: id, routeId, routeFamilyId, trainId: 'train', trainFamilyId: 'train', manifestUrl: `/content/routes/${routeFamilyId}/manifest.json`, routeManifestUrl: `/content/routes/${routeFamilyId}/manifest.json`, trainManifestUrl: '/content/trains/train/manifest.json', description: id});
const local: ContentLibrary = {schemaVersion: 1, defaultLaunchId: 'a', routes: [item('a', 'shared')], trains: [item('train', 'train')], launches: [launch('a', 'a', 'shared')]};
const remote: ContentLibrary = {schemaVersion: 1, defaultLaunchId: 'b', routes: [item('a', 'shared'), item('b', 'shared')], trains: [item('train', 'train')], launches: [launch('a', 'a', 'shared'), launch('b', 'b', 'shared')], packageVersions: {routes: {shared: 'old'}, trains: {train: 'old'}}};
const selected = {routes: local.routes, trains: local.trains, launches: local.launches};
describe('publisher catalog selection', () => {
  it('keeps unrelated remote launches on targeted updates', () => {
    const merged = mergeCatalog(remote, selected, local, false);
    expect(merged.launches.map(item => item.id)).toEqual(['b', 'a']);
    expect(merged.defaultLaunchId).toBe('b');
    expect(merged.packageVersions?.routes.shared).toBe('old');
  });
  it('replaces listings only for explicit all selection', () => {
    expect(mergeCatalog(remote, selected, local, true).launches.map(item => item.id)).toEqual(['a']);
  });
  it('rejects a shared family update that removes a retained variant', () => {
    const merged = mergeCatalog(remote, selected, local, false);
    expect(() => assertRetainedFamilyVariants(merged, [{kind: 'routes', family: 'shared', variants: ['a']}])).toThrow('retained launch b');
    expect(() => assertRetainedFamilyVariants(merged, [{kind: 'routes', family: 'shared', variants: ['a', 'b']}])).not.toThrow();
  });
});
