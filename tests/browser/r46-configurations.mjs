import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:4191',out=process.env.EVIDENCE_DIR??'reference-content/evidence/r46-retirement';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],results=[],retiredRequests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/content/trains/r46/'))retiredRequests.push(r.url());});
 await page.goto(base);await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
 const ids=catalog.trains.filter(t=>t.baseFamilyId==='r46').map(t=>t.id);
 assert.deepEqual(ids.sort(),['train-r46-2014-4-car-remastered','train-r46-2014-8-car-remastered']);
 assert.equal(catalog.trains.some(t=>t.familyId==='r46'),false);
 await page.locator('[data-family="nyc-f"]').click();
 const routes=await page.locator('#library-variant option').evaluateAll(options=>options.map(o=>o.value));
 for(const route of routes){
  await page.locator('#library-variant').selectOption(route);
  const labels=await page.locator('#library-train option').allTextContents();
  assert.equal(labels.length,new Set(labels).size,route);
  assert.ok(labels.every(l=>/^\[Remastered\] R46 · [48] cars$/.test(l)),labels.join(';'));
  const expected=new Set(catalog.launches.filter(l=>l.routeId===route).map(l=>l.trainId));
  for(const id of [...expected])for(const t of catalog.trains)if(t.remasterOfTrainIds?.includes(id))expected.add(t.id);
  assert.equal(labels.length,expected.size,route);
  results.push({route,labels});
 }
 const full=catalog.launches.find(l=>l.trainId==='train-r46-2014-4-car-remastered');
 await page.locator('#library-variant').selectOption(full.routeId);
 await page.screenshot({path:out+'/library.png'});
 const launches=[];
 const samples=ids.flatMap(trainId=>{
  const launch=catalog.launches.find(l=>l.routeId===full.routeId&&l.trainId===trainId);
  return [{trainId,routeId:full.routeId,service:launch.id},{trainId,routeId:full.routeId,service:`compatible:${full.routeId}:${trainId}`}];
 });
 for(const service of ['nyc-f-r46','nyc-f-remastered-r46'])assert.equal(catalog.launches.some(l=>l.id===service),false,'Retired short/original F launch stays unavailable');
 for(const {trainId,routeId,service} of samples){
  await page.goto(base+'/?service='+encodeURIComponent(service));
  await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(report.trainId,trainId);assert.equal(report.routeId,routeId);assert.deepEqual(report.errors,[]);assert.deepEqual(report.audio.errors,[]);assert.equal(report.cabKind,'source');
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  launches.push({service,trainId,cabKind:report.cabKind});
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(retiredRequests,[]);
 await page.screenshot({path:out+'/remastered-cab.png'});
 await writeFile(out+'/results.json',JSON.stringify({routes:results,launches,errors,retiredRequests},null,2));
 console.log(`PASS ${routes.length} F route selectors: only remastered 4/8-car choices; both lengths, authored and compatible URLs load and start without original package requests`);
}finally{await browser.close();}
