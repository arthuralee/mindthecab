import type {ContentLibrary} from '../../src/content/library';

const four='train-r46-2014-4-car',eight='train-r46-2014-8-car';
/** Verified equivalent source configurations. Keep the top-level formation identities. */
const duplicates:Record<string,string>={
 r46:eight,
 [four+'-56c7cfd45c']:four,
 [eight+'-56c7cfd45c']:four,
 [four+'-f077817f46']:eight,
 [eight+'-f077817f46']:eight,
};
export function canonicalR46TrainId(id:string):string {
 const remastered=id.endsWith('-remastered'),source=remastered?id.slice(0,-11):id;
 return (duplicates[source]??source)+(remastered?'-remastered':'');
}
/** Arthur requested two R46 length choices, 25 October 2026. Preserve cab editions,
 * source packages, every route pairing and legacy launch IDs; only consolidate
 * configurations whose saved operating/panel/audio data was verified equivalent. */
export function consolidateR46Configurations(input:ContentLibrary):ContentLibrary {
 const replacements=new Map(input.trains.filter(t=>t.availability!=='unsupported'&&t.manifestUrl).map(t=>[t.id,t]));
 const canonical=(id:string)=>replacements.has(canonicalR46TrainId(id))?canonicalR46TrainId(id):id;
 return {...input,trains:input.trains.filter(t=>canonical(t.id)===t.id).map(t=>{
  const source=t.id.replace(/-remastered$/,'');
  const title=source===four?'R46 · 4 cars':source===eight?'R46 · 8 cars':undefined;
  return {...t,...(title?{title}:{}),...(t.remasterOfTrainIds?{remasterOfTrainIds:[...new Set(t.remasterOfTrainIds.map(canonical))]}:{})};
 }),launches:input.launches.map(launch=>{
  const id=canonical(launch.trainId),replacement=replacements.get(id);
  if(!replacement||!([four,eight,four+'-remastered',eight+'-remastered'].includes(id)))return launch;
  const title=id.startsWith(four)?'R46 · 4 cars':'R46 · 8 cars';
  return {...launch,trainId:id,trainFamilyId:replacement.familyId??(id.endsWith('-remastered')?'r46-remastered':'r46'),trainManifestUrl:replacement.manifestUrl,
   title:`${input.routes.find(r=>r.id===launch.routeId)?.title??launch.routeId} · ${title}${id.endsWith('-remastered')?' · Remastered cab':''}`,
   ...(launch.scenarioOverride?.scenario?{scenarioOverride:{...launch.scenarioOverride,scenario:{...launch.scenarioOverride.scenario,trainId:id}}}:{}),
  };
 })};
}
