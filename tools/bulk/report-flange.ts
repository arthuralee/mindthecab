/** Add the accepted optional flange-audio disclosure to saved reports without copying any assets. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {flangeCompatibilityMessage,type PublishReport,type PendingFeature} from './publish';
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
const bulk='reference-content/converted',reports='reference-content/bulk-conversion',catalogPath='public/content/catalog.json';
const catalog=JSON.parse(readFileSync(catalogPath,'utf8')),report=JSON.parse(readFileSync(path.join(reports,'publish-report.json'),'utf8')) as PublishReport;
const converterScope=hash(['publish.ts','routes.ts','trains.ts'].map(name=>readFileSync(new URL(name,import.meta.url),'utf8')).join('\n'));
let updated=0;
for(const route of catalog.routes){
 const resultFile=path.join(bulk,'routes',route.id,'result.json');if(!existsSync(resultFile))continue;
 const result=JSON.parse(readFileSync(resultFile,'utf8'));if(!result.sourceIrPath)continue;
 const message=flangeCompatibilityMessage(JSON.parse(readFileSync(path.join(bulk,result.sourceIrPath),'utf8')).declarations);if(!message)continue;
 const item:PendingFeature={featureId:`${result.id}:${hash(message).slice(0,20)}`,sourceId:result.id,message,resolution:'User authorized optional source sound approximation; source alignment remains normalized.',accepted:true,scopeSha256:hash(converterScope+JSON.stringify(result)+(result.normalizedPath?readFileSync(path.join(bulk,result.normalizedPath),'utf8'):'')),canAcceptLimitation:true};
 const owner=path.join('public/content/routes',route.id),jsonFile=path.join(owner,'IMPORT-REPORT.json');if(!existsSync(jsonFile))continue;
 const evidence=JSON.parse(readFileSync(jsonFile,'utf8'));evidence.items=evidence.items.filter((entry:PendingFeature)=>entry.featureId!==item.featureId);evidence.items.push(item);evidence.futureRemaster=[...new Set([...(evidence.futureRemaster??[]),message])];writeFileSync(jsonFile,JSON.stringify(evidence,null,2)+'\n');
 const humanFile=path.join(owner,'IMPORT-REPORT.md'),human=readFileSync(humanFile,'utf8');if(!human.includes(message))writeFileSync(humanFile,human+'\n## Optional flange audio\n\n'+message+'\n');
 report.pending=report.pending.filter(entry=>entry.featureId!==item.featureId);report.pending.push(item);
 for(const launch of catalog.launches.filter((launch:{routeId:string})=>launch.routeId===route.id)){const note='Optional flange audio: dedicated route-index flange switching is approximated using the selected train recordings; see IMPORT-REPORT.md.';if(!launch.notes?.includes(note))launch.notes=(launch.notes?launch.notes+'\n':'')+note;}
 updated++;
}
for(const name of ['publish-report.json','publication.json'])writeFileSync(path.join(reports,name),JSON.stringify(report,null,2)+'\n');writeFileSync(catalogPath,JSON.stringify(catalog,null,2)+'\n');console.log({routeReportsUpdated:updated,runnableBulkServices:report.launches.length,pending:report.pending.filter(item=>!item.accepted).length});
