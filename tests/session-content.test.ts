import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSessionContent } from '../src/client/sessionContent';
import { createHash, webcrypto } from 'node:crypto';
const files = {
  '/content/test/service.json': { schemaVersion: 2, id: 'route-two', scenario: { trainId: 'train-two', routeId: 'r2' }, route: { id: 'r2' }, trainUrl: '/content/test/train.json', panelUrl: '/content/test/panel.json', serviceStops: [{ name: 'First' }] },
  '/content/test/train.json': { schemaVersion: 1, definition: { id: 'train-two' } },
  '/content/test/panel.json': { schemaVersion: 1, elements: [] },
};
const manifest = { id: 'second', schemaVersion: 2, serviceUrl: '/content/test/service.json', trainUrl: '/content/test/train.json', files: Object.entries(files).map(([url, value]) => ({ url, sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex') })) };
const catalog = { schemaVersion: 1, defaultLaunchId: 'second', launches: [{ id: 'second', routeId: 'r2', trainId: 'train-two', manifestUrl: '/content/test/manifest.json' }], routes: [{ id: 'r2', availability: 'supported' }], trains: [{ id: 'train-two', availability: 'supported' }] };
function mockContent(overrides: Record<string, unknown> = {}) {
  const content: Record<string, unknown> = { ...files, '/content/test/manifest.json': manifest, '/content/library/catalog.json': catalog, ...overrides };
  vi.stubGlobal('crypto', webcrypto);
  const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify(content[url]), { status: url in content ? 200 : 404 }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
describe('selected runtime content', () => {
  it('loads only the validated selection and its pinned train and panel', async () => {
    const fetcher = mockContent();
    const loaded = await loadSessionContent('?service=second');
    expect(loaded.service.id).toBe('route-two');
    expect(loaded.train.definition.id).toBe('train-two');
    expect(loaded.launch?.id).toBe('second');
    expect(fetcher.mock.calls.map(([url]) => url)).not.toContain('/content/island-line/manifest.json');
  });
  it('rejects a valid manifest for another library selection', async () => {
    mockContent({ '/content/test/manifest.json': { ...manifest, id: 'other-launch' } });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('do not match the library entry');
  });
  it('rejects unknown selections without falling back to Island Line', async () => {
    const fetcher = mockContent();
    await expect(loadSessionContent('?service=unknown')).rejects.toThrow('unavailable');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('rejects a changed service before loading its train or panel', async () => {
    const fetcher = mockContent({ '/content/test/service.json': { ...files['/content/test/service.json'], id: 'changed' } });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('Content version changed');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it('rejects unlisted content dependencies', async () => {
    mockContent({ '/content/test/manifest.json': { ...manifest, files: [] } });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('absent from the selected manifest');
  });
});
