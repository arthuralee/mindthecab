import {it,expect} from 'vitest';
import {bindStationPlan} from '../tools/remaster/run-station-batch';
import {sha256} from '../tools/content/saved-inputs';
it('binds a later station to the previous saved layer only while its selected bytes remain exact',()=>{
 const bytes=Buffer.from('retained station geometry'),template={sourceManifestSha256:'accepted-base',station:{id:'reviewed-station',platformSide:-1},meshes:[{id:'opaque-mesh-id',sha256:sha256(bytes),bake:true}]},record={manifestSha256:'preceding-verified-layer'},service={assets:{'opaque-mesh-id':{kind:'mesh',url:'/content/routes/owner/assets/pinned.gltf'}}};
 const bound=bindStationPlan(template,record,service,()=>bytes);expect(bound.sourceManifestSha256).toBe(record.manifestSha256);expect(bound.station).toEqual(template.station);expect(template.sourceManifestSha256).toBe('accepted-base');
 expect(()=>bindStationPlan(template,record,service,()=>Buffer.from('changed'))).toThrow('Earlier layer changed a selected station input');
});
