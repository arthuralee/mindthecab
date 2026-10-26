import type {ContentLibrary} from '../../src/content/library';
import {consolidateR46Configurations} from './r46Configurations';

/** Arthur accepted the A246 replacement and requested retirement on 25 October 2026.
 * Raw import inputs remain available; apply this policy when the saved replacement
 * is present so source-only conversion fixtures need no remastered assets. */
export const approvedTrainRetirements = [{
  familyId:'a246', sourceIds:['a246','train-island-line-a246'], replacementId:'a246-remastered',
}];

export function applyApprovedTrainRetirements(input:ContentLibrary):ContentLibrary {
  let catalog=input;
  for(const retirement of approvedTrainRetirements){
    const replacement=catalog.trains.find(train=>train.id===retirement.replacementId);
    if(!replacement || replacement.availability==='unsupported')continue;
    if(!catalog.trains.some(train=>retirement.sourceIds.includes(train.id))&&!catalog.launches.some(launch=>retirement.sourceIds.includes(launch.trainId)))continue;
    if(!retirement.sourceIds.every(id=>replacement.remasterOfTrainIds?.includes(id)))throw Error('Replacement must explicitly inherit every retired configuration');
    const replaced=new Set(retirement.sourceIds);
    catalog={...catalog,trains:catalog.trains.filter(train=>!replaced.has(train.id)),launches:catalog.launches.map(launch=>{
      if(!replaced.has(launch.trainId))return launch;
      if(!replacement.manifestUrl||!launch.routeManifestUrl)throw Error('Retirement requires canonical route and replacement train owners');
      return {...launch,trainId:replacement.id,trainFamilyId:replacement.familyId??replacement.id,trainManifestUrl:replacement.manifestUrl,
        title:`${catalog.routes.find(route=>route.id===launch.routeId)?.title??launch.routeId} · ${replacement.title}`,
        description:launch.description.replace(/Source 2D cab\./g,'Saved remastered A246 cab.'),
        ...(launch.scenarioOverride?.scenario?{scenarioOverride:{...launch.scenarioOverride,scenario:{...launch.scenarioOverride.scenario,trainId:replacement.id}}}:{}),
      };
    })};
  }
  return consolidateR46Configurations(catalog);
}
