/** Source-bound offline selections. No source-name inference is used when a plan is supplied. */
import type {LibraryItem} from '../../src/content/library';
export interface PublicationMetadata {
 title:string;familyId:string;familyTitle:string;baseFamilyId:string;edition:'original';
 presentation?:Pick<NonNullable<LibraryItem['presentation']>,'city'|'theme'|'shortenedForTesting'>;
}
export interface PublicationSource {sourcePath:string;sourceSha256:string;metadata:PublicationMetadata}
export interface PublicationPair {
 trainId:string;reason:string;evidence:string;
 requiredFolderOverride?:{folder:string;reason:string;evidence:string};
}
export interface BulkPublicationPlan {
 schemaVersion:1;scope:'personal-use-local-only';userEvidence:string;
 routes:Record<string,PublicationSource&{trains:PublicationPair[]}>;
 trains:Record<string,PublicationSource>;
}
const identity=/^[a-z0-9][a-z0-9-]*$/;
export function validatePublicationPlan(plan:BulkPublicationPlan):void {
 if(plan.schemaVersion!==1||plan.scope!=='personal-use-local-only'||!plan.userEvidence?.trim())throw Error('Invalid local publication plan');
 for(const kind of ['routes','trains'] as const){
  if(!plan[kind]||!Object.keys(plan[kind]).length)throw Error('Empty publication selection '+kind);
  for(const [id,source]of Object.entries(plan[kind])){
   const m=source.metadata;
   if(!identity.test(id)||!source.sourcePath||!/^[a-f0-9]{64}$/.test(source.sourceSha256)||!m||!m.title?.trim()||!m.familyTitle?.trim()||!identity.test(m.familyId)||!identity.test(m.baseFamilyId)||m.edition!=='original')throw Error('Invalid publication source/metadata '+id);
   if(Object.keys(m).some(key=>!['title','familyId','familyTitle','baseFamilyId','edition','presentation'].includes(key)))throw Error('Publication metadata cannot alter operating data');
   const p=m.presentation;if(p&&(Object.keys(p).some(key=>!['city','theme','shortenedForTesting'].includes(key))||p.city!==undefined&&typeof p.city!=='string'||p.theme!==undefined&&!['blue','red','orange'].includes(p.theme)||p.shortenedForTesting!==undefined&&typeof p.shortenedForTesting!=='boolean'))throw Error('Invalid publication presentation '+id);
  }
 }
 for(const [id,route]of Object.entries(plan.routes)){
  if(!route.trains?.length||new Set(route.trains.map(pair=>pair.trainId)).size!==route.trains.length)throw Error('Missing or duplicate authored train pairing '+id);
  for(const pair of route.trains){
   if(!plan.trains[pair.trainId]||!pair.reason?.trim()||!pair.evidence?.trim())throw Error('Unpinned or undocumented train pairing '+id);
   const override=pair.requiredFolderOverride;if(override&&(!override.folder?.trim()||!override.reason?.trim()||!override.evidence?.trim()))throw Error('Undocumented source-folder override '+id);
  }
 }
}
export function assertPublicationSource(expected:PublicationSource,path:string,sha256:string|undefined):void {
 if(expected.sourcePath!==path||expected.sourceSha256!==sha256)throw Error('Changed publication source pin '+path);
}
export function assertPublicationFolder(pair:PublicationPair,requiredFolder:string|undefined,assetRoot:string):void {
 const actual=assetRoot.replaceAll('\\','/').replace(/\/$/,'').split('/').at(-1)!;
 if(!requiredFolder||actual.toLowerCase()===requiredFolder.replaceAll('\\','/').replace(/\/$/,'').toLowerCase()){
  if(pair.requiredFolderOverride)throw Error('Stale or unnecessary source-folder override');return;
 }
 if(pair.requiredFolderOverride?.folder!==requiredFolder)throw Error('Authored train does not match required source folder '+requiredFolder);
}
