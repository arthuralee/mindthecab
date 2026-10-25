/** Installed-content regression for the shared renderer, dimensional cab and prepared Island assets. */
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4191',out=process.env.EVIDENCE_DIR??'reference-content/runtime-migration/runtime';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADLESS==='1',channel:'chrome'});
let page;const errors=[],requests=[],views=[],arrivals=[];
try{
 page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/content/'))requests.push(url.pathname);});page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
 const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
 const ready=()=>page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});
 const open=async id=>{await page.goto(`${base}/?service=${encodeURIComponent(id)}&look=remastered`);await ready();return report();};
 const select=async distance=>{await page.evaluate(distance=>{const s=document.querySelector('#reference-view');if(![...s.options].some(o=>o.value===String(distance)))s.add(new Option(String(distance),String(distance)));s.value=String(distance);s.dispatchEvent(new Event('change',{bubbles:true}));},distance);await page.waitForFunction(distance=>{const r=window.mindthecabDebug.report();return r.comparisonDistance===distance&&r.world.delivery.position===distance&&r.world.delivery.ready&&!r.world.delivery.pending.length;},distance,{timeout:120000});};
 const initial=await open('island-line-remastered-a246-remastered');assert.equal(initial.world.renderer,'shared-route');assert.equal(initial.deliveryManifestUrl,null);assert.equal(initial.cab.controls,8);assert.equal(initial.world.platformDoors.stations.length,3);
 for(const distance of [445,650,1420,2270,445]){await select(distance);const r=await report();views.push(r);assert.deepEqual(r.world.delivery.failures,{});assert.ok(r.world.delivery.loadedAssets<=4);assert.equal(r.world.lighting.filtering.fxaaActive,true);await page.screenshot({path:`${out}/view-${distance}.png`});}
 assert.equal(views[0].world.sceneMeshes,views.at(-1).world.sceneMeshes);
 assert.deepEqual(requests.filter(url=>url!=='/content/catalog.json'&&!url.startsWith('/content/routes/island-line-remastered/')&&!url.startsWith('/content/trains/a246-remastered/')),[]);
 console.log('PASS selected shared renderer, cab controls, pinned owner requests, matching views and bounded resource reload');
 if(process.env.VIEWS_ONLY!=='1'){
  await open('island-line-remastered-a246-remastered');await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,null,{timeout:60000});await page.locator('#assist').evaluate(button=>button.click());await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,null,{timeout:60000});
  for(const [stop,name]of [[445,'Sheung Wan'],[1420,'Central'],[2270,'Admiralty']]){
   await page.waitForFunction(stop=>{const r=window.mindthecabDebug.report();return Math.abs(r.snapshot.positionMeters-stop)<5&&r.snapshot.doorsOpen&&r.world.platformDoors.stations.find(s=>s.stopMeters===stop)?.fraction>.99;},stop,{timeout:240000});
   const r=await report();arrivals.push(r);assert.equal(r.world.lighting.zone,name);assert.equal(r.world.lighting.ambient,.48);assert.ok(r.world.platformDoors.leaves.some(leaf=>Math.hypot(...leaf.position.map((v,i)=>v-leaf.closed[i]))>1));assert.ok(r.world.platformDoors.stations.filter(s=>s.stopMeters!==stop).every(s=>s.target===0&&s.fraction===0));assert.deepEqual(r.audio.errors,[]);await page.screenshot({path:`${out}/arrival-${stop}.png`});console.log(`PASS ${name} arrival, lighting, moving doors, cab and audio`);
  }
  await page.waitForFunction(()=>window.mindthecabDebug.snapshot().phase==='completed',null,{timeout:90000});const completed=await report();assert.equal(completed.snapshot.completedStopIds.length,3);assert.equal(completed.world.renderer,'shared-route');await writeFile(`${out}/journey.json`,JSON.stringify({initial,views,arrivals,completed,errors},null,2));
 }
 const original=await open('island-line-a246');assert.equal(original.world.renderer,'shared-route');assert.equal(original.world.lighting,null);assert.equal(original.trainId,'a246-remastered');assert.equal(original.audio.outputHeadroomGain,.6);
 const catalog=await page.request.get(base+'/content/catalog.json').then(r=>r.json());
 const source=catalog.launches.find(l=>l.id==='island-line-a246');
 const compatible='compatible:'+encodeURIComponent(source.routeId)+':'+encodeURIComponent('a246-remastered');
 const independent=await open(compatible);assert.equal(independent.trainId,'a246-remastered');assert.equal(independent.world.renderer,'shared-route');assert.equal(independent.world.lighting,null);assert.equal(independent.audio.environment.reflectionGain,0);assert.equal(independent.cab.controls,8);
 const r46=catalog.launches.find(l=>l.trainId.includes('r46')&&l.trainId.includes('remastered')&&l.routeId==='nyc-f');
 if(r46){const visual=await open(r46.id);assert.equal(visual.world.renderer,'shared-route');assert.equal(visual.audio.outputHeadroomGain,.75);assert.equal(visual.audio.environment.reflectionGain,0);}
 assert.deepEqual(errors,[]);await writeFile(`${out}/results.json`,JSON.stringify({browser:browser.version(),initial,views,original,independent,requests,errors},null,2));console.log('PASS original and independent cab isolation; no edition-controlled audio or renderer');
}catch(error){await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),errors,body:await page?.locator('body').innerText().catch(()=>null),report:await page?.evaluate(()=>window.mindthecabDebug?.report()).catch(()=>null)},null,2));throw error;}finally{await browser.close();}
