import {readFileSync,writeFileSync,mkdirSync,readdirSync,cpSync,symlinkSync,renameSync,existsSync,rmSync} from 'node:fs';
import path from 'node:path';import {createHash} from 'node:crypto';
import {repairSavedFAnnouncements} from './repair-f-announcements';
import {verifyCanonicalContent} from './verify';
const root=path.resolve('public'),work=path.resolve(process.argv[2]??'reference-content/f-announcement-repair/publication-v1'),stage=path.join(work,'staged-public');
if(existsSync(work))throw Error('F audio publication work folder exists; retain it and choose a fresh path');
const owner='/content/routes/nyc-f',manifestFile=path.join(root,owner,'manifest.json'),oldManifest=readFileSync(manifestFile),catalog=readFileSync(path.join(root,'content/catalog.json'));
mkdirSync(path.join(stage,'content/routes'),{recursive:true});cpSync(path.join(root,owner),path.join(stage,owner),{recursive:true});writeFileSync(path.join(stage,'content/catalog.json'),catalog);
const repairs=repairSavedFAnnouncements(stage);
for(const kind of ['routes','trains']){mkdirSync(path.join(stage,'content',kind),{recursive:true});for(const id of readdirSync(path.join(root,'content',kind))){if(kind==='routes'&&id==='nyc-f')continue;symlinkSync(path.join(root,'content',kind,id),path.join(stage,'content',kind,id));}}
const verification=verifyCanonicalContent(stage),sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const report={stage,sourceManifestSha256:sha(oldManifest),catalogSha256:sha(catalog),repairs,verification,activated:false};
writeFileSync(path.join(work,'stage.json'),JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--activate')){
 if(!readFileSync(manifestFile).equals(oldManifest)||!readFileSync(path.join(root,'content/catalog.json')).equals(catalog))throw Error('Live F family/catalog changed during verification; restage');
 const backup=path.join(work,'original-nyc-f');writeFileSync(path.join(work,'original-catalog.json'),catalog);renameSync(path.join(root,owner),backup);let installed=false;
 try{renameSync(path.join(stage,owner),path.join(root,owner));installed=true;const temp=path.join(root,'content/catalog.f-audio.tmp');writeFileSync(temp,readFileSync(path.join(stage,'content/catalog.json')));renameSync(temp,path.join(root,'content/catalog.json'));}
 catch(error){if(installed)rmSync(path.join(root,owner),{recursive:true});renameSync(backup,path.join(root,owner));writeFileSync(path.join(root,'content/catalog.json'),catalog);throw error;}
 report.activated=true;writeFileSync(path.join(work,'activation.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify({work,variants:repairs.length,changed:repairs.filter(r=>r.added||r.corrected).length,added:repairs.reduce((n,r)=>n+r.added,0),corrected:repairs.reduce((n,r)=>n+(r.corrected??0),0),verification,activated:report.activated}));
