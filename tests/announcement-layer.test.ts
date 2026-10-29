import {afterEach, expect, it} from 'vitest';
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {composeAnnouncements, pcm16Wav} from '../tools/audio/compose-announcements';
import {authorAnnouncementLayer, applyAnnouncementLayer, stageAnnouncementLayer, activateAnnouncementLayer, withoutStationAudio, type AnnouncementLayerPlan} from '../tools/content/announcement-layer';
import {sha256} from '../tools/content/saved-inputs';
import {aggregateFamilyContent} from '../tools/content/families';
import {verifyCanonicalContent} from '../tools/content/verify';

const directories: string[] = [];
afterEach(() => {for (const dir of directories.splice(0)) rmSync(dir, {recursive: true, force: true});});
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const put = (file: string, value: unknown) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
function wav(rate = 16000) {
  const b = Buffer.alloc(44 + 320); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(320, 40);
  for (let i = 0; i < 160; i++) b.writeInt16LE(i % 2 ? 1000 : -1000, 44 + i * 2);
  return b;
}
function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'announcement-layer-')); directories.push(root);
  const publicRoot = path.join(root, 'public'), source = path.join(root, 'recordings'), candidate = path.join(root, 'candidate'), planFile = path.join(root, 'plan.json');
  cpSync(path.resolve('fixtures/development'), publicRoot, {recursive: true}); mkdirSync(source);
  const bytes = wav(); writeFileSync(path.join(source, 'call.wav'), bytes);
  const owner = path.join(publicRoot, 'content/routes/harbour-test'), serviceFile = path.join(owner, 'service.json'), service = read(serviceFile);
  const catalogFile = path.join(publicRoot, 'content/catalog.json'), catalog = read(catalogFile);
  catalog.launches[0].scenarioOverride = {serviceStops: structuredClone(service.serviceStops)};
  catalog.launches[0].scenarioOverride.serviceStops[0].dwellSeconds = 3;
  put(catalogFile, catalog);
  const plan: AnnouncementLayerPlan = {schemaVersion: 1, id: 'test-pa', sourceUrl: 'https://example.org/recordings', sourceCommit: 'pinned', reviewStatus: 'awaiting-user-listening', limitations: [],
    sources: {one: {file: 'call.wav', sha256: sha256(bytes), text: 'Test tone'}},
    sequences: {station: {parts: ['one', 'one'], gapMilliseconds: 250, purpose: 'station'}, next: {parts: ['one'], gapMilliseconds: 0, purpose: 'next'}},
    families: [{id: 'harbour-test', variants: [{id: service.id, sourceSha256: service.report.sourceSha256, stops: withoutStationAudio(service.serviceStops), baselineCues: [], removeCueIds: [],
      stationBindings: service.serviceStops.map((s: any) => ({stopId: s.id, previousArrivalSha256: null, previousDepartureSha256: null, arrivalSequence: 'station'})),
      cues: [{id: 'new-next', positionMeters: 100, sourceLine: 0, sequence: 'next'}]}]}]};
  put(planFile, plan); authorAnnouncementLayer(planFile, source, candidate);
  return {root, publicRoot, source, candidate, planFile, serviceFile, owner, catalogFile, service, catalog};
}
it('joins complete PCM recordings exactly, with silence between them, and rejects incompatible inputs', () => {
  const a = wav(), b = composeAnnouncements([a, a], 250), decoded = pcm16Wav(b);
  expect(decoded.frames).toBe(4320); expect(decoded.data.subarray(0, 320)).toEqual(pcm16Wav(a).data);
  expect(decoded.data.subarray(320, 8320).every(v => v === 0)).toBe(true);
  expect(decoded.data.subarray(8320)).toEqual(pcm16Wav(a).data);
  expect(() => composeAnnouncements([a, wav(8000)], 250)).toThrow('formats differ');
  expect(() => pcm16Wav(a.subarray(0, 50))).toThrow('Truncated');
});
it('preserves source operations, assets and launch overrides, and survives family reaggregation without rewriting', () => {
  const f = fixture(), oldTrain = readFileSync(path.join(f.publicRoot, 'content/trains/test-emu/manifest.json'));
  applyAnnouncementLayer(f.publicRoot, f.candidate, {expectedPlanFile: f.planFile});
  const next = read(f.serviceFile), {assets, announcements, serviceStops, ...rest} = next;
  expect(rest).toEqual(Object.fromEntries(Object.entries(f.service).filter(([k]) => !['assets', 'announcements', 'serviceStops'].includes(k))));
  for (const [id, asset] of Object.entries(f.service.assets)) expect(assets[id]).toEqual(asset);
  expect(read(f.catalogFile).launches[0].scenarioOverride.serviceStops[0].dwellSeconds).toBe(3);
  expect(serviceStops.every((s: any) => s.arrivalAssetId)).toBe(true);
  expect(readFileSync(path.join(f.publicRoot, 'content/trains/test-emu/manifest.json'))).toEqual(oldTrain);
  const once = readFileSync(path.join(f.owner, 'manifest.json'));
  applyAnnouncementLayer(f.publicRoot, f.candidate, {checkOnly: true});
  expect(readFileSync(path.join(f.owner, 'manifest.json'))).toEqual(once);
  const aggregated = path.join(f.root, 'aggregated'); aggregateFamilyContent(f.publicRoot, aggregated);
  verifyCanonicalContent(aggregated);
  expect(() => applyAnnouncementLayer(aggregated, f.candidate, {checkOnly: true})).not.toThrow();
});
it('refuses changed recordings, saved outputs, station anchors and conflicting launch bindings', () => {
  const f = fixture(); writeFileSync(path.join(f.source, 'call.wav'), wav(8000));
  expect(() => authorAnnouncementLayer(f.planFile, f.source, path.join(f.root, 'other'))).toThrow('Changed recording');
  const s = read(f.serviceFile); s.serviceStops[1].positionMeters++;
  put(f.serviceFile, s); const manifestFile = path.join(f.owner, 'manifest.json'), manifest = read(manifestFile), bytes = readFileSync(f.serviceFile);
  Object.assign(manifest.files.find((p: any) => p.url.endsWith('/service.json')), {bytes: bytes.length, sha256: sha256(bytes)}); put(manifestFile, manifest);
  expect(() => applyAnnouncementLayer(f.publicRoot, f.candidate)).toThrow('station anchors');
  const g = fixture(); applyAnnouncementLayer(g.publicRoot, g.candidate);
  const catalog = read(g.catalogFile); catalog.launches[0].scenarioOverride.serviceStops[0].arrivalAssetId = 'wrong'; put(g.catalogFile, catalog);
  expect(() => applyAnnouncementLayer(g.publicRoot, g.candidate)).toThrow('Conflicting station');
  const candidate = read(path.join(g.candidate, 'candidate.json')), resource = Object.values(candidate.resources)[0] as any;
  writeFileSync(path.join(g.candidate, resource.file), wav());
  expect(() => applyAnnouncementLayer(g.publicRoot, g.candidate)).toThrow('Changed saved announcement');
});
it('guards scoped activation against concurrent edits, retains a backup, and verifies an unchanged stage', () => {
  const f = fixture(), work = path.join(f.root, 'work'); stageAnnouncementLayer(f.publicRoot, f.candidate, work, f.planFile);
  const file = path.join(f.publicRoot, 'content/trains/test-emu/manifest.json'), original = readFileSync(file);
  const train = read(file); train.title += ' concurrent'; put(file, train);
  expect(() => activateAnnouncementLayer(work)).toThrow('Live library changed');
  expect(read(f.serviceFile).serviceStops[0].arrivalAssetId).toBeUndefined();
  writeFileSync(file, original); const result = activateAnnouncementLayer(work);
  expect(result.status).toBe('locally-active-awaiting-user-listening');
  expect(read(path.join(work, 'original-public/content/routes/harbour-test/service.json')).serviceStops[0].arrivalAssetId).toBeUndefined();
  expect(read(f.serviceFile).serviceStops[0].arrivalAssetId).toBeTruthy(); verifyCanonicalContent(f.publicRoot);
});
it('updates sequences only from a verified named predecessor, preserving trigger bindings and original assets', () => {
  const f = fixture(); applyAnnouncementLayer(f.publicRoot, f.candidate);
  const before = read(f.serviceFile), plan = read(f.planFile), old = read(path.join(f.candidate, 'pins.json')).candidateSha256;
  plan.sequenceUpdate = {previousCandidateSha256: old, reason: 'Adjust the saved speech join.'};
  plan.sequences.station.gapMilliseconds = 125;
  const planFile = path.join(f.root, 'next-plan.json'), next = path.join(f.root, 'next'); put(planFile, plan);
  authorAnnouncementLayer(planFile, f.source, next);
  expect(() => applyAnnouncementLayer(f.publicRoot, next)).toThrow('explicitly rebase');
  expect(read(f.serviceFile)).toEqual(before);
  const wrong = structuredClone(plan); wrong.sequenceUpdate.previousCandidateSha256 = 'wrong';
  const wrongPlan = path.join(f.root, 'wrong-plan.json'), wrongCandidate = path.join(f.root, 'wrong-candidate');
  put(wrongPlan, wrong); authorAnnouncementLayer(wrongPlan, f.source, wrongCandidate);
  expect(() => applyAnnouncementLayer(f.publicRoot, wrongCandidate, {previousCandidateRoot: f.candidate})).toThrow('predecessor');
  applyAnnouncementLayer(f.publicRoot, next, {previousCandidateRoot: f.candidate});
  const after = read(f.serviceFile);
  expect(after.announcements).toEqual(before.announcements);
  expect(withoutStationAudio(after.serviceStops)).toEqual(withoutStationAudio(before.serviceStops));
  expect(after.serviceStops[0].arrivalAssetId).not.toBe(before.serviceStops[0].arrivalAssetId);
  expect(read(f.catalogFile).launches[0].scenarioOverride.serviceStops[0].arrivalAssetId).toBe(after.serviceStops[0].arrivalAssetId);
  for (const [id, asset] of Object.entries(before.assets)) expect(after.assets[id]).toEqual(asset);
  expect(() => applyAnnouncementLayer(f.publicRoot, next, {checkOnly: true})).not.toThrow();
  expect(() => applyAnnouncementLayer(f.publicRoot, f.candidate, {previousCandidateRoot: next})).toThrow();
  verifyCanonicalContent(f.publicRoot);
});
