/** Saved content-only announcement authoring and guarded family publication. */
import assert from 'node:assert/strict';
import {cpSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {localRead, savedName, sha256} from './saved-inputs';
import {composeAnnouncements, pcm16Wav} from '../audio/compose-announcements';
import {verifyCanonicalContent} from './verify';

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const parse = (root: string, name: string) => JSON.parse(localRead(root, name).toString());
const audioKeys = ['arrivalAssetId', 'departureAssetId', 'departureSoundDurationSeconds'];
export function withoutStationAudio(stops: any[]) {
  return stops.map(stop => Object.fromEntries(Object.entries(stop).filter(([key]) => !audioKeys.includes(key))));
}
export interface AnnouncementLayerPlan {
  schemaVersion: 1; id: string; sourceUrl: string; sourceCommit: string; reviewStatus: string; limitations: string[];
  sequenceUpdate?: {previousCandidateSha256: string; reason: string};
  sources: Record<string, {file: string; sha256: string; gitBlobSha1?: string; text: string}>;
  sequences: Record<string, {parts: string[]; gapMilliseconds: number; purpose: string}>;
  families: {id: string; variants: {
    id: string; sourceSha256: string; stops: any[];
    baselineCues: {id: string; positionMeters: number; sourceLine: number; sourceSha256: string}[];
    removeCueIds: string[];
    stationBindings: {stopId: string; previousArrivalSha256: string | null; previousDepartureSha256: string | null; arrivalSequence: string; departureSequence?: string}[];
    cues: {id: string; positionMeters: number; sourceLine: number; sequence: string}[];
    retainedCues?: {id: string; positionMeters: number; sourceLine: number; assetId: string; sourceSha256: string; reason: string}[];
  }[]}[];
}
function readPlan(file: string): AnnouncementLayerPlan {
  const plan = JSON.parse(readFileSync(file, 'utf8')) as AnnouncementLayerPlan;
  assert(plan.schemaVersion === 1 && /^[a-z0-9][a-z0-9-]*$/.test(plan.id) && plan.families.length, 'Invalid announcement layer');
  for (const family of plan.families) {
    savedName(family.id); assert(!family.id.includes('/'), 'Invalid family');
    assert.equal(new Set(family.variants.map(v => v.id)).size, family.variants.length, 'Duplicate variant');
  }
  return plan;
}
export function authorAnnouncementLayer(planFile: string, sourceRoot: string, candidateRoot: string) {
  assert(!existsSync(candidateRoot), 'Use a fresh candidate directory');
  const plan = readPlan(planFile), inputs = new Map<string, Buffer>();
  for (const [id, source] of Object.entries(plan.sources)) {
    const bytes = localRead(sourceRoot, source.file);
    assert.equal(sha256(bytes), source.sha256, 'Changed recording ' + id);
    if (source.gitBlobSha1) {
      assert.equal(createHash('sha1').update(Buffer.from('blob ' + bytes.length + '\0')).update(bytes).digest('hex'), source.gitBlobSha1, 'Changed upstream Git blob');
    }
    pcm16Wav(bytes); inputs.set(id, bytes);
  }
  const resources: Record<string, any> = {}, outputs = new Map<string, Buffer>();
  for (const [id, sequence] of Object.entries(plan.sequences)) {
    savedName(id); assert(!id.includes('/'), 'Invalid sequence ID');
    const bytes = composeAnnouncements(sequence.parts.map(part => {assert(inputs.has(part), 'Unknown recording ' + part); return inputs.get(part)!;}), sequence.gapMilliseconds);
    const hash = sha256(bytes), pcm = pcm16Wav(bytes), file = 'audio/' + hash + '.wav';
    resources[id] = {id: 'audio-' + plan.id + '-' + hash.slice(0, 24), file, sha256: hash, bytes: bytes.length,
      durationSeconds: pcm.frames / pcm.rate, sourcePath: plan.sourceUrl + '/sequences/' + id, sourceSha256: hash,
      parts: sequence.parts, gapMilliseconds: sequence.gapMilliseconds, purpose: sequence.purpose};
    outputs.set(file, bytes);
  }
  const candidate = {schemaVersion: 1, planSha256: sha256(readFileSync(planFile)), plan, resources};
  mkdirSync(path.join(candidateRoot, 'audio'), {recursive: true});
  for (const [file, bytes] of outputs) writeFileSync(path.join(candidateRoot, file), bytes);
  writeFileSync(path.join(candidateRoot, 'candidate.json'), json(candidate));
  writeFileSync(path.join(candidateRoot, 'pins.json'), json({candidateSha256: sha256(json(candidate))}));
  return {candidateRoot, candidateSha256: sha256(json(candidate)), sequences: Object.keys(resources).length, uniqueAudio: outputs.size};
}
export function loadAnnouncementCandidate(candidateRoot: string, expectedPlanFile?: string) {
  const bytes = localRead(candidateRoot, 'candidate.json'), pins = parse(candidateRoot, 'pins.json'), candidate = JSON.parse(bytes.toString());
  assert.equal(sha256(bytes), pins.candidateSha256, 'Changed announcement candidate');
  assert.equal(candidate.schemaVersion, 1);
  if (expectedPlanFile) assert.equal(candidate.planSha256, sha256(readFileSync(expectedPlanFile)), 'Announcement plan changed; author a new saved candidate');
  for (const resource of Object.values(candidate.resources) as any[]) {
    const audio = localRead(candidateRoot, resource.file), pcm = pcm16Wav(audio);
    assert(resource.sha256 === sha256(audio) && resource.bytes === audio.length && resource.durationSeconds === pcm.frames / pcm.rate, 'Changed saved announcement audio');
    assert.equal(resource.id, 'audio-' + candidate.plan.id + '-' + resource.sha256.slice(0, 24), 'Invalid announcement identity');
  }
  return {...candidate, candidateSha256: pins.candidateSha256} as {schemaVersion: 1; planSha256: string; plan: AnnouncementLayerPlan; resources: Record<string, any>; candidateSha256: string};
}

export function applyAnnouncementLayer(root: string, candidateRoot: string, options: {expectedPlanFile?: string; previousCandidateRoot?: string; onlyFamily?: string; checkOnly?: boolean} = {}) {
  assert(options.checkOnly || path.resolve(root) !== path.resolve('public'), 'Announcement application requires private staging');
  const candidate = loadAnnouncementCandidate(candidateRoot, options.expectedPlanFile), {plan, resources} = candidate;
  const catalog = parse(root, 'content/catalog.json'), pending = new Map<string, Buffer>(), changes: any[] = [];
  const queue = (name: string, bytes: Buffer) => {savedName(name); if (!existsSync(path.join(root, name)) || !localRead(root, name).equals(bytes)) pending.set(name, bytes);};
  const selected = plan.families.filter(f => !options.onlyFamily || options.onlyFamily === f.id);
  for (const family of selected) {
    const owner = 'content/routes/' + family.id + '/', manifestFile = owner + 'manifest.json';
    if (!existsSync(path.join(root, manifestFile))) continue;
    const manifest = parse(root, manifestFile), pins = new Map<string, any>(manifest.files.map((p: any) => [p.url, p]));
    let sourcePinsChanged = false;
    for (const source of Object.values(plan.sources)) {
      const name = plan.id + '/' + plan.sourceCommit + '/' + source.file;
      const previous = manifest.sources?.find((s: any) => s.path === name);
      if (previous) assert.equal(previous.sha256, source.sha256, 'Conflicting announcement source provenance');
      else {manifest.sources ??= []; manifest.sources.push({path: name, sha256: source.sha256}); sourcePinsChanged = true;}
    }
    assert.deepEqual(Object.keys(manifest.variants).sort(), family.variants.map(v => v.id).sort(), 'Announcement family variants changed');
    const read = (url: string) => {assert(url.startsWith('/' + owner), 'Announcement owner escape'); const bytes = pending.get(url.slice(1)) ?? localRead(root, url.slice(1)), pin = pins.get(url); assert(pin?.sha256 === sha256(bytes) && pin.bytes === bytes.length, 'Changed announcement owner input ' + url); return bytes;};
    const put = (url: string, bytes: Buffer) => {assert(url.startsWith('/' + owner), 'Announcement owner escape'); queue(url.slice(1), bytes); pins.set(url, {url, bytes: bytes.length, sha256: sha256(bytes)});};
    for (const binding of family.variants) {
      const variant = manifest.variants[binding.id], service = JSON.parse(read(variant.serviceUrl).toString());
      assert.equal(service.report.sourceSha256, binding.sourceSha256, 'Announcement route source changed');
      assert.deepEqual(withoutStationAudio(service.serviceStops), binding.stops, 'Announcement station anchors or timetable changed');
      const installed = !!variant.evidence?.['ANNOUNCEMENTS.json'];
      let installedResources = resources, predecessor: ReturnType<typeof loadAnnouncementCandidate> | undefined;
      if (installed) {
        const evidence = JSON.parse(read(variant.evidence['ANNOUNCEMENTS.json']).toString());
        if (evidence.candidateSha256 !== candidate.candidateSha256) {
          assert(options.previousCandidateRoot && plan.sequenceUpdate?.reason, 'A different announcement layer is installed; explicitly rebase');
          predecessor = loadAnnouncementCandidate(options.previousCandidateRoot);
          assert.equal(predecessor.candidateSha256, plan.sequenceUpdate.previousCandidateSha256, 'Changed sequence-update predecessor');
          assert.equal(evidence.candidateSha256, predecessor.candidateSha256, 'Installed layer is not the declared predecessor');
          for (const key of ['id', 'sourceUrl', 'sourceCommit', 'sources', 'families'] as const) assert.deepEqual(plan[key], predecessor.plan[key], 'Sequence update changed source mappings or operating anchors');
          assert.deepEqual(Object.keys(plan.sequences).sort(), Object.keys(predecessor.plan.sequences).sort(), 'Sequence update changed sequence identities');
          applyAnnouncementLayer(root, options.previousCandidateRoot, {onlyFamily: family.id, checkOnly: true});
          installedResources = predecessor.resources;
        }
      }
      const sourceHash = (id: string | undefined) => id ? service.assets[id]?.sourceSha256 : null;
      const cueSignature = (cue: any) => ({id: cue.id, positionMeters: cue.positionMeters, sourceLine: cue.sourceLine, sourceSha256: sourceHash(cue.assetId)});
      const expectedCues = installed ? [...binding.baselineCues.filter(c => !binding.removeCueIds.includes(c.id)), ...binding.cues.map(c => ({id: c.id, positionMeters: c.positionMeters, sourceLine: c.sourceLine, sourceSha256: installedResources[c.sequence].sourceSha256})), ...(binding.retainedCues ?? []).map(({id, positionMeters, sourceLine, sourceSha256}) => ({id, positionMeters, sourceLine, sourceSha256}))].sort((a, b) => a.positionMeters - b.positionMeters || a.id.localeCompare(b.id)) : binding.baselineCues;
      assert.deepEqual(service.announcements.map(cueSignature), expectedCues, 'Announcement cue anchors or recordings changed');
      assert(binding.removeCueIds.every(id => binding.baselineCues.some(c => c.id === id)), 'Unknown removed cue');
      assert.equal(new Set(binding.cues.map(c => c.id)).size, binding.cues.length, 'Duplicate added cue');
      for (const cue of binding.cues) assert(!binding.baselineCues.some(c => c.id === cue.id), 'Added cue conflicts with source');
      const used = new Set<string>();
      const use = (sequence: string) => {
        const resource = resources[sequence]; assert(resource, 'Missing announcement sequence'); used.add(sequence);
        const url = '/' + owner + 'assets/' + path.posix.basename(resource.file);
        const existing = service.assets[resource.id];
        if (existing) {assert.equal(existing.sourceSha256, resource.sourceSha256, 'Conflicting composed announcement'); assert.equal(sha256(read(existing.url)), resource.sha256, 'Changed composed announcement');}
        else service.assets[resource.id] = {id: resource.id, kind: 'audio', url, sourcePath: resource.sourcePath, sourceSha256: resource.sourceSha256, sha256: resource.sha256, bytes: resource.bytes, dependencies: []};
        if (!pins.has(url)) put(url, localRead(candidateRoot, resource.file));
        return resource;
      };
      const applyStop = (stop: any, row: typeof binding.stationBindings[number]) => {
        for (const role of ['arrival', 'departure'] as const) {
          const sequence = role === 'arrival' ? row.arrivalSequence : row.departureSequence, resource = sequence ? resources[sequence] : undefined;
          const previous = role === 'arrival' ? row.previousArrivalSha256 : row.previousDepartureSha256;
          const installedResource = sequence ? installedResources[sequence] : undefined;
          assert.equal(sourceHash(stop[role + 'AssetId']), installed ? installedResource?.sourceSha256 ?? null : previous, 'Conflicting station announcement ' + stop.id);
          if (resource) {stop[role + 'AssetId'] = use(sequence!).id; if (role === 'departure') stop.departureSoundDurationSeconds = resource.durationSeconds;}
          else {delete stop[role + 'AssetId']; if (role === 'departure') delete stop.departureSoundDurationSeconds;}
        }
      };
      for (const row of binding.stationBindings) {const stop = service.serviceStops.find((s: any) => s.id === row.stopId); assert(stop, 'Missing announcement stop'); applyStop(stop, row);}
      const retained = binding.retainedCues ?? [];
      for (const cue of retained) {assert.equal(sourceHash(cue.assetId), cue.sourceSha256, 'Changed retained recording'); assert(!binding.baselineCues.some(c => c.id === cue.id) && !binding.cues.some(c => c.id === cue.id), 'Retained cue conflicts with source');}
      service.announcements = [...service.announcements.filter((c: any) => !binding.removeCueIds.includes(c.id) && !binding.cues.some(next => next.id === c.id) && !retained.some(next => next.id === c.id)), ...binding.cues.map(c => {const {sequence, ...anchor} = c; return {...anchor, assetId: use(sequence).id};}), ...retained.map(({sourceSha256, reason, ...cue}) => cue)].sort((a: any, b: any) => a.positionMeters - b.positionMeters || a.id.localeCompare(b.id));
      // Preserve each launch's non-audio override, including any deliberately different timings.
      for (const launch of catalog.launches.filter((l: any) => l.routeId === binding.id && l.scenarioOverride?.serviceStops)) {
        assert.equal(launch.scenarioOverride.serviceStops.length, binding.stops.length, 'Launch station count changed');
        for (const row of binding.stationBindings) {
          const stop = launch.scenarioOverride.serviceStops.find((s: any) => s.id === row.stopId), anchor = binding.stops.find(s => s.id === row.stopId);
          assert(stop && stop.positionMeters === anchor.positionMeters && stop.sourceLine === anchor.sourceLine, 'Launch station anchor changed');
          applyStop(stop, row);
        }
      }
      const evidenceUrl = '/' + owner + 'variants/' + binding.id + '/ANNOUNCEMENTS.json';
      variant.evidence = {...variant.evidence, 'ANNOUNCEMENTS.json': evidenceUrl};
      put(evidenceUrl, json({schemaVersion: 1, layerId: plan.id, candidateSha256: candidate.candidateSha256, planSha256: candidate.planSha256,
        sourceUrl: plan.sourceUrl, sourceCommit: plan.sourceCommit, reviewStatus: plan.reviewStatus, limitations: plan.limitations, ...(plan.sequenceUpdate ? {sequenceUpdate: plan.sequenceUpdate} : {}),
        sources: plan.sources, sequences: Object.fromEntries([...used].map(id => [id, resources[id]])), stationBindings: binding.stationBindings, cues: binding.cues, retainedCues: retained}));
      const remasterUrl = variant.evidence['REMASTER.md'];
      if (remasterUrl) {
        const notes = read(remasterUrl).toString(), marker = '<!-- announcement-layer:' + plan.id + ':' + candidate.candidateSha256 + ' -->';
        if (!notes.includes(marker)) {
          assert(predecessor || !notes.includes('<!-- announcement-layer:' + plan.id + ':'), 'Different saved announcement notes; explicitly rebase');
          put(remasterUrl, Buffer.from(notes + '\n## Announcement audio\n\n' + marker + '\n\n' + (plan.sequenceUpdate ? plan.sequenceUpdate.reason + '\n\n' : '') + 'Saved card recordings supply ' + binding.stationBindings.length + ' passenger-station arrivals, authored interchange/service sequences, next-stop calls and scheduled departure warnings. The passenger terminus is distinct from any subsequent siding. Existing scenery, timetable, handling, train and environmental recordings remain unchanged; superseded PA bytes are retained as provenance.\n\nSource: ' + plan.sourceUrl + '. Candidate SHA-256: `' + candidate.candidateSha256 + '`. Review: ' + plan.reviewStatus + '. `ANNOUNCEMENTS.json` records the exact recording parts, authored cue positions, preserved radio relocation and limitations. The separate release-review receipt records user acceptance and the recording reuse decision.\n'));
        }
      }
      put(variant.serviceUrl, json(service));
      changes.push({familyId: family.id, variantId: binding.id, stationCalls: binding.stationBindings.length, distanceCalls: binding.cues.length, replacedDistanceCalls: binding.removeCueIds.length});
    }
    const familyChanged = sourcePinsChanged || [...pending.keys()].some(name => name.startsWith(owner));
    if (familyChanged) {manifest.files = [...pins.values()].sort((a, b) => a.url.localeCompare(b.url)); manifest.buildId = sha256(json({variants: manifest.variants, files: manifest.files})).slice(0, 24); queue(manifestFile, json(manifest));}
  }
  queue('content/catalog.json', json(catalog));
  if (options.checkOnly) {assert.equal(pending.size, 0, 'Saved announcement layer is absent or incomplete'); return changes;}
  for (const [name, bytes] of pending) {mkdirSync(path.dirname(path.join(root, name)), {recursive: true}); writeFileSync(path.join(root, name), bytes);}
  return changes;
}

function snapshot(root: string) {
  const names = ['content/catalog.json'];
  for (const kind of ['routes', 'trains']) for (const id of readdirSync(path.join(root, 'content', kind))) {
    const name = `content/${kind}/${id}/manifest.json`; if (existsSync(path.join(root, name))) names.push(name);
  }
  return Object.fromEntries(names.map(name => [name, sha256(readFileSync(path.join(root, name)))]));
}
export function stageAnnouncementLayer(publicRoot: string, candidateRoot: string, work: string, expectedPlanFile?: string, previousCandidateRoot?: string) {
  assert(!existsSync(work), 'Use a fresh private work directory');
  const before = snapshot(publicRoot), candidate = loadAnnouncementCandidate(candidateRoot, expectedPlanFile);
  const families = candidate.plan.families.map(f => f.id).filter(id => existsSync(path.join(publicRoot, 'content/routes', id, 'manifest.json')));
  assert(families.length, 'No announcement families installed');
  const stage = path.join(work, 'public'), archive = path.join(work, 'original-public');
  for (const base of [stage, archive]) {mkdirSync(path.join(base, 'content/routes'), {recursive: true}); mkdirSync(path.join(base, 'content/trains'), {recursive: true}); writeFileSync(path.join(base, 'content/catalog.json'), readFileSync(path.join(publicRoot, 'content/catalog.json')));}
  for (const kind of ['routes', 'trains']) for (const id of readdirSync(path.join(publicRoot, 'content', kind))) {
    const name = `content/${kind}/${id}`;
    if (!existsSync(path.join(publicRoot, name, 'manifest.json'))) continue;
    if (kind === 'routes' && families.includes(id)) for (const base of [stage, archive]) cpSync(path.join(publicRoot, name), path.join(base, name), {recursive: true, mode: constants.COPYFILE_FICLONE});
    else symlinkSync(path.join(publicRoot, name), path.join(stage, name));
  }
  verifyCanonicalContent(stage);
  const changes = applyAnnouncementLayer(stage, candidateRoot, {expectedPlanFile, previousCandidateRoot});
  for (const family of families) {
    const manifest = parse(archive, `content/routes/${family}/manifest.json`);
    for (const variant of Object.values(manifest.variants) as any[]) {
      const previous = parse(archive, variant.serviceUrl.slice(1)), next = parse(stage, variant.serviceUrl.slice(1));
      const strip = (s: any) => {const copy = structuredClone(s); copy.serviceStops = withoutStationAudio(copy.serviceStops); delete copy.announcements; delete copy.assets; return copy;};
      assert.deepEqual(strip(previous), strip(next), 'Non-audio service changed');
      for (const [id, asset] of Object.entries(previous.assets)) assert.deepEqual(next.assets[id], asset, 'Existing asset changed');
    }
  }
  const oldCatalog = parse(archive, 'content/catalog.json'), newCatalog = parse(stage, 'content/catalog.json');
  const stripCatalog = (c: any) => {for (const launch of c.launches) if (launch.scenarioOverride?.serviceStops) launch.scenarioOverride.serviceStops = withoutStationAudio(launch.scenarioOverride.serviceStops); return c;};
  assert.deepEqual(stripCatalog(newCatalog), stripCatalog(oldCatalog), 'Non-audio catalog changed');
  applyAnnouncementLayer(stage, candidateRoot, {expectedPlanFile, checkOnly: true});
  const verification = verifyCanonicalContent(stage); assert.deepEqual(snapshot(publicRoot), before, 'Live content changed during staging');
  const record = {publicRoot, stage, archive, candidateRoot, expectedPlanFile, previousCandidateRoot, candidateSha256: candidate.candidateSha256, families, before, staged: snapshot(stage), changes, verification};
  writeFileSync(path.join(work, 'staging.json'), json(record)); return record;
}
export function activateAnnouncementLayer(work: string) {
  const r = JSON.parse(readFileSync(path.join(work, 'staging.json'), 'utf8'));
  const guard = () => {assert.deepEqual(snapshot(r.publicRoot), r.before, 'Live library changed; restage'); assert.deepEqual(snapshot(r.stage), r.staged, 'Announcement stage changed');};
  guard(); assert.equal(loadAnnouncementCandidate(r.candidateRoot, r.expectedPlanFile).candidateSha256, r.candidateSha256, 'Saved candidate changed');
  if (r.previousCandidateRoot) assert.equal(loadAnnouncementCandidate(r.previousCandidateRoot).candidateSha256, loadAnnouncementCandidate(r.candidateRoot).plan.sequenceUpdate?.previousCandidateSha256, 'Sequence-update predecessor changed');
  applyAnnouncementLayer(r.stage, r.candidateRoot, {expectedPlanFile: r.expectedPlanFile, checkOnly: true});
  const verification = verifyCanonicalContent(r.stage); guard();
  const moved: string[] = [], displaced = path.join(work, 'displaced'); mkdirSync(displaced);
  const catalogFile = path.join(r.publicRoot, 'content/catalog.json'), previousCatalog = readFileSync(catalogFile), temporary = catalogFile + '.announcements.tmp';
  try {
    for (const id of r.families) {const name = 'content/routes/' + id; renameSync(path.join(r.publicRoot, name), path.join(displaced, id)); moved.push(id); renameSync(path.join(r.stage, name), path.join(r.publicRoot, name));}
    writeFileSync(temporary, readFileSync(path.join(r.stage, 'content/catalog.json'))); renameSync(temporary, catalogFile);
  } catch (error) {
    for (const id of moved.reverse()) {const target = path.join(r.publicRoot, 'content/routes', id); rmSync(target, {recursive: true, force: true}); renameSync(path.join(displaced, id), target);}
    writeFileSync(catalogFile, previousCatalog); rmSync(temporary, {force: true}); throw error;
  }
  rmSync(displaced, {recursive: true});
  const result = {...r, verification, status: 'locally-active-awaiting-user-listening'}; writeFileSync(path.join(work, 'activation.json'), json(result)); return result;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [command, a, b, c, d, e] = process.argv.slice(2);
  if (command === 'author' && a && b && c) console.log(JSON.stringify(authorAnnouncementLayer(path.resolve(a), path.resolve(b), path.resolve(c))));
  else if (command === 'stage' && a && b && c) {const r = stageAnnouncementLayer(path.resolve(a), path.resolve(b), path.resolve(c), d ? path.resolve(d) : undefined, e ? path.resolve(e) : undefined); console.log(JSON.stringify({stage: r.stage, changes: r.changes, verification: r.verification}));}
  else if (command === 'activate' && a) {const r = activateAnnouncementLayer(path.resolve(a)); console.log(JSON.stringify({status: r.status, verification: r.verification}));}
  else throw Error('Use author <plan.json> <source-root> <new-candidate> | stage <public-root> <candidate> <new-work> [plan.json] [previous-candidate] | activate <work>');
}
