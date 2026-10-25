/** Capture review images from a visible renderer. Never run by content packaging. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const headless=process.env.HEADLESS === '1';
const browser = await chromium.launch({headless,executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
// Saved captures require explicit package publication; review capture never writes live assets.
const evidence=process.env.EVIDENCE_DIR ?? 'reference-content/evidence/nyc-f/stillwell-library';
const captures=process.env.CAPTURE_DIR ?? `${evidence}/previews`;
await mkdir(captures,{recursive:true});
const routes = [['island','service=island-line-remastered-a246-remastered'],['island-original','service=island-line-a246'],['tsuen','service=tsuen-wan-a246'],['nyc-f','service=nyc-f-r46'],['nyc-f-remastered','service=nyc-f-remastered-r46']];
const requestedRoutes = process.argv.slice(2);
try {
for (const route of requestedRoutes) {
 if (!routes.some(([id]) => id === route)) throw new Error(`Unknown preview route: ${route}`);
}
for(const [route,query] of routes.filter(([id]) => !requestedRoutes.length || requestedRoutes.includes(id))) {
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
 await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:4173'}/?${query}`);
 await page.bringToFront();
 await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
 const before=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);
 await page.waitForFunction(before=>document.visibilityState==='visible'&&window.mindthecabDebug.report().allFrameCount>=before+2,before,{timeout:120000});
 await page.evaluate(()=>document.querySelectorAll('dialog').forEach(dialog=>dialog.close()));
 const ready=await page.evaluate(()=>window.mindthecabDebug.report());
 let activeRenderCheck=null;
 if(route==='nyc-f-remastered') {
  assert.equal(ready.comparisonDistance,null);assert.equal(ready.snapshot.positionMeters,1145);
  const startHash=createHash('sha256').update(await page.locator('#world').screenshot()).digest('hex');
  await page.locator('#reference-view').evaluate(select=>{select.add(new Option('Capture render check','1250'));select.value='1250';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForTimeout(500);
  const movedHash=createHash('sha256').update(await page.locator('#world').screenshot()).digest('hex');
  assert.notEqual(movedHash,startHash,'A changed reference label must also change the world canvas');
  await page.locator('#reference-view').evaluate(select=>{select.value='live';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>window.mindthecabDebug.report().comparisonDistance===null);
  await page.waitForTimeout(500);
  const restored=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.deepEqual(restored.snapshot,ready.snapshot);
  activeRenderCheck={startWorldSha256:startHash,referenceWorldSha256:movedHash,referenceDistanceMeters:1250,restoredToLive:true};
 }
 // The F output is the actual starting cab after restoring the live camera.
 await page.evaluate((showCab)=>{document.querySelectorAll('dialog').forEach(dialog=>dialog.close());document.querySelectorAll('main>*:not(.viewport)').forEach(el=>el.style.visibility='hidden');if(!showCab)document.querySelector('#cab').style.visibility='hidden';},route === 'nyc-f-remastered');
 await page.waitForTimeout(500);
 await page.locator(route === 'nyc-f-remastered' ? '.viewport' : '#world').screenshot({path:`${captures}/library-${route}.png`});
 if(route === 'nyc-f-remastered') {
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  await mkdir(evidence,{recursive:true});
  await writeFile(`${evidence}/preview.json`,JSON.stringify({source:'actual in-game route renderer',headless,activeRenderCheck,service:query,comparisonDistance:report.comparisonDistance,positionMeters:report.snapshot.positionMeters,cabHidden:false,viewport:{width:1600,height:1000},caption:'Forward departure remaster · actual starting cab at 1145m',buildId:report.buildId,sourceBuildId:report.sourceBuildId,routeId:report.routeId,trainId:report.trainId,world:report.world,capturePath:`${captures}/library-${route}.png`},null,2));
 }
 await page.close();
}
} finally {await browser.close();}
