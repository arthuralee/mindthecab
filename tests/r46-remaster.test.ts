import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildR46Overlay } from '../tools/r46-remaster/publish';
import { sha256 } from '../tools/content/saved-inputs';
import { withCompatibleRemasteredTrains } from '../src/content/library';
import {consolidateR46Configurations} from '../tools/content/r46Configurations';

const roots: string[] = [];
const makeRoot = () => { const root = mkdtempSync(path.join(tmpdir(), 'r46-preview-test-')); roots.push(root); return root; };
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const readJson = (root: string, name: string) => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
function fixture(sourceIds = ['r46', 'train-r46-4-car']) {
  const root = makeRoot(), publicRoot = path.join(root, 'public'), candidateRoot = path.join(root, 'candidate'), stageParent = path.join(root, 'stage');
  const write = (base: string, name: string, value: Buffer) => { mkdirSync(path.dirname(path.join(base, name)), { recursive: true }); writeFileSync(path.join(base, name), value); };
  const sourcePrefix = '/content/trains/r46/';
  const sourceFiles = new Map<string, Buffer>();
  const addSource = (name: string, value: unknown | Buffer) => { const b = Buffer.isBuffer(value) ? value : bytes(value); sourceFiles.set(sourcePrefix + name, b); write(publicRoot, sourcePrefix + name, b); return sourcePrefix + name; };
  const wav = addSource('assets/source.wav', Buffer.from('original recording'));
  const buffer = addSource('assets/body.bin', Buffer.from('original exterior geometry'));
  const image = addSource('assets/body.png', Buffer.from('original exterior pixels'));
  const mesh = addSource('assets/body.gltf', { buffers: [{ uri: 'body.bin' }], images: [{ uri: 'body.png' }], nodes: [{ name: 'source-body' }] });
  const sourceVariants: any = {}, candidateVariants: any = {}, sourceTrains: any = {};
  for (const [index, id] of sourceIds.entries()) {
    const train = { schemaVersion: 1, definition: { id, name: id, maxPowerNotch: 3, maxBrakeNotch: 5, massKg: 164000 + index }, formation: { cars: 8 - index * 4, carsDetail: [{ meshAssetId: 'body', motor: true }] }, motorTables: { p1: [{ sampleIndex: 1, pitch: 0.7, gain: 0.8 }] }, brake: { pressure: 551000 }, sounds: { run: [{ assetId: 'recording' }] } };
    const panel = { schemaVersion: 1, elements: [], cab: { elements: [{ type: 'needle', id: 'display-1', subject: { kind: 'pressure', circuit: 'straight-air-pipe' }, minimum: 34.4, maximum: 1103.16, initialRadians: -2.1, finalRadians: 1.9 }, { type: 'needle', id: 'display-2', subject: { kind: 'pressure', circuit: 'brake-pipe' }, minimum: 34.4, maximum: 1103.16, initialRadians: -1.97, finalRadians: 6.28 }] } };
    sourceTrains[id] = train;
    const trainUrl = addSource(`variants/${id}/train.json`, train), panelUrl = addSource(`variants/${id}/panel.json`, panel);
    addSource(`variants/${id}/IMPORT-REPORT.md`, Buffer.from('Retained source limitation ' + id));
    addSource(`variants/${id}/IMPORT-REPORT.json`, { sourceId: id, limitations: ['native ATS remains unsupported'] });
    sourceVariants[id] = { id, trainUrl, panelUrl, assets: { recording: { id: 'recording', url: wav, bytes: sourceFiles.get(wav)!.length, kind: 'audio', dependencies: [] }, body: { id: 'body', url: mesh, bytes: sourceFiles.get(mesh)!.length, kind: 'mesh', dependencies: ['buffer', 'image'] }, buffer: { id: 'buffer', url: buffer, kind: 'buffer', dependencies: [] }, image: { id: 'image', url: image, kind: 'texture', dependencies: [] } } };
    candidateVariants[id] = { remasteredId: id + '-remastered', trainSha256: sha256(sourceFiles.get(trainUrl)!), panelSha256: sha256(sourceFiles.get(panelUrl)!) };
  }
  const source = { schemaVersion: 2, kind: 'train', id: 'r46', buildId: 'source-build', variants: sourceVariants, files: [...sourceFiles].map(([url, b]) => ({ url, bytes: b.length, sha256: sha256(b) })) };
  write(publicRoot, sourcePrefix + 'manifest.json', bytes(source));
  const catalog = { schemaVersion: 1, defaultLaunchId: 'original-r46', routes: [{ id: 'original', title: 'Original route' }, { id: 'remastered', title: 'Remastered route' }], trains: sourceIds.map(id => ({ id, title: id + ' · source cab', familyId: 'r46', availability: 'experimental', manifestUrl: sourcePrefix + 'manifest.json', sourcePath: id, reason: 'source ATS limitation' })), launches: [{ id: 'original-r46', routeId: 'original', trainId: 'r46', routeManifestUrl: '/content/routes/original/manifest.json', trainManifestUrl: sourcePrefix + 'manifest.json', manifestUrl: '/content/routes/original/manifest.json', title: 'Original', description: 'Preserved description', scenarioOverride: { departureSeconds: 12 } }, { id: 'remastered-4car', routeId: 'remastered', trainId: 'train-r46-4-car', routeManifestUrl: '/content/routes/remastered/manifest.json', trainManifestUrl: sourcePrefix + 'manifest.json', manifestUrl: '/content/routes/remastered/manifest.json', title: 'Remastered', description: 'Independent pairing' }] };
  write(publicRoot, '/content/catalog.json', bytes(catalog));
  const gltf = { asset: { version: '2.0' }, nodes: ['r46/controller', 'r46/straight-air', 'r46/brake-pipe'].map(name => ({ name })), buffers: [{ uri: 'cab.bin' }], images: [{ uri: 'textures/enamel.png' }] };
  const saved = { 'cab.gltf': bytes(gltf), 'cab.bin': Buffer.from('saved geometry'), 'textures/enamel.png': Buffer.from('saved enamel') };
  for (const [name, b] of Object.entries(saved)) write(candidateRoot, name, b);
  const candidate = { schemaVersion: 1, sourceFamily: 'r46', variants: candidateVariants, controls: [{ kind: 'rotation', node: 'r46/controller', subject: { kind: 'controller' }, axis: 'y', minimum: -6, maximum: 3, initialRadians: 1.12, finalRadians: -0.68 }], files: Object.entries(saved).map(([name, b]) => ({ name, bytes: b.length, sha256: sha256(b) })) };
  const updateCandidate = () => write(candidateRoot, 'candidate.json', bytes(candidate));
  updateCandidate();
  write(candidateRoot, 'approval.json', bytes({ exportedCandidate: { status: 'awaiting-runtime-and-user-review' } }));
  write(candidateRoot, 'provenance.json', bytes({ limitations: ['Source inspired proportions; visual review pending'] }));
  const updateSavedGltf = (change: (value: any) => void) => { change(gltf); const b = bytes(gltf); write(candidateRoot, 'cab.gltf', b); Object.assign(candidate.files.find(f => f.name === 'cab.gltf')!, { bytes: b.length, sha256: sha256(b) }); updateCandidate(); };
  const build = () => buildR46Overlay(publicRoot, candidateRoot, { stageParent });
  return { publicRoot, candidateRoot, stageParent, source, sourceFiles, sourceIds, sourceTrains, catalog, candidate, build, write, updateCandidate, updateSavedGltf };
}

