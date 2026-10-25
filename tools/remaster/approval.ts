import { readFile,readdir,writeFile } from 'node:fs/promises';
import { sha256 } from './package';
/** Review metadata describes a candidate; exporting never grants new artistic approval. */
export async function recordExportCandidate(browserVersion:string,directory='reference-content/remaster/approved') {
 const source=JSON.parse(await readFile(`${directory}/provenance.json`,'utf8'));
 let approvedSource=source;
 try { approvedSource=JSON.parse(await readFile('reference-content/remaster/approved/approval.json','utf8')).sourceStudy.hashes; } catch { /* First export: source study authority is stated separately from candidate status. */ }
 const rangeBytes=await readFile(`${directory}/ranges.json`);
 const sourceRanges={sha256:sha256(rangeBytes),ranges:JSON.parse(rangeBytes.toString('utf8'))};
 const exporterHashes:Record<string,string>={};
 for(const path of ['tools/remaster/author.ts','tools/remaster/materialRecipe.ts','tools/remaster/export.ts'])exporterHashes[path]=sha256(await readFile(path));
 const references=[];
 for(const name of ['cab-photo.png','platform-frame.png','tunnel-frame.png','visual-target.png']) {
  const path=`reference-content/art-study/${name}`, bytes=await readFile(path);
  references.push({path,sha256:sha256(bytes),bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),role:name==='visual-target.png'?'conceptual appearance target':'user supplied visual reference',sourceIdentity:'Original URL/date/precise station or train identity not supplied'});
 }
 const outputs=[];
 for(const group of ['station','tunnel-near','tunnel-later','cab'])for(const name of (await readdir(`${directory}/${group}`)).sort()){
  const path=`${group}/${name}`, bytes=await readFile(`${directory}/${path}`);
  outputs.push({path,sha256:sha256(bytes),bytes:bytes.length,...(name.endsWith('.png')?{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)}:{})});
 }
 const version=async(name:string)=>JSON.parse(await readFile(`node_modules/${name}/package.json`,'utf8')).version;
 const record={schemaVersion:1,sourceStudy:{status:'approved',authority:'User latest instruction approving existing art study before M3 implementation',sourceBuildId:source.sourceBuildId,hashes:approvedSource,sourceRanges},exportedCandidate:{status:'awaiting-runtime-and-user-review',approvalGrantedByExport:false,sourceHashes:source,exporterHashes,description:'Saved study geometry converted into browser glTF; offline PBR conversion calibration is a new review candidate'},tools:{browser:`Google Chrome ${browserVersion}`,node:process.version,babylonCore:await version('@babylonjs/core'),babylonSerializers:await version('@babylonjs/serializers'),playwright:await version('@playwright/test')},references,outputs,evidence:{sourceApprovalHandoff:'docs/reports/art-study-handoff.md',sourceProvenance:'docs/reports/art-study-provenance.md',candidateScreenshots:['reference-content/evidence/m3/delivery/platform-original.png','reference-content/evidence/m3/delivery/platform-remastered.png'],candidateReport:'docs/reports/m3-content.md'},limitations:[...(outputs.some(output=>output.path==='station/world-bindings.json')?['PSD motion is an authored approximation; separate runtime motion review required']:['Static batched platform screen doors; no animated PSD leaves']),'References establish appearance, not surveyed historical reconstruction','New exported material calibration and acoustic changes require their own user review']};
 await writeFile(`${directory}/approval.json`,JSON.stringify(record,null,2)+'\n');return record;
}
