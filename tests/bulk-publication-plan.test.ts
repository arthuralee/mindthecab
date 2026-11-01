import {describe,it,expect} from 'vitest';
import {validatePublicationPlan,assertPublicationSource,assertPublicationFolder,type BulkPublicationPlan} from '../tools/bulk/publication-plan';
const metadata={title:'Route',familyId:'source-family',familyTitle:'Source family',baseFamilyId:'source-family',edition:'original' as const};
const plan=():BulkPublicationPlan=>({schemaVersion:1,scope:'personal-use-local-only',userEvidence:'Publish these saved originals locally.',routes:{route:{sourcePath:'Routes/source/route.csv',sourceSha256:'a'.repeat(64),metadata,trains:[{trainId:'train',reason:'Supplied formation',evidence:'Original source instructions'}]}},trains:{train:{sourcePath:'Trains/source/Train.dat',sourceSha256:'b'.repeat(64),metadata}}});
describe('source-bound publication plans',()=>{
 it('pins identities, source bytes, explicit family metadata and documented compatible pairs',()=>{
  const p=plan();expect(()=>validatePublicationPlan(p)).not.toThrow();expect(()=>assertPublicationSource(p.routes.route,'Routes/source/route.csv','a'.repeat(64))).not.toThrow();
  expect(()=>assertPublicationSource(p.routes.route,'Routes/another/route.csv','a'.repeat(64))).toThrow('source pin');expect(()=>assertPublicationSource(p.trains.train,p.trains.train.sourcePath,'c'.repeat(64))).toThrow('source pin');
  expect(()=>assertPublicationFolder(p.routes.route.trains[0],'C-TRAIN','Trains/package/c-train')).not.toThrow();expect(()=>assertPublicationFolder(p.routes.route.trains[0],'missing','Trains/package/c-train')).toThrow();
 });
 it('rejects unknown pairings, missing evidence, duplicate selections, unsafe families and operating patches',()=>{
  for(const edit of [(p:BulkPublicationPlan)=>p.routes.route.trains.push(p.routes.route.trains[0]),(p:BulkPublicationPlan)=>p.routes.route.trains[0].trainId='unknown',(p:BulkPublicationPlan)=>p.routes.route.trains[0].reason='',(p:BulkPublicationPlan)=>p.routes.route.metadata={...metadata,familyId:'../unsafe'},(p:BulkPublicationPlan)=>(p.trains.train.metadata as any).speed=1]){const p=structuredClone(plan());edit(p);expect(()=>validatePublicationPlan(p)).toThrow();}
 });
});
