/** Explicit offline authoring/review command. Normal builds only package saved exports. */
import { chromium } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { recordExportCandidate } from '../../src/remaster/approval';
import { CAB_MATERIAL_RECIPE } from '../../src/remaster/materialRecipe';
import { captureRangeOverride } from '../../src/remaster/overrides';
import { sha256 } from '../../src/remaster/package';
const browser=await chromium.launch({headless:true, channel: 'chrome'});
try {
 const page=await browser.newPage();
 // Offline export must survive unrelated development edits without HMR reloads.
 await page.route('**/@vite/client',route=>route.fulfill({contentType:'application/javascript',body:'export const createHotContext=()=>({accept(){},dispose(){},on(){},invalidate(){}}); export const injectQuery=url=>url;'}));
 await page.goto((process.env.REMASTER_AUTHOR_URL??'http://127.0.0.1:5173')+'/tools/remaster/author.html');
 const movingPlatformDoors=process.env.REMASTER_MOVING_DOORS==='1';
 const files=await page.evaluate(async(movingPlatformDoors)=>{
  const path='/src/remaster/author.ts';
  const module=await import(/* @vite-ignore */path); return await module.exportApprovedStudy({movingPlatformDoors}) as Record<string,string>;
 },movingPlatformDoors);
 const directory=process.env.REMASTER_EXPORT_DIRECTORY??'reference-content/remaster/approved'; await mkdir(directory,{recursive:true});
 for(const [name,value] of Object.entries(files)) { await mkdir(`${directory}/${name.split('/')[0]}`,{recursive:true}); await writeFile(`${directory}/${name}`,Buffer.from(value,'base64')); }
 const source=JSON.parse(await readFile('public/content/island-line/manifest.json','utf8'));
 const service=JSON.parse(await readFile('public/content/island-line/service.json','utf8'));
 const ranges=[['station',390,534],['tunnel-near',534,702],['tunnel-later',702,870]].map(([name,start,end])=>captureRangeOverride(service,{id:`remastered/${name}`,startMeters:Number(start),endMeters:Number(end),resourceId:`${name}/${name}.gltf`}));
 await writeFile(`${directory}/ranges.json`,JSON.stringify(ranges,null,2)+'\n');
 const provenance:Record<string,string>={sourceBuildId:source.buildId,cabMaterialRecipe:CAB_MATERIAL_RECIPE};
 for(const file of ['src/client/artWorld.ts','src/client/artCab.ts','src/remaster/materialRecipe.ts','public/content/art-study/materials/concrete-v1.png']) provenance[file]=sha256(await readFile(file));
 await writeFile(`${directory}/provenance.json`,JSON.stringify(provenance,null,2)+'\n');
 await recordExportCandidate(browser.version(),directory);
 console.log(`Saved ${Object.keys(files).length} offline files; run npm run build:remaster to package.`);
} finally {await browser.close();}
