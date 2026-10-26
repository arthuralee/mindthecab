import {afterEach, describe, expect, it, vi} from 'vitest';
import type {ContentLibrary} from '../src/content/library';

const catalog = {schemaVersion: 1, defaultLaunchId: 'a', routes: [], trains: [], launches: [], packageVersions: {routes: {island: 'v-one'}, trains: {a246: 'v-two'}}} satisfies ContentLibrary;
afterEach(() => {vi.unstubAllEnvs(); vi.resetModules();});
describe('hosted content transport', () => {
  it('maps both owner types and relative glTF resources while keeping the catalog canonical', async () => {
    vi.stubEnv('VITE_HOSTED', '1'); vi.resetModules();
    const {contentUrl, contentDependencyUrl, setContentVersions} = await import('../src/client/contentTransport');
    setContentVersions(catalog);
    expect(contentUrl('/content/catalog.json')).toBe('/content/catalog.json');
    expect(contentUrl('/content/routes/island/manifest.json')).toBe('/content/packages/routes/island/v-one/manifest.json');
    expect(contentUrl('/content/trains/a246/variants/a246/panel.json')).toBe('/content/packages/trains/a246/v-two/variants/a246/panel.json');
    expect(contentDependencyUrl('../assets/texture.png', '/content/routes/island/meshes/station.gltf')).toBe('/content/packages/routes/island/v-one/assets/texture.png');
    expect(() => contentDependencyUrl('../../../trains/a246/secret.bin', '/content/routes/island/meshes/station.gltf')).toThrow('escapes');
    expect(() => contentUrl('/content/routes/missing/manifest.json')).toThrow('Missing hosted package version');
    expect(() => contentUrl('/content/routes/island/../secret')).toThrow('Invalid package URL');
  });
  it('retains canonical paths during local development', async () => {
    vi.stubEnv('VITE_HOSTED', ''); vi.resetModules();
    const {contentUrl} = await import('../src/client/contentTransport');
    expect(contentUrl('/content/routes/island/manifest.json')).toBe('/content/routes/island/manifest.json');
  });
});
