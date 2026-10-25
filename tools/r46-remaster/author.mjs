/** Explicit creative export through the installed browser/Babylon exporter. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const directory=path.resolve('reference-content/remaster/candidates/r46-cab-v1');
const hash=b=>createHash('sha256').update(b).digest('hex');
const source=JSON.parse(await readFile('public/content/trains/r46/manifest.json','utf8'));
const base=process.env.BASE_URL??'http://127.0.0.1:5173';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',error=>console.error(error));
 await page.goto(base+'/tools/r46-remaster/author.html?material='+encodeURIComponent(path.join(directory,'materials/olive-enamel.png')));
 await page.waitForFunction(()=>window.r46Author,{timeout:90000});
 const result=await page.evaluate(()=>window.r46Author.export());
 await mkdir(directory,{recursive:true});
 for(const [name,base64] of Object.entries(result.files))await writeFile(path.join(directory,name),Buffer.from(base64,'base64'));
 await page.screenshot({path:path.join(directory,'author-view.png')});
 const variants={};
 for(const [id,v] of Object.entries(source.variants)){
  const panelBytes=await readFile('public'+v.panelUrl),panel=JSON.parse(panelBytes);
  variants[id]={panelSha256:hash(panelBytes),trainSha256:hash(await readFile('public'+v.trainUrl)),sourcePanel:panel.cab,remasteredId:id==='r46'?'r46-remastered':id+'-remastered'};
 }
 const files=[];for(const name of Object.keys(result.files)){const b=await readFile(path.join(directory,name));files.push({name,bytes:b.length,sha256:hash(b)});}
 await writeFile(path.join(directory,'candidate.json'),JSON.stringify({schemaVersion:1,sourceFamily:'r46',variants,controls:result.controls,files,geometry:{meshes:result.meshes,triangles:result.triangles},tool:'tools/r46-remaster/scene.ts',browser:browser.version()},null,2)+'\n');
 await writeFile(path.join(directory,'approval.json'),JSON.stringify({sourceStudy:{status:'user-authorized',evidence:'User: can you remaster the nyc R46 train'},exportedCandidate:{status:'awaiting-runtime-and-user-review',scope:`Dimensional R46 cab across ${Object.keys(variants).length} source configurations; original exterior resources retained`}},null,2)+'\n');
 const materialBytes=await readFile(path.join(directory,'materials/olive-enamel.png'));
 if(!materialBytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Expected saved olive-enamel PNG');
 await writeFile(path.join(directory,'provenance.json'),JSON.stringify({source:'Trains/R46 2014 (8 Car)/Panel2.cfg and saved normalized R46 family',sourceAuthors:'error46146 (programming/sounds), Rikabs (exterior/cab), CT1660 (sign animations/performance), Mr. Railfan (additional help)',tool:'Babylon.js GLTF2Export, tools/r46-remaster/scene.ts',artDirection:'Source-inspired olive framing, graphite console, dimensional switches and screws, red MPH digits, dual air pressure gauge, controller. Artistic dimensional interpretation; no surveyed reconstruction.',generatedMaterial:{tool:'image_gen.imagegen',sourceFile:'materials/olive-enamel.png',sha256:hash(materialBytes),prompt:'Seamless flat diffuse olive khaki gray enamel on maintained 1970s R46 cab steel. Subtle orange peel and tiny scuffs. No panel edges, hardware, text, gradients or shadows.',outputDimensions:[materialBytes.readUInt32BE(16),materialBytes.readUInt32BE(20)]},preserved:['Source operating configurations, formation, pressure subjects/ranges/sweeps and MPH units','Original motor tables and all source sound bytes','Original route data and launch identities'],limitations:['Source-inspired dimensional proportions; not a measured cab reconstruction','Daytime fixed cab illumination','Native ATS, rain and wipers retain original unsupported status','Unchanged inactive source telltale; no invented plugin state','Pending runtime and user visual review']},null,2)+'\n');
 console.log(JSON.stringify({directory,files:files.length,meshes:result.meshes,triangles:result.triangles}));
} finally {await browser.close();}
