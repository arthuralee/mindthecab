import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/m3/lifecycle';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const ready=()=>page.waitForFunction(()=>window.mindthecabDebug?.report().world.delivery.ready&&window.mindthecabDebug.report().world.delivery.pending.length===0,null,{timeout:90000});
try{
 await page.route('**/*.wav',async route=>{await new Promise(resolve=>setTimeout(resolve,300));await route.continue();});
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4184'}/?look=remastered`);await ready();
 await page.locator('#start').dblclick();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused&&window.mindthecabDebug.report().audio.context==='running');await page.waitForTimeout(500);assert.equal((await report()).audio.enabled,true,'A stale resume continuation must not disable the winning audio start');await page.unroute('**/*.wav');
 await page.waitForFunction(()=>window.mindthecabDebug.snapshot().dwellSeconds>=15-1e-9,null,{timeout:25000});
 await page.locator('details').evaluate(e=>e.open=true);await page.locator('#reference-view').selectOption('420');await ready();await page.locator('details').evaluate(e=>e.open=false);await page.locator('#cab-toggle').click();
 await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.fraction===1);const open=await report();assert.equal(open.snapshot.positionMeters,445);assert.equal(open.world.platformDoors.leaves.length,6);await page.screenshot({path:`${out}/doors-open-420.png`});
 await page.keyboard.press('o');await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.fraction===0);const closed=await report();assert.equal(closed.snapshot.doorsOpen,false);assert.equal(closed.snapshot.positionMeters,445);await page.screenshot({path:`${out}/doors-closed-420.png`});
 for(const leaf of closed.world.platformDoors.leaves){assert.deepEqual(leaf.position,leaf.closed);const before=open.world.platformDoors.leaves.find(n=>n.name===leaf.name);assert.ok(Math.abs(Math.hypot(...before.position.map((v,i)=>v-leaf.position[i]))-1.38)<1e-6);}
 await page.keyboard.press('o');await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.fraction===1);await page.locator('details').evaluate(e=>e.open=true);await page.locator('#reference-view').selectOption('430');await ready();await page.locator('details').evaluate(e=>e.open=false);await page.screenshot({path:`${out}/doors-open-430.png`});
 // Force the prior shared original template to finish while an obsolete
 // remastered decode is pending and then fails. Its cleanup must own only itself.
 await page.locator('details').evaluate(e=>e.open=true);await page.locator('#reference-view').selectOption('445');await ready();
 const manifest=await page.evaluate(async()=>await(await fetch('/content/remastered/manifest.json')).json());
 const station=manifest.chunks[0],buffer=manifest.resources[station.resourceId].dependencies.find(id=>manifest.resources[id].kind==='buffer'),bufferUrl=manifest.resources[buffer].url;
 let sourceCount=0, releaseSource;const sourceDelayed=new Promise(resolve=>{releaseSource=resolve;});
 await page.route('**/source/meshes/*.gltf',async route=>{sourceCount++;if(sourceCount===2){releaseSource();await new Promise(resolve=>setTimeout(resolve,1000));}await route.continue();});
 await page.locator('#look-original').click();await sourceDelayed;
 let releaseBuffer;const obsoleteDecode=new Promise(resolve=>{releaseBuffer=resolve;});
 await page.route(`**${bufferUrl}`,async route=>{releaseBuffer();await new Promise(resolve=>setTimeout(resolve,600));await route.fulfill({status:503,body:'obsolete decode failure'});});
 await page.locator('#look-study').click();await obsoleteDecode;await page.locator('#look-original').click();await ready();await page.waitForTimeout(900);const survived=await report();assert.equal(survived.world.delivery.ready,true);assert.ok(survived.world.sceneMeshes>140,'Latest original residents survive obsolete decoder cleanup');
 await page.unroute(`**${bufferUrl}`);await page.unroute('**/source/meshes/*.gltf');
 const before=survived.world;await page.locator('#look-study').click();await ready();await page.locator('#look-original').click();await ready();const after=(await report()).world;assert.equal(after.sceneMeshes,before.sceneMeshes);assert.equal(after.estimatedTextureDecodedBytes,before.estimatedTextureDecodedBytes);assert.deepEqual(errors,[]);
 await writeFile(`${out}/results.json`,JSON.stringify({open,closed,survived,after,sourceDependencyDelayed:sourceCount>=2,errors},null,2));console.log('PASS delayed double resume, six exported leaf motions, obsolete failed decoder ownership, repeat resource plateau');
}finally{await browser.close();}
