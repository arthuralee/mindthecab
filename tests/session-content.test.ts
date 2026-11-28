import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSessionContent } from '../src/client/sessionContent';
import { createHash, webcrypto } from 'node:crypto';
const files = {
  '/content/test/service.json': { schemaVersion: 2, id: 'route-two', scenario: { trainId: 'train-two', routeId: 'r2' }, route: { id: 'r2' }, trainUrl: '/content/test/train.json', panelUrl: '/content/test/panel.json', serviceStops: [{ name: 'First' }] },
  '/content/test/train.json': { schemaVersion: 1, definition: { id: 'train-two' } },
  '/content/test/panel.json': { schemaVersion: 1, elements: [] },
};
const catalog = { schemaVersion: 1, defaultLaunchId: 'second', launches: [{ id: 'second', title: 'Authored launch', routeId: 'r2', trainId: 'train-two' }], routes: [{ id: 'r2', title: 'Authored route label', availability: 'supported' }], trains: [{ id: 'train-two', title: 'Authored train label', availability: 'supported' }] };
function mockContent(content: Record<string, unknown>) {
  vi.stubGlobal('crypto', webcrypto);
  const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify(content[url]), { status: url in content ? 200 : 404 }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
describe('separate route and train owners', () => {
  function familyFixture(escape = false): Record<string, any> {
    const routeRoot = '/content/routes/r2/', trainRoot = '/content/trains/train-two/';
    const documents: Record<string, unknown> = {
      [routeRoot + 'service.json']: { ...files['/content/test/service.json'], assets: {}, trainUrl: undefined, panelUrl: undefined },
      [trainRoot + 'train.json']: files['/content/test/train.json'],
      [trainRoot + 'panel.json']: files['/content/test/panel.json'],
    };
    const pins = (prefix: string) => Object.entries(documents).filter(([url]) => url.startsWith(prefix)).map(([url, value]) => ({ url, sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex'), bytes: 1 }));
    const base = { schemaVersion: 2, buildId: 'owned-build', sources: [], referenceCommit: 'test', edition: 'original' };
    const route = { id: 'r2', serviceUrl: (escape ? trainRoot : routeRoot) + 'service.json' };
    const train = { id: 'train-two', trainUrl: trainRoot + 'train.json', panelUrl: trainRoot + 'panel.json', assets: {} };
    const routePackage = { ...base, kind: 'route', id: route.id, baseFamilyId: route.id, variants: { [route.id]: route }, files: pins(routeRoot) };
    const trainPackage = { ...base, kind: 'train', id: train.id, baseFamilyId: train.id, variants: { [train.id]: train }, files: pins(trainRoot) };
    const selected = {
      ...catalog,
      routes: catalog.routes.map(item => ({ ...item, familyId: route.id })),
      trains: catalog.trains.map(item => ({ ...item, familyId: train.id })),
      launches: [{ ...catalog.launches[0], routeFamilyId: route.id, trainFamilyId: train.id, routeManifestUrl: routeRoot + 'manifest.json', trainManifestUrl: trainRoot + 'manifest.json' }],
    };
    return { ...documents, [routeRoot + 'manifest.json']: routePackage, [trainRoot + 'manifest.json']: trainPackage, '/content/catalog.json': selected };
  }
  it('requires a service ID and both canonical family links before reading owners', async () => {
    const content = familyFixture();
    delete content['/content/catalog.json'].launches[0].trainManifestUrl;
    const fetcher = mockContent(content);
    await expect(loadSessionContent('')).rejects.toThrow('No service selected');
    await expect(loadSessionContent('?service=second')).rejects.toThrow('family owners');
    expect(fetcher.mock.calls).toEqual([['/content/catalog.json']]);
  });
  it('rejects unpinned metadata and mismatched file bytes', async () => {
    const content = familyFixture();
    const owner = content['/content/trains/train-two/manifest.json'];
    owner.files = owner.files.filter((file: {url: string}) => !file.url.endsWith('panel.json'));
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('absent from the selected manifest');
    const changed = familyFixture();
    changed['/content/trains/train-two/train.json'] = {definition: {id: 'different'}};
    mockContent(changed);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('Content version changed');
  });
  it('selects original family variants while preserving runtime identities and scenario overrides', async () => {
    const content = familyFixture();
    content['/content/catalog.json'].launches[0].scenarioOverride = { serviceStops: [{ id: 'override' }] };
    mockContent(content);
    const session = await loadSessionContent('?service=second');
    expect(session.service.route.id).toBe('r2');
    expect(session.train.definition.id).toBe('train-two');
    expect(session.service.scenario.routeId).toBe('r2');
    expect(session.service.serviceStops[0].id).toBe('override');
  });
  it('uses catalog labels for canonical families without rewriting pinned service or train names', async () => {
    const content=familyFixture();
    content['/content/catalog.json'].routes[0].title='Changed only in catalog';
    content['/content/catalog.json'].trains[0].title='Catalog train';
    mockContent(content);
    const session=await loadSessionContent('?service=second');
    expect(session.labels).toEqual({service:'Changed only in catalog',route:'Changed only in catalog',train:'Catalog train'});
    expect(session.service.route.id).toBe('r2');
    expect(session.train.definition.id).toBe('train-two');
  });
  it('rejects a family mismatch and an absent variant', async () => {
    const content = familyFixture();
    content['/content/routes/r2/manifest.json'].id = 'wrong-family';
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('package family');
    content['/content/routes/r2/manifest.json'] .id = 'r2';
    content['/content/routes/r2/manifest.json'].variants = {};
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('absent from its package family');
  });
  it('rejects ambiguous duplicate union pins', async () => {
    const content = familyFixture();
    const owner = content['/content/routes/r2/manifest.json'];
    owner.files.push({ ...owner.files[0] });
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('Duplicate file URL');
  });
  it('keeps family pins authoritative when variant metadata attempts to replace them', async () => {
    const content = familyFixture();
    const owner = content['/content/routes/r2/manifest.json'];
    Object.assign(owner.variants.r2, { files: [], schemaVersion: 99, buildId: 'injected' });
    mockContent(content);
    const session = await loadSessionContent('?service=second');
    expect(session.manifest.buildId).not.toContain('injected');
  });
  it('uses family shared assets and rejects cross-family assets', async () => {
    const content = familyFixture();
    const url = '/content/routes/r2/assets/shared.gltf';
    const value = { shared: true };
    const owner = content['/content/routes/r2/manifest.json'];
    const service = content['/content/routes/r2/service.json'];
    service.assets = { shared: { id: 'shared', url } };
    content[url] = value;
    owner.files.push({ url, sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex'), bytes: 1 });
    owner.files.find((file: any) => file.url.endsWith('/service.json')).sha256 = createHash('sha256').update(JSON.stringify(service)).digest('hex');
    mockContent(content);
    expect((await loadSessionContent('?service=second')).service.assets.shared.url).toBe(url);
    service.assets.shared.url = '/content/routes/other/assets/shared.gltf';
    owner.files.find((file: any) => file.url.endsWith('/service.json')).sha256 = createHash('sha256').update(JSON.stringify(service)).digest('hex');
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
  });
  it('requires every local reflection section to belong to the selected route owner',async()=>{
    const content=familyFixture(),owner=content['/content/routes/r2/manifest.json'],service=content['/content/routes/r2/service.json'];
    const a='/content/routes/r2/assets/a.env',b='/content/routes/r2/assets/b.env';
    service.scenery={clearColor:[0,0,0],farClipMeters:180,fog:{density:.01,color:[0,0,0]},lighting:{direction:[0,1,0],diffuse:[1,1,1],ground:[0,0,0],default:{ambient:.1,pointIntensity:0,pointColor:[1,1,1],lateralMeters:0},zones:[],rig:{offsetsMeters:[],heightMeters:4,rangeMeters:20,startMeters:0,endMeters:100}},rendering:{environments:[{url:a,intensity:.8,range:{startMeters:10,endMeters:40,fadeMeters:5}},{url:b,intensity:.8,range:{startMeters:60,endMeters:90,fadeMeters:5}}]}};
    for(const url of[a,b])owner.files.push({url,sha256:'0'.repeat(64),bytes:1});
    const repin=()=>{owner.files.find((f:any)=>f.url.endsWith('/service.json')).sha256=createHash('sha256').update(JSON.stringify(service)).digest('hex');mockContent(content);};
    repin();expect((await loadSessionContent('?service=second')).service.scenery?.rendering?.environments).toHaveLength(2);
    service.scenery.rendering.environments[1].url='/content/routes/other/assets/b.env';repin();await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
    service.scenery.rendering.environments[1].url=b;owner.files=owner.files.filter((f:any)=>f.url!==b);repin();await expect(loadSessionContent('?service=second')).rejects.toThrow('absent from the selected manifest');
  });
  it('combines independently pinned owners without fetching the old service package', async () => {
    const fetcher = mockContent(familyFixture());
    const session = await loadSessionContent('?service=second');
    expect(session.service.trainUrl).toBe('/content/trains/train-two/train.json');
    expect(session.service.panelUrl).toBe('/content/trains/train-two/panel.json');
    expect(session.service.scenario.trainId).toBe('train-two');
    expect(session.service.route.id).toBe('r2');
    expect(fetcher.mock.calls.every(([url]) => !url.startsWith('/content/test/'))).toBe(true);
  });
  it('rejects cross-owner metadata before reading it', async () => {
    mockContent(familyFixture(true));
    await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
  });
  it('rejects obsolete streamed scenery before reading it', async () => {
    const content = familyFixture();
    const route = content['/content/routes/r2/manifest.json'];
    const oldUrl = '/content/routes/r2/delivery.json';
    route.variants.r2.deliveryManifestUrl = oldUrl;
    const fetcher = mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('offline migration');
    expect(fetcher.mock.calls.some(([url]) => url === oldUrl)).toBe(false);
  });
});
