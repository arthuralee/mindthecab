import {it,expect} from 'vitest';
import {bindStationPlan} from '../tools/remaster/run-station-batch';
import {sha256} from '../tools/content/saved-inputs';
import {stationInteriorReferences} from '../tools/remaster/author-station-lighting';
import {buildTrackBlocks} from '../src/import/track';
it('clips offline interior references at both ends without extending or collapsing the supplied track',()=>{
 const geometry=buildTrackBlocks(Array.from({length:8},()=>({radiusMeters:0,gradient:0,heightMeters:0})));
 const terminal=stationInteriorReferences(geometry,150,200),initial=stationInteriorReferences(geometry,0,50),middle=stationInteriorReferences(geometry,75,125);
 expect(terminal.map(v=>v[2])).toEqual(Array.from({length:21},(_,i)=>100+i*5));
 expect(initial.map(v=>v[2])).toEqual(Array.from({length:21},(_,i)=>i*5));
 expect(middle.map(v=>v[2])).toEqual(Array.from({length:31},(_,i)=>25+i*5));
 expect(stationInteriorReferences(geometry,147,198).at(-1)).toEqual([0,2.5,200]);
 expect(()=>stationInteriorReferences(geometry,150,201)).toThrow('Station range outside');
});
it('binds a later station to the previous saved layer only while its selected bytes remain exact',()=>{
 const bytes=Buffer.from('retained station geometry'),template={sourceManifestSha256:'accepted-base',station:{id:'reviewed-station',platformSide:-1},meshes:[{id:'opaque-mesh-id',sha256:sha256(bytes),bake:true}]},record={manifestSha256:'preceding-verified-layer'},service={assets:{'opaque-mesh-id':{kind:'mesh',url:'/content/routes/owner/assets/pinned.gltf'}}};
 const bound=bindStationPlan(template,record,service,()=>bytes);expect(bound.sourceManifestSha256).toBe(record.manifestSha256);expect(bound.station).toEqual(template.station);expect(template.sourceManifestSha256).toBe('accepted-base');
 expect(()=>bindStationPlan(template,record,service,()=>Buffer.from('changed'))).toThrow('Earlier layer changed a selected station input');
});
