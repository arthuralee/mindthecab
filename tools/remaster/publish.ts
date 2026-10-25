import {standardizeIslandOwners} from './standardize';
import {migrateCurrentContent} from '../content/migrate';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveLibraryLaunch, type ContentLibrary } from '../../src/content/library';
import { buildIndependentRemaster, verifyIndependentRemaster, REMASTERED_LAUNCH_ID, REMASTERED_ROUTE_ID, REMASTERED_TRAIN_ID, REMASTERED_LIBRARY_PREFIX } from '../library/remastered';

/** Deterministic registration of the saved Island Line delivery; no asset authoring. */
export async function publishSavedIslandRemaster(publicRoot = path.resolve(process.env.CONTENT_PUBLIC_ROOT??'reference-content/staging/public'), sourceManifestUrl = '/content/remastered/manifest.json', destinationRoot=publicRoot) {
  const catalogPath = path.join(publicRoot, 'content/library/catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as ContentLibrary;
  if (catalog.schemaVersion !== 1) throw new Error('Unsupported content library version.');
  const originalPath = path.join(publicRoot, 'content/island-line/manifest.json');
  const originalBytes = readFileSync(originalPath);
  const manifest = await buildIndependentRemaster(publicRoot, sourceManifestUrl);
  const { service, delivery } = verifyIndependentRemaster(publicRoot);
  if (manifest.id !== REMASTERED_LAUNCH_ID || service.route.id !== REMASTERED_ROUTE_ID || service.scenario.trainId !== REMASTERED_TRAIN_ID) throw new Error('Separate remaster destination identities are required.');
  if (!readFileSync(originalPath).equals(originalBytes)) throw new Error('Original source manifest changed while publishing the remaster.');
  const complete = delivery.worldBindings?.stations?.length === 3;
  const upsert = <T extends { id: string }>(items: T[], item: T) => [...items.filter(existing => existing.id !== item.id), item];
  catalog.routes = upsert(catalog.routes, { id: REMASTERED_ROUTE_ID, title: 'Island Line — Remastered · Sheung Wan → Central → Admiralty', availability: 'supported', sourcePath: 'Saved Island Line remaster', presentation: { theme: 'island', previewImage: '/content/ui/library-island.png', remasterNote: complete ? 'Complete three-stop scenery · source station layouts' : '390–870 m remastered · rest original', badge: complete ? 'Three-stop remaster · candidate' : 'Partial remaster · candidate' } });
  catalog.trains = upsert(catalog.trains, { id: REMASTERED_TRAIN_ID, title: 'MTR A246 — Remastered cab', availability: 'supported', sourcePath: 'Saved published M3 package', remasterOfTrainIds: ['a246', 'train-island-line-a246'] });
  catalog.launches = upsert(catalog.launches, { id: REMASTERED_LAUNCH_ID, title: 'Island Line Remastered · A246 Remastered', routeId: REMASTERED_ROUTE_ID, trainId: REMASTERED_TRAIN_ID, manifestUrl: REMASTERED_LIBRARY_PREFIX + 'manifest.json', description: complete ? 'Saved three-stop Island Line scenery and A246 cab remaster; source handling and recordings retained.' : 'Saved A246 cab and 390–870 m scenery remaster; original scenery continues beyond.', notes: 'Saved candidate; approval status and review evidence remain in the delivery package.', stops: service.serviceStops?.map(stop => stop.name) ?? ['Sheung Wan', 'Central', 'Admiralty'], distanceMeters: 1825, durationSeconds: 235 });
  resolveLibraryLaunch(catalog, REMASTERED_LAUNCH_ID);
  const temporary = `${catalogPath}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(catalog, null, 2) + '\n');
  renameSync(temporary, catalogPath);
  const canonicalCatalog=migrateCurrentContent(publicRoot,'/content/library/catalog.json',destinationRoot,{prepareOwners:standardizeIslandOwners});
  return { manifest, catalog:canonicalCatalog };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await publishSavedIslandRemaster(undefined,undefined,path.resolve('public'));
  console.log(JSON.stringify({ id: result.manifest.id, buildId: result.manifest.buildId, registered: true }));
}