describe('saved R46 preview publication', () => {
  it('reuses the saved candidate after duplicate catalog cleanup and later owner aggregation',()=>{
    const four='train-r46-2014-4-car',eight='train-r46-2014-8-car';
    const f=fixture(['r46',four,eight]);
    f.catalog.launches[1].trainId=four;
    f.write(f.publicRoot,'/content/catalog.json',bytes(f.catalog));
    expect(Object.keys(f.build().manifest.variants).sort()).toEqual([four+'-remastered',eight+'-remastered']);
    const catalog=consolidateR46Configurations(f.catalog as any);
    f.write(f.publicRoot,'/content/catalog.json',bytes(catalog));
    expect(Object.keys(f.build().manifest.variants).sort()).toEqual([four+'-remastered',eight+'-remastered']);
    delete f.source.variants.r46;
    f.write(f.publicRoot,'/content/trains/r46/manifest.json',bytes(f.source));
    expect(Object.keys(f.build().manifest.variants).sort()).toEqual([four+'-remastered',eight+'-remastered']);
  });
  it('preserves source handling, formations, motor tables, recordings and exterior closure; changes only train identity', () => {
    const f = fixture(), built = f.build();
    expect(built.catalog.routes).toEqual(f.catalog.routes);
    expect(built.catalog.launches).toEqual(f.catalog.launches);
    for (const sourceId of f.sourceIds) {
      const id = sourceId + '-remastered', variant = built.manifest.variants[id], train = readJson(built.overlay, variant.trainUrl);
      const expected = structuredClone(f.sourceTrains[sourceId]); expected.definition.id = id; expected.definition.name = train.definition.name;
      expect(train).toEqual(expected);
      expect(readJson(built.overlay, variant.panelUrl)).toEqual(readJson(f.publicRoot, f.source.variants[sourceId].panelUrl));
      const assets = variant.assets;
      expect(readFileSync(path.join(built.overlay, assets.recording.url))).toEqual(f.sourceFiles.get(f.source.variants[sourceId].assets.recording.url));
      const exterior = readJson(built.overlay, assets.body.url);
      expect(readFileSync(path.join(built.overlay, exterior.buffers[0].uri))).toEqual(f.sourceFiles.get(f.source.variants[sourceId].assets.buffer.url));
      expect(readFileSync(path.join(built.overlay, exterior.images[0].uri))).toEqual(f.sourceFiles.get(f.source.variants[sourceId].assets.image.url));
      const cab = readJson(built.overlay, variant.cabDeliveryManifestUrl);
      expect(cab.cab.controls).toHaveLength(3);
      expect(cab.cab.controls.find((control: any) => control.node === 'r46/brake-pipe')).toMatchObject({ subject: { kind: 'pressure', circuit: 'brake-pipe' }, initialRadians: 1.97, finalRadians: -6.28 });
      expect(cab.resources['cab.gltf'].dependencies).toEqual(['cab.bin', 'textures/enamel.png']);
      expect(readFileSync(path.join(built.overlay, `/content/trains/r46-remastered/variants/${id}/IMPORT-REPORT.md`), 'utf8')).toBe('Retained source limitation ' + sourceId);
    }
    expect(readJson(built.overlay, '/content/trains/r46-remastered/approval.json').exportedCandidate.status).toBe('awaiting-runtime-and-user-review');
    for (const pin of built.manifest.files) {
      expect(pin.url).toMatch(/^\/content\/trains\/r46-remastered\//);
      const b = readFileSync(path.join(built.overlay, pin.url)); expect(b.length).toBe(pin.bytes); expect(sha256(b)).toBe(pin.sha256);
    }
  });
  it('inherits each configuration’s exact route compatibility without adding unrelated pairings', () => {
    const f = fixture(), built = f.build(), expanded = withCompatibleRemasteredTrains(built.catalog);
    for (const sourceId of f.sourceIds) {
      const item = built.catalog.trains.find(t => t.id === sourceId + '-remastered')!;
      expect(item.remasterOfTrainIds).toEqual([sourceId]); expect(item.availability).toBe('experimental'); expect(item.reason).toBe('source ATS limitation');
      const inherited = expanded.launches.filter(l => l.trainId === item.id);
      expect(inherited.map(l => l.routeId)).toEqual(f.catalog.launches.filter(l => l.trainId === sourceId).map(l => l.routeId));
      expect(inherited.every(l => l.trainManifestUrl === '/content/trains/r46-remastered/manifest.json' && l.trainFamilyId === 'r46-remastered')).toBe(true);
    }
    expect(built.report.compatiblePairings).toBe(2);
  });
  it('produces byte-identical overlays from fixed saved inputs in independent temporary stages', () => {
    const f = fixture(), a = f.build(), b = f.build(); expect(a.overlay).not.toBe(b.overlay); expect(a.manifest).toEqual(b.manifest);
    for (const pin of a.manifest.files) expect(readFileSync(path.join(a.overlay, pin.url))).toEqual(readFileSync(path.join(b.overlay, pin.url)));
    expect(readFileSync(path.join(a.overlay, '/content/trains/r46-remastered/manifest.json'))).toEqual(readFileSync(path.join(b.overlay, '/content/trains/r46-remastered/manifest.json')));
  });
  it.each(['../outside.bin', '/absolute.bin', 'nested/../cab.bin', 'encoded%2f.bin', 'back\\slash.bin', 'https:asset', 'cab.bin?query', 'cab.bin#fragment', './cab.bin'])('rejects unsafe saved pin %s before reading it', name => {
    const f = fixture(); f.candidate.files[0].name = name; f.updateCandidate(); expect(f.build).toThrow(/Unsafe saved dependency/);
  });
  it('rejects duplicate saved/source pins, missing pins, changed bytes and unused saved files', () => {
    let f = fixture(); f.candidate.files.push(f.candidate.files[0]); f.updateCandidate(); expect(f.build).toThrow(/Duplicate content pin/);
    f = fixture(); f.source.files.push(f.source.files[0]); f.write(f.publicRoot, '/content/trains/r46/manifest.json', bytes(f.source)); expect(f.build).toThrow(/Duplicate content pin/);
    f = fixture(); f.candidate.files = f.candidate.files.filter(p => p.name !== 'cab.bin'); f.updateCandidate(); expect(f.build).toThrow(/Unpinned saved dependency cab.bin/);
    f = fixture(); f.write(f.candidateRoot, 'cab.bin', Buffer.from('changed')); expect(f.build).toThrow(/hash mismatch/);
    f = fixture(); f.write(f.candidateRoot, 'unused.bin', Buffer.from('unused')); f.candidate.files.push({ name: 'unused.bin', bytes: 6, sha256: sha256('unused') }); f.updateCandidate(); expect(f.build).toThrow(/Unused saved candidate pins/);
  });
  it('rejects saved-file and ancestor symlinks even when target bytes match', () => {
    const f = fixture(), outside = path.join(makeRoot(), 'enamel.png'); writeFileSync(outside, 'saved enamel');
    rmSync(path.join(f.candidateRoot, 'textures/enamel.png')); symlinkSync(outside, path.join(f.candidateRoot, 'textures/enamel.png')); expect(f.build).toThrow(/Symlink content dependency/);
    rmSync(path.join(f.candidateRoot, 'textures'), { recursive: true }); symlinkSync(path.dirname(outside), path.join(f.candidateRoot, 'textures')); expect(f.build).toThrow(/Symlink content dependency/);
  });
  it.each(['../cab.bin', '/outside.bin', 'https://example.com/cab.bin', 'missing.bin'])('rejects external or unpinned glTF URI %s before reading it', uri => {
    const f = fixture(); f.updateSavedGltf(gltf => { gltf.buffers[0].uri = uri; }); expect(f.build).toThrow(/Unsafe saved dependency|Unpinned saved dependency/);
  });
  it('rejects source references outside the source family and unpinned train documents before reading', () => {
    let f = fixture(); f.source.variants.r46.trainUrl = '/content/trains/other/missing.json'; f.write(f.publicRoot, '/content/trains/r46/manifest.json', bytes(f.source)); expect(f.build).toThrow(/External source dependency/);
    f = fixture(); f.source.variants.r46.trainUrl = '/content/trains/r46/missing.json'; f.write(f.publicRoot, '/content/trains/r46/manifest.json', bytes(f.source)); expect(f.build).toThrow(/Unpinned content dependency/);
  });
  it('rejects changed source documents and stale source-bound mappings', () => {
    let f = fixture(); f.write(f.publicRoot, f.source.variants.r46.trainUrl, bytes({ changed: true })); expect(f.build).toThrow(/hash mismatch/);
    f = fixture(); f.candidate.variants.r46.trainSha256 = '0'.repeat(64); f.updateCandidate(); expect(f.build).toThrow(/Stale R46 source mapping/);
  });
  it('rejects duplicate identities and incomplete configuration coverage', () => {
    let f = fixture(); f.candidate.variants['train-r46-4-car'].remasteredId = f.candidate.variants.r46.remasteredId; f.updateCandidate(); expect(f.build).toThrow(/duplicate remastered configuration/);
    f = fixture(); delete f.candidate.variants['train-r46-4-car']; f.updateCandidate(); expect(f.build).toThrow(/Incomplete R46 source configuration mapping/);
  });
  it.each(['subject', 'kind', 'range', 'node', 'duplicate-node'])('rejects invalid candidate controls: %s', problem => {
    const f = fixture(), control: any = f.candidate.controls[0];
    if (problem === 'subject') control.subject = { kind: 'invented-plugin' };
    if (problem === 'kind') control.kind = 'expression';
    if (problem === 'range') control.maximum = control.minimum;
    if (problem === 'node') control.node = 'missing';
    if (problem === 'duplicate-node') f.updateSavedGltf(gltf => gltf.nodes.push({ name: 'r46/controller' }));
    f.updateCandidate(); expect(f.build).toThrow(/saved cab control/);
  });
  it('rejects a controller range that changes source notches', () => {
    const f = fixture(); f.candidate.controls[0].maximum = 4; f.updateCandidate(); expect(f.build).toThrow(/Source controller range mismatch/);
  });
  it('rejects source asset symlinks even when bytes match', () => {
    const f = fixture(), url = f.source.variants.r46.assets.recording.url, outside = path.join(makeRoot(), 'recording.wav');
    writeFileSync(outside, f.sourceFiles.get(url)!); rmSync(path.join(f.publicRoot, url)); symlinkSync(outside, path.join(f.publicRoot, url)); expect(f.build).toThrow(/Symlink content dependency/);
  });
  it('rejects an existing remastered launch that broadens its source configuration’s compatibility', () => {
    const f = fixture(); (f.catalog.launches as any[]).push({ ...f.catalog.launches[1], id: 'unexpected', trainId: 'r46-remastered', trainManifestUrl: '/content/trains/r46-remastered/manifest.json', trainFamilyId: 'r46-remastered' }); f.write(f.publicRoot, '/content/catalog.json', bytes(f.catalog)); expect(f.build).toThrow(/Unexpected R46 route pairing/);
  });
});
