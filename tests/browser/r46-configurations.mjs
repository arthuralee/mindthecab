import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:4191',out='reference-content/evidence/r46-consolidation';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],results=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
 const ids=catalog.trains.filter(t=>t.baseFamilyId==='r46').map(t=>t.id);
 assert.equal(ids.length,4);
 await page.locator('[data-family="nyc-f"]').click();
 const routes=await page.locator('#library-variant option').evaluateAll(options=>options.map(o=>o.value));
 for(const route of routes){
  await page.locator('#library-variant').selectOption(route);
  const labels=await page.locator('#library-train option').allTextContents();
  assert.equal(labels.length,new Set(labels).size,route);
  assert.ok(labels.every(l=>/^(?:\[Remastered\] )?R46 · [48] cars$/.test(l)),labels.join(';'));
  const expected=new Set(catalog.launches.filter(l=>l.routeId===route).map(l=>l.trainId));
  for(const id of [...expected])for(const t of catalog.trains)if(t.remasterOfTrainIds?.includes(id))expected.add(t.id);
  assert.equal(labels.length,expected.size,route);
  results.push({route,labels});
 }
 const full=catalog.launches.find(l=>l.trainId==='train-r46-2014-4-car');
 await page.locator('#library-variant').selectOption(full.routeId);
 await page.screenshot({path:out+'/library.png'});
 const launches=[];
 for(const trainId of ids){
  const source=catalog.trains.find(t=>t.id===trainId)?.remasterOfTrainIds?.[0];
  const launch=catalog.launches.find(l=>l.routeId===full.routeId&&l.trainId===(source??trainId));
  const service=source?`compatible:${full.routeId}:${trainId}`:launch.id;
  await page.goto(base+'/?service='+encodeURIComponent(service));
  await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(report.trainId,trainId);assert.equal(report.routeId,full.routeId);assert.deepEqual(report.errors,[]);
  if(source){const owner=await(await page.request.get(base+catalog.trains.find(t=>t.id===trainId).manifestUrl)).json();assert.equal(report.cabKind,owner.variants[trainId].cabDeliveryManifestUrl?'saved-dimensional':'source');}
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  launches.push({service,trainId,cabKind:report.cabKind});
 }
 assert.deepEqual(errors,[]);
 await writeFile(out+'/results.json',JSON.stringify({routes:results,launches,errors},null,2));
 console.log(`PASS ${routes.length} F route selectors: unique 4/8-car choices, all four length/cab combinations load and start`);
}finally{await browser.close();}
