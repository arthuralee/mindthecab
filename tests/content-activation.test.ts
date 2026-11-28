import {cpSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {afterEach, expect, it, vi} from 'vitest';
import {activateFamilyContent} from '../tools/content/families';
import {librarySnapshot} from '../tools/content/activate-owners';
import {verifyCanonicalContent} from '../tools/content/verify';

vi.mock('node:fs', async importOriginal => {
 const fs = await importOriginal<typeof import('node:fs')>();
 return {...fs, renameSync: vi.fn(fs.renameSync)};
});
const files: string[] = [];
afterEach(() => {
 vi.mocked(renameSync).mockReset();
 for (const root of files.splice(0)) rmSync(root, {recursive: true, force: true});
});

function fixture() {
 const root = mkdtempSync(path.join(tmpdir(), 'content-activation-'));
 files.push(root);
 const live = path.join(root, 'live'), stage = path.join(root, 'stage'), backup = path.join(root, 'backup');
 for (const destination of [live, stage]) cpSync('fixtures/development', destination, {recursive: true});
 const catalog = 'content/catalog.json';
 const edit = (directory: string, file: string, update: (value: Record<string, any>) => void) => {
  const target = path.join(directory, file), value = JSON.parse(readFileSync(target, 'utf8'));
  update(value);
  writeFileSync(target, JSON.stringify(value));
 };
 return {live, stage, backup, catalog, edit};
}

it('rejects a launch missing both owner links', () => {
 const {live, catalog, edit} = fixture();
 edit(live, catalog, value => {
  delete value.launches[0].routeManifestUrl;
  delete value.launches[0].trainManifestUrl;
 });
 expect(() => verifyCanonicalContent(live)).toThrow('family owners');
});

it('refuses stale stages and only replaces changed owners', () => {
 const {live, stage, backup, catalog, edit} = fixture();
 const routeOwner = 'content/routes/harbour-test/manifest.json';
 const before = librarySnapshot(live);
 const inode = statSync(path.join(live, routeOwner)).ino;
 edit(live, catalog, value => {value.routes[0].title = 'Newer title';});
 const newer = librarySnapshot(live);
 expect(() => activateFamilyContent(live, stage, backup, before)).toThrow('Live content changed');
 expect(librarySnapshot(live)).toEqual(newer);
 cpSync(path.join(live, catalog), path.join(stage, catalog));
 edit(stage, 'content/trains/test-emu/manifest.json', value => {value.buildId = 'updated-train';});
 const updated = librarySnapshot(stage);
 activateFamilyContent(live, stage, backup, newer);
 expect(librarySnapshot(live)).toEqual(updated);
 expect(statSync(path.join(live, routeOwner)).ino).toBe(inode);
});

it('restores displaced owners when the catalog switch fails and supports retry', async () => {
 const {live, stage, backup, catalog, edit} = fixture();
 const before = librarySnapshot(live);
 edit(stage, catalog, value => {value.routes[0].title = 'New name';});
 edit(stage, 'content/trains/test-emu/manifest.json', value => {value.buildId = 'updated-train';});
 const updated = librarySnapshot(stage);
 const actual = await vi.importActual<typeof import('node:fs')>('node:fs');
 vi.mocked(renameSync).mockImplementation((from, to) => {
  if (to === path.join(live, catalog)) throw Error('Injected catalog write failure');
  actual.renameSync(from, to);
 });
 expect(() => activateFamilyContent(live, stage, backup, before)).toThrow('Injected catalog write failure');
 expect(librarySnapshot(live)).toEqual(before);
 expect(librarySnapshot(stage)).toEqual(updated);
 vi.mocked(renameSync).mockImplementation(actual.renameSync);
 activateFamilyContent(live, stage, backup, before);
 expect(librarySnapshot(live)).toEqual(updated);
});
