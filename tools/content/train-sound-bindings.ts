import assert from 'node:assert/strict';
import {cpSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import type {ImportedAsset} from '../../src/content/imported';
import type {TrainFamilyPackage} from '../../src/content/packages';
import type {ImportedTrain} from '../../src/import/train';
import {pinnedRead, savedName, sha256} from './saved-inputs';

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const sourcePath = (value: string) => value.replaceAll('\\', '/').toLowerCase();

/** Resolve saved source-relative sound references against the selected train's own assets. */
export function bindTrainSoundAssets(sounds: ImportedTrain['sounds'], assets: Record<string, ImportedAsset>, sourceRoot = '') {
 const recordings = Object.values(assets).filter(asset => asset.kind === 'audio');
 const prefix = sourcePath(sourceRoot).replace(/\/?$/, '/');
 return Object.fromEntries(Object.entries(sounds).map(([role, reference]) => {
  if (assets[reference]?.kind === 'audio') return [role, reference];
  assert(sourceRoot, 'Sound role needs an explicit asset ID: ' + role);
  const relative = sourcePath(reference);
  savedName(relative);
  const matches = recordings.filter(asset => sourcePath(asset.sourcePath) === prefix + relative);
  assert.equal(matches.length, 1, 'Missing or ambiguous train sound binding: ' + role + ' (' + reference + ')');
  return [role, matches[0].id];
 }));
}

/** Prepare a scoped owner copy for normal package publication. Recording and cab pins stay exact. */
export function stageTrainSoundBindings(sourceRoot: string, stage: string, family: string) {
 assert(/^[a-z0-9][a-z0-9_-]*$/.test(family), 'Invalid train family');
 const key = 'content/trains/' + family;
 const ownerRoot = path.join(sourceRoot, key), destination = path.join(stage, key);
 assert(!existsSync(destination), 'Use a fresh staged train owner');
 const original = readFileSync(path.join(ownerRoot, 'manifest.json'));
 const manifest = JSON.parse(original.toString()) as TrainFamilyPackage;
 assert(manifest.schemaVersion === 2 && manifest.kind === 'train' && manifest.id === family, 'Expected a current train family');
 const pending = new Map<string, Buffer>();
 const changed = [];
 for (const variant of Object.values(manifest.variants)) {
  const prefix = '/' + key + '/';
  assert(variant.trainUrl.startsWith(prefix), 'Train document escapes its owner');
  const name = variant.trainUrl.slice(prefix.length);
  const pin = manifest.files.find(pin => pin.url === variant.trainUrl);
  const bytes = pinnedRead(ownerRoot, name, pin);
  const train: ImportedTrain = JSON.parse(bytes.toString());
  const sounds = bindTrainSoundAssets(train.sounds, variant.assets, variant.presentation?.assetSourcePrefix ?? manifest.presentation?.assetSourcePrefix);
  if (JSON.stringify(sounds) === JSON.stringify(train.sounds)) continue;
  const next = json({...train, sounds});
  Object.assign(pin!, {bytes: next.length, sha256: sha256(next)});
  pending.set(name, next);
  changed.push(variant.id);
 }
 mkdirSync(path.dirname(destination), {recursive: true});
 cpSync(ownerRoot, destination, {recursive: true, force: false, errorOnExist: true});
 for (const [name, bytes] of pending) writeFileSync(path.join(destination, name), bytes);
 if (changed.length) {
  manifest.buildId = sha256(json({variants: manifest.variants, files: manifest.files})).slice(0, 24);
  writeFileSync(path.join(destination, 'manifest.json'), json(manifest));
 }
 return {family, changed, sourceManifestSha256: sha256(original), buildId: manifest.buildId};
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
 const [source, stage, family] = process.argv.slice(2);
 assert(source && stage && family, 'Use <source-public-root> <stage-public-root> <train-family>');
 console.log(JSON.stringify(stageTrainSoundBindings(source, stage, family)));
}
