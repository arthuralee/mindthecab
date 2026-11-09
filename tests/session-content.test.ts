import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSessionContent } from '../src/client/sessionContent';
import { createHash, webcrypto } from 'node:crypto';
const files = {
  '/content/test/service.json': { schemaVersion: 2, id: 'route-two', scenario: { trainId: 'train-two', routeId: 'r2' }, route: { id: 'r2' }, trainUrl: '/content/test/train.json', panelUrl: '/content/test/panel.json', serviceStops: [{ name: 'First' }] },
  '/content/test/train.json': { schemaVersion: 1, definition: { id: 'train-two' } },
  '/content/test/panel.json': { schemaVersion: 1, elements: [] },
};
const manifest = { id: 'second', schemaVersion: 2, serviceUrl: '/content/test/service.json', trainUrl: '/content/test/train.json', files: Object.entries(files).map(([url, value]) => ({ url, sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex') })) };
const catalog = { schemaVersion: 1, defaultLaunchId: 'second', launches: [{ id: 'second', title: 'Authored launch', routeId: 'r2', trainId: 'train-two', manifestUrl: '/content/test/manifest.json' }], routes: [{ id: 'r2', title: 'Authored route label', availability: 'supported' }], trains: [{ id: 'train-two', title: 'Authored train label', availability: 'supported' }] };
function mockContent(overrides: Record<string, unknown> = {}) {
  const content: Record<string, unknown> = { ...files, '/content/test/manifest.json': manifest, '/content/catalog.json': catalog, ...overrides };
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
    expect(loaded.labels).toEqual({service:'Authored route label',route:'Authored route label',train:'Authored train label'});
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
  it('requires a catalog selection instead of choosing a route from a legacy appearance query', async () => {
    const fetcher = mockContent();
    await expect(loadSessionContent('?look=remastered')).rejects.toThrow('No service selected');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('changes session labels through catalog data without changing pinned source documents', async () => {
    const renamed={...catalog,routes:[{...catalog.routes[0],title:'New catalog title'}]};
    mockContent({'/content/catalog.json':renamed});
    const session=await loadSessionContent('?service=second');
    expect(session.labels.service).toBe('New catalog title');
    expect(session.service).toEqual(files['/content/test/service.json']);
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

function packagedDeliveryFixture(
  mutate?: (delivery: Record<string, unknown>, documents: Record<string, unknown>) => void,
) {
  const deliveryUrl = '/content/test/version/delivery.json';
  const documents: Record<string, unknown> = {
    ...files,
    '/content/test/service.json': { ...files['/content/test/service.json'], id: 'second', assets: {} },
    '/content/test/cab.gltf': { asset: { version: '2.0' } },
  };
  const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const resources = Object.fromEntries(Object.entries(documents).map(([url, value]) => [url, {
    id: url, url, sha256: hash(value), bytes: 1, dependencies: [],
    kind: url.endsWith('.gltf') ? 'gltf' : 'metadata',
  }]));
  const delivery: Record<string, unknown> = {
    schemaVersion: 3, id: 'second', buildId: 'delivery-build',
    serviceUrl: manifest.serviceUrl, trainUrl: manifest.trainUrl,
    resources, chunks: [], originalChunks: [], cab: { resourceId: '/content/test/cab.gltf', bindings: {} },
  };
  mutate?.(delivery, documents);
  // Package edits are repinned so semantic failures cannot be mistaken for byte/hash failures.
  for (const [url, value] of Object.entries(documents)) {
    if (resources[url] && resources[url].url === url) resources[url].sha256 = hash(value);
  }
  documents[deliveryUrl] = delivery;
  const packageManifest = {
    ...manifest,
    presentation: { cabKind: 'source', assetSourcePrefix: 'Trains/Source/', deliveryManifestUrl: deliveryUrl },
    files: Object.entries(documents).map(([url, value]) => ({ url, sha256: hash(value) })),
  };
  return { documents, packageManifest, delivery, deliveryUrl };
}

describe('independent delivery packages', () => {
  it('loads the pinned delivery alongside its own service, train and panel', async () => {
    const fixture = packagedDeliveryFixture();
    const fetcher = mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    const loaded = await loadSessionContent('?service=second&look=study');
    expect(loaded.deliveryManifest?.id).toBe('second');
    expect(loaded.service.id).toBe('second');
    expect(fetcher.mock.calls.every(([url]) => !url.startsWith('/content/remastered/') && !url.startsWith('/content/island-line/'))).toBe(true);
  });
  it('rejects changed delivery bytes', async () => {
    const fixture = packagedDeliveryFixture();
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest, [fixture.deliveryUrl]: { ...fixture.delivery, id: 'changed' } });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('Content version changed');
  });
  it('requires a hash for the delivery manifest itself', async () => {
    const fixture = packagedDeliveryFixture();
    fixture.packageManifest.files = fixture.packageManifest.files.filter(file => file.url !== fixture.deliveryUrl);
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('absent from the selected manifest');
  });
  it('rejects a repinned delivery with another identity', async () => {
    const fixture = packagedDeliveryFixture(delivery => { delivery.id = 'another-launch'; });
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('Delivery identity');
  });
  it('rejects delivery metadata URLs inconsistent with the outer package', async () => {
    const fixture = packagedDeliveryFixture(delivery => { delivery.trainUrl = '/content/test/other-train.json'; });
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('metadata URLs do not match');
  });
  it('rejects resources that escape into a legacy namespace', async () => {
    const fixture = packagedDeliveryFixture(delivery => {
      const resources = delivery.resources as Record<string, { url: string }>;
      resources['/content/test/cab.gltf'].url = '/content/remastered/legacy-cab.gltf';
    });
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
  });
  it('rejects escaped service metadata before requesting legacy bytes', async () => {
    const fixture = packagedDeliveryFixture();
    fixture.packageManifest.serviceUrl = '/content/island-line/service.json';
    const fetcher = mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('rejects conflicting outer and delivery metadata pins', async () => {
    const fixture = packagedDeliveryFixture();
    const resources = fixture.delivery.resources as Record<string, { sha256: string }>;
    resources['/content/test/panel.json'].sha256 = '0'.repeat(64);
    fixture.packageManifest.files.find(file => file.url === fixture.deliveryUrl)!.sha256 = createHash('sha256').update(JSON.stringify(fixture.delivery)).digest('hex');
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('not pinned consistently');
  });
  it('rejects a missing delivery cab resource', async () => {
    const fixture = packagedDeliveryFixture(delivery => { delivery.cab = { resourceId: 'missing' }; });
    mockContent({ ...fixture.documents, '/content/test/manifest.json': fixture.packageManifest });
    await expect(loadSessionContent('?service=second')).rejects.toThrow('missing its cab resource');
  });
});



describe('separate route and train owners', () => {
  function ownedFixture(escape = false) {
    const routeRoot = '/content/routes/r2/', trainRoot = '/content/trains/train-two/';
    const documents: Record<string, unknown> = {
      [routeRoot + 'service.json']: { ...files['/content/test/service.json'], assets: {}, trainUrl: undefined, panelUrl: undefined },
      [trainRoot + 'train.json']: files['/content/test/train.json'],
      [trainRoot + 'panel.json']: files['/content/test/panel.json'],
    };
    const pins = (prefix: string) => Object.entries(documents).filter(([url]) => url.startsWith(prefix)).map(([url, value]) => ({ url, sha256: createHash('sha256').update(JSON.stringify(value)).digest('hex'), bytes: 1 }));
    const base = { schemaVersion: 1, buildId: 'owned-build', sources: [], referenceCommit: 'test' };
    const routePackage = { ...base, kind: 'route', id: 'r2', serviceUrl: escape ? trainRoot + 'service.json' : routeRoot + 'service.json', files: pins(routeRoot) };
    const trainPackage = { ...base, kind: 'train', id: 'train-two', trainUrl: trainRoot + 'train.json', panelUrl: trainRoot + 'panel.json', assets: {}, files: pins(trainRoot) };
    const selected = { ...catalog, launches: [{ ...catalog.launches[0], manifestUrl: routeRoot + 'manifest.json', routeManifestUrl: routeRoot + 'manifest.json', trainManifestUrl: trainRoot + 'manifest.json' }] };
    return { ...documents, [routeRoot + 'manifest.json']: routePackage, [trainRoot + 'manifest.json']: trainPackage, '/content/catalog.json': selected };
  }
  function familyFixture(content = ownedFixture() as Record<string, any>) {
    const selected = content['/content/catalog.json'];
    selected.launches[0].routeFamilyId = 'route-family';
    selected.launches[0].trainFamilyId = 'train-family';
    selected.routes = selected.routes.map((item: any) => ({ ...item, familyId: 'route-family' }));
    selected.trains = selected.trains.map((item: any) => ({ ...item, familyId: 'train-family' }));
    for (const [url, familyId] of [['/content/routes/r2/manifest.json', 'route-family'], ['/content/trains/train-two/manifest.json', 'train-family']]) {
      const owner = content[url];
      const { serviceUrl, trainUrl, panelUrl, assets, deliveryManifestUrl, cabDeliveryManifestUrl, ...base } = owner;
      content[url] = { ...base, schemaVersion: 2, id: familyId, baseFamilyId: familyId, edition: 'original', variants: { [owner.id]: { id: owner.id, serviceUrl, trainUrl, panelUrl, assets, deliveryManifestUrl, cabDeliveryManifestUrl } } };
    }
    return content;
  }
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
    content['/content/routes/r2/manifest.json'].id = 'route-family';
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
    expect(session.manifest.files.length).toBeGreaterThan(0);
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
    const fetcher = mockContent(ownedFixture());
    const session = await loadSessionContent('?service=second');
    expect(session.service.trainUrl).toBe('/content/trains/train-two/train.json');
    expect(session.service.panelUrl).toBe('/content/trains/train-two/panel.json');
    expect(session.service.scenario.trainId).toBe('train-two');
    expect(session.service.route.id).toBe('r2');
    expect(fetcher.mock.calls.every(([url]) => !url.startsWith('/content/test/'))).toBe(true);
  });
  it('rejects cross-owner metadata before reading it', async () => {
    mockContent(ownedFixture(true));
    await expect(loadSessionContent('?service=second')).rejects.toThrow('escapes the selected package');
  });
  it.each([false, true])('requires offline migration of historical streamed scenery without cab coupling (family=%s)', async (family) => {
    const content = ownedFixture() as Record<string, any>;
    const route = content['/content/routes/r2/manifest.json'];
    const train = content['/content/trains/train-two/manifest.json'];
    const cabUrl = '/content/trains/train-two/cab.gltf';
    const cabModel = { asset: { version: '2.0' } };
    const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    content[cabUrl] = cabModel;
    train.files.push({ url: cabUrl, sha256: hash(cabModel), bytes: 1 });
    const common = { schemaVersion: 3, buildId: 'delivery', provenance: {} };
    const scenery = { ...common, id: 'r2', resources: {}, chunks: [], originalChunks: [], sampleBounds: { startMeters: 0, endMeters: 10, platformEndMeters: 5 } };
    const cab = { ...common, id: 'train-two', resources: { cab: { id: 'cab', url: cabUrl, sha256: hash(cabModel), bytes: 1, kind: 'gltf', dependencies: [] } }, cab: { resourceId: 'cab', bindings: {} } };
    for (const [owner, field, url, document] of [
      [route, 'deliveryManifestUrl', '/content/routes/r2/delivery.json', scenery],
      [train, 'cabDeliveryManifestUrl', '/content/trains/train-two/delivery.json', cab],
    ] as const) {
      owner[field] = url; content[url] = document;
      owner.files.push({ url, sha256: hash(document), bytes: 1 });
    }
    if (family) {
      familyFixture(content);
      for (const url of ['/content/routes/r2/manifest.json', '/content/trains/train-two/manifest.json']) content[url].edition = 'remastered';
    }
    mockContent(content);
    await expect(loadSessionContent('?service=second')).rejects.toThrow('offline migration');
  });

});
