/** Explicit offline authoring/review command. Normal builds only package saved exports. */
import { chromium } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { recordExportCandidate } from '../../src/remaster/approval';
import { CAB_MATERIAL_RECIPE } from '../../src/remaster/materialRecipe';
import { captureRangeOverride } from '../../src/remaster/overrides';
import { sha256 } from '../../src/remaster/package';
const browser=await chromium.launch({headless:true, channel: 'chrome'});
try {
 const page=await browser.newPage(); await page.goto((process.env.REMASTER_AUTHOR_URL??'http://127.0.0.1:5173')+'/tools/remaster/author.html');
 const files=await page.evaluate(async()=>{
  const path='/src/remaster/author.ts';
  const module=await import(/* @vite-ignore */path); return await module.exportApprovedStudy() as Record<string,string>;
 });
 const directory='reference-content/remaster/approved'; await mkdir(directory,{recursive:true});
 for(const [name,value] of Object.entries(files)) { await mkdir(`${directory}/${name.split('/')[0]}`,{recursive:true}); await writeFile(`${directory}/${name}`,Buffer.from(value,'base64')); }
 const source=JSON.parse(await readFile('public/content/island-line/manifest.json','utf8'));
 const service=JSON.parse(await readFile('public/content/island-line/service.json','utf8'));
 const ranges=[['station',390,534],['tunnel-near',534,702],['tunnel-later',702,870]].map(([name,start,end])=>captureRangeOverride(service,{id:`remastered/${name}`,startMeters:Number(start),endMeters:Number(end),resourceId:`${name}/${name}.gltf`}));
 await writeFile(`${directory}/ranges.json`,JSON.stringify(ranges,null,2)+'\n');
 const provenance:Record<string,string>={sourceBuildId:source.buildId,cabMaterialRecipe:CAB_MATERIAL_RECIPE};
 for(const file of ['src/client/artWorld.ts','src/client/artCab.ts','src/remaster/materialRecipe.ts','public/content/art-study/materials/concrete-v1.png']) provenance[file]=sha256(await readFile(file));
 await writeFile(`${directory}/provenance.json`,JSON.stringify(provenance,null,2)+'\n');
 await recordExportCandidate(browser.version());
 console.log(`Saved ${Object.keys(files).length} offline files; run npm run build:remaster to package.`);
} finally {await browser.close();}
