import {mkdirSync,writeFileSync,rmSync,readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {inventory,snapshot} from './inventory';
import {convertRoutes} from './routes';
import {convertAllTrains} from './trains';
import {verifyBulk} from './verify';
import {publishBulk} from './publish';
import {convertedRelative} from './paths';
import type {SourceCorrectionPlan} from './source-corrections';
const library=path.resolve('reference-content/library'),output=path.resolve('reference-content/converted'),reportDirectory=path.resolve('reference-content/bulk-conversion');
const resumeTrains=process.argv.includes('--trains-only');
const resumeRoutes=process.argv.includes('--routes-only');
const correctionIndex=process.argv.indexOf('--source-corrections');
const sourceCorrections:SourceCorrectionPlan|undefined=correctionIndex>=0?JSON.parse(readFileSync(process.argv[correctionIndex+1],'utf8')):undefined;
if(sourceCorrections&&(sourceCorrections.status!=='accepted'||!sourceCorrections.userEvidence?.trim()))throw Error('Source corrections require an accepted plan with user evidence');
if(resumeRoutes&&resumeTrains)throw new Error('Select only one resume mode');
mkdirSync(reportDirectory,{recursive:true});
const save=(name:string,data:unknown)=>writeFileSync(path.join(reportDirectory,name),JSON.stringify(data,null,2)+'\n');
const inv=inventory(library);
let savedRoutes:any[]|undefined,savedTrains:any[]|undefined;
if(resumeTrains||resumeRoutes){
 const readSaved=(name:string)=>JSON.parse(readFileSync(path.join(reportDirectory,name),'utf8'));
 if(JSON.stringify(readSaved('inventory.json'))!==JSON.stringify(inv))throw new Error('Resume inventory differs; run a complete fresh batch');
 const sourceBefore=readSaved('source-before.json');if(!Array.isArray(sourceBefore)||sourceBefore.length!==inv.files)throw new Error('Missing or incomplete original source audit');
 if(resumeTrains)savedRoutes=inv.routes.map(v=>{const result=JSON.parse(readFileSync(path.join(output,'routes',v.id,'result.json'),'utf8'));if(result.id!==v.id||result.sourceFile!==v.sourceFile)throw new Error(`Invalid saved route result ${v.id}`);for(const key of ['normalizedPath','sourceIrPath'])if(result[key]&&!existsSync(path.join(output,result[key])))throw new Error(`Missing saved route artifact ${result[key]}`);return result;});
 if(resumeRoutes){savedTrains=JSON.parse(readFileSync(path.join(output,'trains','index.json'),'utf8')).trains;if(!Array.isArray(savedTrains)||savedTrains.length!==inv.trains.length||inv.trains.some(v=>!savedTrains!.some(t=>t.sourcePath===v.sourceFile)))throw new Error('Incomplete saved train results');for(const train of savedTrains)for(const key of ['trainUrl','panelUrl','manifestUrl'])if(train[key]&&!existsSync(path.join(output,convertedRelative(train[key]))))throw new Error(`Missing saved train artifact ${train[key]}`);}
}
save('inventory.json',inv);
console.log(`Inventory: ${inv.routes.length} routes, ${inv.trains.length} train configurations, ${inv.files} source files. ${resumeTrains||resumeRoutes?'Preserving original source audit.':'Hashing original library.'}`);
if(!resumeTrains&&!resumeRoutes)save('source-before.json',snapshot(library));
// Rebuild only our dedicated generated output; never follow or remove the source library.
if(output!==path.resolve('reference-content/converted'))throw new Error('Unexpected output directory');
if(resumeRoutes){rmSync(path.join(output,'routes'),{recursive:true,force:true});rmSync(path.join(output,'assets'),{recursive:true,force:true});}
else if(resumeTrains)rmSync(path.join(output,'trains'),{recursive:true,force:true});else rmSync(output,{recursive:true,force:true});mkdirSync(output,{recursive:true});
console.log(resumeTrains?'Loading complete route pass.':'Converting every discovered route definition, retaining complete authored extents.');
const routes=resumeTrains?savedRoutes!:await convertRoutes({library,output,variants:inv.routes,sourceCorrections});
console.log(`Route pass finished: ${routes.length} results. ${resumeRoutes?'Loading completed train pass.':'Converting all train configurations.'}`);
const trains=resumeRoutes?savedTrains!:await convertAllTrains({libraryRoot:library,outputRoot:path.join(output,'trains')});
save('report.json',{schemaVersion:1,converterVersion:'bulk-v1',inventory:inv,routes,trains,playability:'Private conversion intermediates. Successful verification proceeds automatically to canonical publication; publication.json separately identifies runnable services and pending feature decisions.'});
save('output-files.json',snapshot(output));
console.log('Independently checking output hashes, asset dependencies, complete coverage and unchanged source hashes.');
const verification=verifyBulk({library,output,reportDirectory});save('verification.json',verification);
console.log(JSON.stringify(verification,null,2));if(!verification.passed)process.exitCode=1;
else {
 const decisionIndex=process.argv.indexOf('--decisions');
 const decisions=decisionIndex>=0?JSON.parse(readFileSync(process.argv[decisionIndex+1],'utf8')):[];
 const publication=publishBulk({decisions});save('publication.json',publication);
 if(publication.pending.some(f=>!f.accepted))process.exitCode=2;
 console.log(`Published ${publication.launches.length} runnable services; ${routes.filter(r=>r.status==='blocked').length} conversion failures; ${publication.pending.filter(f=>!f.accepted).length} required feature decisions or repairs recorded in reference-content/bulk-conversion/publish-report.json.`);
}
