import {describe,it,expect} from 'vitest';
import {fullIslandAppearance} from '../tools/remaster/islandFull';
import type {ImportedService} from '../src/content/imported';
const fixture=()=>{
 const codes=['shw','cen','adm','wac','cab','tih','foh','nop','qub'];
 const service={route:{segments:[{lengthMeters:7900}]},serviceStops:[{id:'siding',name:'Siding',positionMeters:0},...codes.map((id,i)=>({id,name:id,positionMeters:225+i*800+20}))],assets:{},placements:[]} as unknown as ImportedService;
 for(const [i,id]of codes.entries()){service.assets[id]={id,kind:'mesh',sourcePath:`source/${id}_003.b3d`} as any;service.placements.push({id,assetId:id,positionMeters:225+i*800} as any);}
 return service;
};
describe('full Island source envelopes',()=>{
 it('retains full source extent and source station identities, with geometry-reviewed platform sides',()=>{
  const source=fixture(),appearance=fullIslandAppearance(source);
  expect([appearance.startMeters,appearance.endMeters]).toEqual([0,7900]);
  expect(appearance.stations.map(s=>s.id)).toEqual(source.serviceStops.slice(1).map(s=>s.id));
  expect(appearance.stations.map(s=>s.side)).toEqual([-1,-1,-1,1,-1,-1,1,1,1]);
  expect(appearance.stations[3]).toMatchObject({startMeters:2625,endMeters:2650,stopMeters:2645});
 });
 it('rejects missing station meshes, new station inventories and shifted operational stops',()=>{
  const missing=fixture();missing.placements.shift();expect(()=>fullIslandAppearance(missing)).toThrow('Missing source station meshes');
  const expanded=fixture();expanded.serviceStops.push({...expanded.serviceStops.at(-1)!,id:'new'});expect(()=>fullIslandAppearance(expanded)).toThrow('inventory changed');
  const shifted=fixture();shifted.serviceStops[4].positionMeters+=50;expect(()=>fullIslandAppearance(shifted)).toThrow('outside source envelope');
 });
});
