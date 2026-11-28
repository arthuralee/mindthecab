import assert from 'node:assert/strict';
import {existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {sha256} from './saved-inputs';

const ownerKeyPattern = /^(routes|trains)\/[a-z0-9][a-z0-9_-]*$/;

export function ownerHashes(root: string): Record<string, string> {
 const hashes: Record<string, string> = {};
 for (const kind of ['routes', 'trains']) {
  const directory = path.join(root, 'content', kind);
  if (!existsSync(directory)) continue;
  for (const id of readdirSync(directory).sort()) {
   const key = kind + '/' + id;
   const manifest = path.join(directory, id, 'manifest.json');
   if (!existsSync(manifest)) continue;
   assert(ownerKeyPattern.test(key), 'Invalid owner path: ' + key);
   hashes[key] = sha256(readFileSync(manifest));
  }
 }
 return hashes;
}

export function librarySnapshot(root: string) {
 const file = path.join(root, 'content/catalog.json');
 return {catalog: existsSync(file) ? sha256(readFileSync(file)) : null, owners: ownerHashes(root)};
}

type OwnerChange = {key: string; operation: 'add' | 'replace' | 'remove'; backupName?: string};

/** Activate already verified material. The caller supplies the saved input and stage guards. */
export function activateOwners(options: {
 root: string;
 stage: string;
 backup: string;
 changes: OwnerChange[];
 guard: () => void;
 catalog?: boolean;
}) {
 const {root, stage, backup, changes, guard, catalog = true} = options;
 const liveContent = path.join(root, 'content');
 const stageContent = path.join(stage, 'content');
 const liveCatalog = path.join(liveContent, 'catalog.json');
 const lock = path.join(root, '.content-activation');
 const temporary = path.join(lock, 'catalog.json');
 assert(path.resolve(root) !== path.resolve(stage), 'Activation stage must be separate');
 assert.equal(new Set(changes.map(change => change.key)).size, changes.length, 'Duplicate owner change');
 assert.equal(new Set(changes.map(change => change.backupName ?? change.key)).size, changes.length, 'Duplicate owner backup');
 mkdirSync(root, {recursive: true});
 try {
  mkdirSync(lock);
 } catch (error) {
  if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw Error('Another content activation is in progress.');
  throw error;
 }
 const moved: {live: string; staged: string; saved: string; oldMoved: boolean; installed: boolean}[] = [];
 try {
  guard();
  const previousCatalog = existsSync(liveCatalog) ? readFileSync(liveCatalog) : null;
  const nextCatalog = catalog ? readFileSync(path.join(stageContent, 'catalog.json')) : null;
  for (const {key, operation, backupName} of changes) {
   assert(ownerKeyPattern.test(key), 'Invalid owner path: ' + key);
   assert(backupName === undefined || /^[a-z0-9][a-z0-9_-]*$/.test(backupName), 'Invalid owner backup name');
   const live = path.join(liveContent, key), staged = path.join(stageContent, key), saved = path.join(backup, backupName ?? key);
   assert.equal(existsSync(live), operation !== 'add', 'Live owner changed: ' + key);
   assert(!existsSync(saved), 'Owner backup already exists: ' + key);
   if (operation !== 'remove') assert(lstatSync(staged).isDirectory(), 'Staged owner must be a real directory: ' + key);
  }
  mkdirSync(backup, {recursive: true});
  if (previousCatalog) {
   const backupCatalog = path.join(backup, 'catalog.json');
   if (existsSync(backupCatalog)) assert.deepEqual(readFileSync(backupCatalog), previousCatalog, 'Catalog backup differs from live catalog');
   else writeFileSync(backupCatalog, previousCatalog, {flag: 'wx'});
  }
  if (nextCatalog) writeFileSync(temporary, nextCatalog, {flag: 'wx'});
  guard();
  for (const {key, operation, backupName} of changes) {
   const entry = {live: path.join(liveContent, key), staged: path.join(stageContent, key), saved: path.join(backup, backupName ?? key), oldMoved: false, installed: false};
   moved.push(entry);
   if (operation !== 'add') {
    mkdirSync(path.dirname(entry.saved), {recursive: true});
    renameSync(entry.live, entry.saved);
    entry.oldMoved = true;
   }
   if (operation !== 'remove') {
    mkdirSync(path.dirname(entry.live), {recursive: true});
    renameSync(entry.staged, entry.live);
    entry.installed = true;
   }
  }
  const actual = existsSync(liveCatalog) ? readFileSync(liveCatalog) : null;
  assert.deepEqual(actual, previousCatalog, 'Live catalog changed during activation');
  if (nextCatalog) renameSync(temporary, liveCatalog);
 } catch (error) {
  const rollbackErrors: unknown[] = [];
  for (const entry of moved.reverse()) {
   try {
    if (entry.installed) renameSync(entry.live, entry.staged);
    if (entry.oldMoved) renameSync(entry.saved, entry.live);
   } catch (rollbackError) {
    rollbackErrors.push(rollbackError);
   }
  }
  if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], 'Content activation and rollback failed. Recover from ' + backup);
  throw error;
 } finally {
  rmSync(lock, {recursive: true, force: true});
 }
}
