import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyDepartureMaterials} from '../../tools/nyc-departure/material-check.mjs';
import { mkdir,writeFile } from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4173';
const services=(process.env.SERVICES??'nyc-f-r46').split(',');
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/nyc-departure/baseline';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADLESS === '1',executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const reports={};
let activePage=null,activeKey=null,stage='starting browser';
const bounded=async(operation,milliseconds)=>{
 let timer;
 try{return await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(`Evidence collection exceeded ${milliseconds} ms`)),milliseconds);})]);}
 finally{clearTimeout(timer);}
};
try{
for(const viewport of (process.env.QUICK ? [{width:1191,height:716}] : [{width:1191,height:716},{width:1440,height:1000}]))for(const service of services){
 const page=await browser.newPage({viewport}),errors=[];
 const key=`${service}-${viewport.width}x${viewport.height}`;
 activePage=page;activeKey=key;stage='loading service';
 reports[key]={viewport,views:{},errors};
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${base}/?service=${service}`);
 await page.bringToFront();
 await page.waitForFunction(()=>document.visibilityState==='visible');
 await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});
 const ready=await page.evaluate(()=>window.mindthecabDebug.report());
 reports[key].ready=ready;
 if(service==='nyc-f-remastered-r46'){
  stage='checking pinned authored and preserved source materials';
  reports[key].materialVerification=await verifyDepartureMaterials(ready,async url=>{const response=await page.request.get(new URL(url,base).href);assert.equal(response.status(),200,`Material-check request ${url}`);return response.body();});
 }
 assert.equal(ready.comparisonDistance,null);assert.equal(ready.snapshot.positionMeters,1145);assert.equal(ready.cabKind,'source');
 await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(d=>d.close());document.querySelectorAll('main>*:not(.viewport)').forEach(e=>e.style.visibility='hidden');});
 stage='waiting for visible startup render callbacks';
 await page.waitForFunction(before=>document.visibilityState==='visible'&&window.mindthecabDebug.report().allFrameCount>=before+2,ready.allFrameCount,{timeout:120000});
 reports[key].startupRender=await page.evaluate(()=>({visibility:document.visibilityState,allFrameCount:window.mindthecabDebug.report().allFrameCount}));
 let worldHash=createHash('sha256').update(await page.locator('#world').screenshot()).digest('hex');
 reports[key].startWorldSha256=worldHash;
 await page.screenshot({path:`${out}/${key}-1145.png`});
 for(const distance of (process.env.QUICK ? [1250] : [1250,1450,1650,1720])){
  stage=`rendering comparison at ${distance} m`;
  const before=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);
  await page.locator('#reference-view').evaluate((select,d)=>{select.add(new Option(String(d),String(d)));select.value=String(d);select.dispatchEvent(new Event('change',{bubbles:true}));},distance);
  await page.waitForFunction(({distance,before})=>document.visibilityState==='visible'&&window.mindthecabDebug.report().comparisonDistance===distance&&window.mindthecabDebug.report().allFrameCount>=before+2,{distance,before},{timeout:120000});
  await page.evaluate(()=>document.querySelectorAll('dialog').forEach(d=>d.close()));
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(report.comparisonDistance,distance);assert.equal(report.snapshot.timeSeconds,0);
  assert.deepEqual(report.snapshot,ready.snapshot);
  const nextHash=createHash('sha256').update(await page.locator('#world').screenshot()).digest('hex');
  assert.notEqual(nextHash,worldHash,'The world canvas must change after moving the comparison camera');
  worldHash=nextHash;report.worldSha256=nextHash;
  await page.screenshot({path:`${out}/${key}-${distance}.png`});reports[key].views[distance]=report;
 }
 assert.deepEqual(errors,[]);reports[key].errors=errors;await page.close();activePage=null;
}
stage='comparing original and candidate reports';
for(const size of ['1191x716','1440x1000']){
 const original=reports[`nyc-f-r46-${size}`]?.ready,candidate=reports[`nyc-f-remastered-r46-${size}`]?.ready;
 if(original&&candidate){assert.deepEqual(candidate.snapshot,original.snapshot);assert.deepEqual(candidate.audio,original.audio);assert.deepEqual(candidate.cab,original.cab);assert.equal(candidate.world.placements,original.world.placements);assert.equal(candidate.world.glowMaterialAssignmentsValid,true);assert.equal(candidate.world.additiveMaterials,original.world.additiveMaterials);assert.ok(candidate.world.pbrAssetIds.length>3);assert.ok(reports[`nyc-f-remastered-r46-${size}`].materialVerification);}
}
await writeFile(`${out}/views.json`,JSON.stringify({browser:browser.version(),headless:process.env.HEADLESS === '1',method:'Foreground visible page; canvas hashes must change at each reference view. 1145m is the actual starting cab, no inspection mode. Later positions use the same cab with a paused comparison camera; simulation is not advanced.',reports},null,2));
console.log('PASS actual starting cab plus matched forward inspection views');
}catch(error){
 const failure={status:'failed',activeKey,stage,error:String(error),reports};
 if(activePage&&!activePage.isClosed()){
  try{failure.latestReport=await bounded(()=>activePage.evaluate(()=>({visibility:document.visibilityState,report:window.mindthecabDebug?.report?.()})),4000);}
  catch(e){failure.reportError=String(e);}
  try{await activePage.screenshot({path:`${out}/failure.png`,timeout:4000});failure.screenshot='failure.png';}
  catch(e){failure.screenshotError=String(e);}
 }
 await writeFile(`${out}/failure.json`,JSON.stringify(failure,null,2));
 throw error;
}finally{await browser.close();}
