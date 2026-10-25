/** Matched normal-cab inspection and bounded motion review of the saved full Island variant. */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const mode=process.env.REVIEW_MODE??'after',base=process.env.BASE_URL??'http://127.0.0.1:4193';
const launch=mode==='source'?'bulk-route-1d9108616e2c03da-train-island-line-a246':'island-line-full-remastered-a246-remastered';
const out=process.env.EVIDENCE_DIR??`reference-content/evidence/island-full/${mode}`;await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:process.env.HEADED!=='1',channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const settled=async(distance)=>{
 await page.waitForFunction(distance=>{const r=window.mindthecabDebug?.report();return r&&r.world.delivery.ready&&r.world.delivery.pending.length===0&&(distance===null||r.world.delivery.position===distance&&r.comparisonDistance===distance);},distance,{timeout:90000});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
};
const inspect=async(distance)=>{
 await page.locator('#reference-view').evaluate((select,d)=>{if(![...select.options].some(o=>o.value===String(d)))select.add(new Option(`${d} m`,String(d)));select.value=String(d);select.dispatchEvent(new Event('change',{bubbles:true}));},distance);
 await settled(distance);return report();
};
try{
 await page.goto(`${base}/?service=${launch}`);await page.bringToFront();await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:90000});await settled(null);
 const ready=await report(),views=[];assert.equal(await page.evaluate(()=>document.hidden),false);
 // Cab remains visible. Hide developer panels so images show the ordinary driving view.
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,null,{timeout:90000});
 const distances=[445,1420,2270,2800,3000,3045,3100,4100,4195,5100,5195,5800,5895,6500,7000,7095,7800,7895];
 for(const distance of distances){const r=await inspect(distance);assert.deepEqual(r.world.delivery.failures,{});if(mode==='after'){assert.ok(r.world.delivery.resident.every(id=>id.startsWith('scene/')));assert.equal(r.world.renderer,'shared-route');assert.equal(r.world.lighting.filtering.fxaaActive,true);}
 const bytes=await page.screenshot({path:`${out}/${distance}.png`});views.push({distance,world:r.world,camera:r.camera,cab:r.cab,heapBytes:r.heapBytes,screenshotSha256:createHash('sha256').update(bytes).digest('hex')});}
 assert.notEqual(views.find(v=>v.distance===3045).screenshotSha256,views.find(v=>v.distance===4195).screenshotSha256,'Station images must actually change');
 for(const distance of [445,3045,4195,7095,7895,445])await inspect(distance);
 const repeated=await report(),first=views[0].world;if(mode==='after'){assert.equal(repeated.world.sceneMeshes,first.sceneMeshes);assert.equal(repeated.world.estimatedTextureDecodedBytes,first.estimatedTextureDecodedBytes);}
 let motion;
 if(mode==='after'&&process.env.VIEWS_ONLY!=='1'){
  await page.locator('.player-toolbar [data-player="stations"]').click();await page.getByRole('button',{name:'Jump to Sheung Wan',exact:true}).click();await settled(null);
  await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.stations.find(s=>s.stopMeters===445)?.fraction>.99,null,{timeout:15000});
  const doors=await report();assert.equal(doors.snapshot.doorsOpen,true);assert.ok(doors.world.platformDoors.stations.filter(s=>s.stopMeters!==445).every(s=>s.target===0));
  await page.locator('.player-toolbar [data-player="stations"]').click();await page.getByRole('button',{name:'Jump to Wan Chai',exact:true}).click();await settled(null);
  await page.waitForFunction(()=>{const s=window.mindthecabDebug.snapshot();return !s.paused&&Math.abs(s.positionMeters-3045)<1;},null,{timeout:15000});
  await page.waitForTimeout(16000); // Preserve the source dwell before manual departure.
  await page.locator('[data-action="doors"]').click();
  await page.locator('[data-action="coast"]').click();
  for(let i=0;i<3;i++)await page.locator('[data-action="powerUp"]').click();
  const samples=[];
  for(let i=0;i<25;i++){await page.waitForTimeout(1000);const r=await report();samples.push({position:r.snapshot.positionMeters,time:r.snapshot.timeSeconds,speed:r.snapshot.speedMps,heap:r.heapBytes,world:r.world,audio:r.audio});}
  const end=await report();assert.ok(end.snapshot.positionMeters>3100,'Train must move beyond Wan Chai');assert.ok(end.traversalFrameCount>100);assert.deepEqual(end.audio.errors,[]);assert.deepEqual(end.world.delivery.failures,{});
  await page.screenshot({path:`${out}/motion.png`});motion={doors,end,samples};
 }
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/review.json`,JSON.stringify({browser:browser.version(),viewport:{width:1920,height:1080},mode,ready,views,repeated,motion,errors,limits:'Fixed matching views and a bounded manual Wan Chai departure; no complete 18-minute end-to-end drive or new listening acceptance.'},null,2));
 console.log(JSON.stringify({mode,views:views.length,readyMs:ready.startupReadyMs,peakWorldTextureBytes:Math.max(...views.map(v=>v.world.estimatedTextureDecodedBytes)),motionPosition:motion?.end.snapshot.positionMeters,motionP95:motion?.end.traversalP95Ms,streamingMaxMs:motion?.end.traversalStreamingMaxFrameMs,errors},null,2));
}catch(error){await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),errors,body:await page.locator('body').innerText().catch(()=>null),report:await report().catch(()=>null)},null,2));throw error;}
finally{await browser.close();}
