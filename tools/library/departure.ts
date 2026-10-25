import {createHash} from 'node:crypto';
import type {ImportedService} from '../../src/content/imported';

/** Hash the complete source record, including every placement transform. */
export const placementHash = (placement: unknown) =>
 createHash('sha256').update(JSON.stringify(placement)).digest('hex');
export const departureAssetId = (entry: {targetId:string;id:string}) => `${entry.targetId}--${entry.id}`;

/** Saved departure substitutions always operate on an explicit locked subset. */
export function validateDepartureTargets(service: ImportedService, entries: any[]) {
 const selected = entries.filter(e => e.id.startsWith('departure-'));
 const ids = new Set<string>();
 const placements = new Set<string>();
 for (const entry of selected) {
  if (ids.has(entry.id) || !/^departure-[a-z0-9-]+$/.test(entry.id))
   throw Error(`Duplicate or unsafe departure id ${entry.id}`);
  ids.add(entry.id);
  const asset = service.assets[entry.targetId];
  if (!asset || asset.kind !== 'mesh' || asset.sourcePath !== entry.sourcePath || asset.sourceSha256 !== entry.sourceSha256)
   throw Error(`Stale departure target ${entry.id}`);
  if (!entry.placementIds?.length || !entry.placementHashes || Object.keys(entry.placementHashes).length !== entry.placementIds.length)
   throw Error(`Missing placement locks ${entry.id}`);
  if (service.assets[departureAssetId(entry)]) throw Error(`Departure asset collision ${entry.id}`);
  for (const id of entry.placementIds) {
   const placement = service.placements.find(p => p.id === id);
   // A 1125 m module spans the actual starting cab at 1145 m.
   if (placements.has(id) || !placement || placement.assetId !== entry.targetId ||
       placement.positionMeters < 1125 || placement.positionMeters > 1725 ||
       placementHash(placement) !== entry.placementHashes[id])
    throw Error(`Invalid departure placement ${id}`);
   placements.add(id);
  }
 }
 return selected;
}
