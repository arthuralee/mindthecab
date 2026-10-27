import type {ContentLibrary} from '../../src/content/library';
import {consolidateR46Configurations} from './r46Configurations';

/** User-requested retirements, with the decision date recorded per replacement.
 * Raw import inputs remain available; apply this policy when the saved replacement
 * is present so source-only conversion fixtures need no remastered assets. */
export const approvedTrainRetirements: {
  familyId:string; sourceIds:string[]; replacementId:string; description:string; userEvidence:string; preserveReviewStatus?:boolean;
}[] = [{
  familyId:'a246', sourceIds:['a246','train-island-line-a246'], replacementId:'a246-remastered',
  description:'Saved remastered A246 cab.',
  userEvidence:'Arthur: MTR A246 remastered is up to par; delete the non-remastered version (25 October 2026).',
},{
  familyId:'lt1973', sourceIds:['train-lt1973'], replacementId:'train-lt1973-remastered',
  description:'Saved remastered 1973 Stock cab.',
  userEvidence:'Arthur: for Piccadilly Line 1973 Stock, keep the remastered one only; it looks great; delete the non-remastered one (25 October 2026).',
},{
  familyId:'train-trt-c341', sourceIds:['train-trt-c341'], replacementId:'train-trt-c341-remastered',
  description:'Saved photoreal C341 cab with corrected driver viewpoint.', preserveReviewStatus:true,
  userEvidence:'Arthur: yea, dont think we need to keep the non remastered train anymore (26 October 2026), after reviewing the remastered C341 and its rightward viewpoint correction.',
},...['4','8'].map(length=>({
  familyId:'r46', sourceIds:[`train-r46-2014-${length}-car`], replacementId:`train-r46-2014-${length}-car-remastered`,
  description:'Saved photographic R46 cab with upper extension.', preserveReviewStatus:true,
  userEvidence:'Arthur: i think we can delete the unremastered R46 trains? (26 October 2026). Keep both remastered formations; this retirement does not record a new visual/listening review.',
}))];

export function applyApprovedTrainRetirements(input:ContentLibrary):ContentLibrary {
  // Normalize historical duplicate IDs before retiring each distinct formation.
  let catalog=consolidateR46Configurations(input);
  for(const retirement of approvedTrainRetirements){
    const replacement=catalog.trains.find(train=>train.id===retirement.replacementId);
    if(!replacement || replacement.availability==='unsupported')continue;
    if(!catalog.trains.some(train=>retirement.sourceIds.includes(train.id))&&!catalog.launches.some(launch=>retirement.sourceIds.includes(launch.trainId)))continue;
    if(!retirement.sourceIds.every(id=>replacement.remasterOfTrainIds?.includes(id)))throw Error('Replacement must explicitly inherit every retired configuration');
    const replaced=new Set(retirement.sourceIds);
    catalog={...catalog,trains:catalog.trains.filter(train=>!replaced.has(train.id)).map(train=>!retirement.preserveReviewStatus&&train.id===replacement.id&&train.presentation?.badge?.includes('candidate')?{...train,presentation:{...train.presentation,badge:train.presentation.badge.replace(' · candidate','')}}:train),launches:catalog.launches.map(launch=>{
      if(!replaced.has(launch.trainId))return launch;
      if(!replacement.manifestUrl||!launch.routeManifestUrl)throw Error('Retirement requires canonical route and replacement train owners');
      return {...launch,trainId:replacement.id,trainFamilyId:replacement.familyId??replacement.id,trainManifestUrl:replacement.manifestUrl,
        title:`${catalog.routes.find(route=>route.id===launch.routeId)?.title??launch.routeId} · ${replacement.title}`,
        description:launch.description.replace(/Source 2D cab\./g,retirement.description),
        ...(launch.scenarioOverride?.scenario?{scenarioOverride:{...launch.scenarioOverride,scenario:{...launch.scenarioOverride.scenario,trainId:replacement.id}}}:{}),
      };
    })};
  }
  return consolidateR46Configurations(catalog);
}
