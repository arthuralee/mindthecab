import type { ImportedAsset } from '../../src/content/imported';
export interface RemasterOverride { id: string; targetId: string; expectedSourceSha256: string; replacementResourceId: string; reason: string }
/** Reject ambiguous and stale mappings before publishing; never silently retarget by filename. */
export function validateRemasterOverrides(assets: Record<string, ImportedAsset>, overrides: RemasterOverride[]): string[] {
 const errors: string[] = [], seen = new Set<string>();
 for (const o of overrides) {
  if (seen.has(o.targetId)) errors.push(`${o.id}: duplicate override target ${o.targetId}`);
  seen.add(o.targetId);
  const asset = assets[o.targetId];
  if (!asset) errors.push(`${o.id}: missing source target ${o.targetId}; reselect and review the replacement`);
  else if (asset.sourceSha256 !== o.expectedSourceSha256) errors.push(`${o.id}: changed source target ${o.targetId}; expected ${o.expectedSourceSha256}, found ${asset.sourceSha256}; review before rebasing`);
 }
 return errors;
}
export interface RangeOverride {
 id:string; startMeters:number; endMeters:number; resourceId:string;
 placementsSha256:string; targets: { id:string; sourceSha256:string }[];
}

import { createHash } from 'node:crypto';
import type { ImportedService } from '../../src/content/imported';
const digest = (value:unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
/** Capture the complete source dependency closure, including shared texture inputs. */
export function captureRangeOverride(service:ImportedService, range:Pick<RangeOverride,'id'|'startMeters'|'endMeters'|'resourceId'>):RangeOverride {
 const placements=service.placements.filter(p=>p.positionMeters>=range.startMeters&&p.positionMeters<range.endMeters);
 const ids=new Set<string>();
 const visit=(id:string)=>{if(ids.has(id))return;ids.add(id);const asset=service.assets[id];if(!asset)throw Error(`${range.id}: missing source dependency ${id}`);asset.dependencies.forEach(visit)};
 placements.forEach(p=>visit(p.assetId));
 return {...range,placementsSha256:digest(placements),targets:[...ids].sort().map(id=>({id,sourceSha256:service.assets[id].sourceSha256}))};
}
export function validateRangeOverrides(service:ImportedService,ranges:RangeOverride[],replacementIds:Iterable<string>,expectedBounds={startMeters:390,endMeters:870}):string[] {
 const errors:string[]=[], resources=new Set(replacementIds), seen=new Set<string>();
 let previous=expectedBounds.startMeters;
 for(const range of ranges){
  if(seen.has(range.id))errors.push(`${range.id}: duplicate range ID`);seen.add(range.id);
  if(!Number.isFinite(range.startMeters)||!Number.isFinite(range.endMeters)||range.startMeters>=range.endMeters)errors.push(`${range.id}: invalid finite range bounds`);
  if(range.startMeters!==previous)errors.push(`${range.id}: expected contiguous start ${previous}, found ${range.startMeters}`);
  previous=range.endMeters;
  if(!resources.has(range.resourceId))errors.push(`${range.id}: missing replacement resource ${range.resourceId}`);
  errors.push(...validateRemasterOverrides(service.assets,range.targets.map(target=>({id:range.id,targetId:target.id,expectedSourceSha256:target.sourceSha256,replacementResourceId:range.resourceId,reason:'approved range overlay'}))));
  try {
   const current=captureRangeOverride(service,range);
   if(current.placementsSha256!==range.placementsSha256)errors.push(`${range.id}: source placements changed, renamed or missing; review range alignment`);
   const expectedIds=range.targets.map(t=>t.id).sort();
   if(JSON.stringify(current.targets.map(t=>t.id))!==JSON.stringify(expectedIds))errors.push(`${range.id}: source dependency closure changed; review texture/material targets`);
  } catch(error){errors.push(String(error));}
 }
 if(previous!==expectedBounds.endMeters)errors.push(`Range coverage ends ${previous}; expected ${expectedBounds.endMeters}`);
 return errors;
}
