import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4173';
const out='reference-content/evidence/stillwell/runtime';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1000}}), errors=[];
page.on('pageerror',e=>errors.push(e.message));
const reports={};
try {
 for(const launch of ['nyc-f-r46','nyc-f-remastered-r46']) {
  await page.goto(`${base}/?service=${launch}`);
  await page.getByRole('button',{name:'Begin service',exact:true}).waitFor({timeout:120000});
  reports[launch]={ready:await page.evaluate(()=>window.mindthecabDebug.report()),views:{}};
  await page.locator('#overlay').evaluate(e=>e.style.visibility='hidden');
  await page.locator('.player-dialog').evaluate(e=>e.close());
  await page.screenshot({path:`${out}/${launch}-cab.png`});
  await page.locator('#cab-toggle').evaluate(e=>e.click());
  await page.locator('details').evaluate(e=>e.open=true);
  // Original has no saved-package reference metadata; add matching inspection options only in the test.
  if(launch==='nyc-f-r46')await page.locator('#reference-view').evaluate(e=>{for(const distance of [1000,1100,1250])e.add(new Option(String(distance),String(distance)));});
  else await page.locator('#reference-view').evaluate(e=>e.add(new Option('Continuation 1250','1250')));
  for(const distance of [1000,1100,1250]) {
   await page.locator('#reference-view').evaluate((e,distance)=>{e.value=String(distance);e.dispatchEvent(new Event('change',{bubbles:true}));},distance);
   await page.waitForTimeout(1500);
   await page.locator('details').evaluate(e=>e.open=false);
   await page.screenshot({path:`${out}/${launch}-${distance}.png`});
   reports[launch].views[distance]=await page.evaluate(()=>window.mindthecabDebug.report());
   assert.equal(reports[launch].views[distance].snapshot.timeSeconds,0);
   await page.locator('details').evaluate(e=>e.open=true);
  }
 }
 const source=reports['nyc-f-r46'].ready, saved=reports['nyc-f-remastered-r46'].ready;
 assert.equal(saved.cabKind,'source');assert.equal(saved.cab.format,'normalized-cab');
 assert.equal(saved.world.pbrAssetIds.length,3);assert.equal(source.world.pbrAssetIds.length,0);
 assert.ok(saved.world.savedPbrMaterials.some(m=>!m.unlit&&m.environment));
 assert.ok(saved.world.savedPbrMaterials.every(m=>m.alpha===1));
 assert.equal(saved.world.sceneryLighting,'daylight');assert.equal(saved.world.placements,source.world.placements);
 assert.equal(saved.world.glowMaterialAssignmentsValid,true);assert.equal(saved.world.additiveMaterials,source.world.additiveMaterials);
 assert.deepEqual(saved.snapshot,source.snapshot);assert.deepEqual(saved.audio,source.audio);
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/inspection.json`,JSON.stringify({browser:browser.version(),reports,errors},null,2));
 console.log('PASS matching source/saved station inspections, source cab/audio/state, PBR scoping and legacy glow');
} finally {await browser.close();}
