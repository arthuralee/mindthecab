import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/m3/delivery';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
const context=await browser.newContext({viewport:{width:1920,height:1080}});
const page=await context.newPage();const errors=[],requests=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});page.on('console',m=>{if(m.type()==='error')console.error(m.text());});page.on('request',r=>requests.push({url:r.url(),time:Date.now()}));
const base=process.env.BASE_URL??'http://127.0.0.1:4173';
const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const ready=()=>page.waitForFunction(()=>{const r=window.mindthecabDebug?.report();return r&&r.world.delivery.ready&&r.world.delivery.pending.length===0;},null,{timeout:90000});
const view=async value=>{await page.locator('details').evaluate(e=>e.open=true);await page.locator('#reference-view').selectOption(value);await page.waitForFunction(v=>window.mindthecabDebug.report().world.delivery.position===Number(v),value);await ready();};
try{
 await page.goto(`${base}/?look=remastered`);await ready();const cold=await report();const manifest=await page.evaluate(async()=>await(await fetch('/content/remastered/manifest.json')).json());
 const closure=id=>new Set([id,...(manifest.resources[id]?.dependencies??[]).flatMap(dep=>[...closure(dep)])]);
 const early=new Set([manifest.cab.resourceId,...manifest.chunks.slice(0,2).map(c=>c.resourceId)].flatMap(id=>[...closure(id)]));
 const earlyUrls=new Set([...early].map(id=>manifest.resources[id].url));
 const lateOnly=[...closure(manifest.chunks.at(-1).resourceId)].map(id=>manifest.resources[id].url).filter(url=>!earlyUrls.has(url));
 assert.ok(!requests.some(request=>lateOnly.some(url=>new URL(request.url).pathname===url)),'Cold startup must not fetch later-only glTF, buffers, or textures');assert.equal(cold.appearance,'remastered');assert.ok(!cold.world.delivery.requested.includes('remastered/tunnel-later'),'Late chunk excluded from cold startup');
 assert.ok(Math.abs(cold.world.cabBindings.speedNeedle.rotation[2]+130*Math.PI/180)<1e-6,'Imported zero speed needle matches 0 rather than 120');
 await page.locator('#start').click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);await page.screenshot({path:`${out}/platform-remastered.png`});
 await view('445');const state=(await report()).snapshot;await page.locator('#look-original').click();await ready();assert.deepEqual((await report()).snapshot,state);await page.screenshot({path:`${out}/platform-original.png`});await page.locator('#look-study').click();await ready();
 const late=manifest.chunks.at(-1),lateUrl=manifest.resources[late.resourceId].url;
 let fail=true;await page.route(`**${lateUrl}`,async route=>{await new Promise(r=>setTimeout(r,400));if(fail)await route.fulfill({status:503,body:'deliberate delivery failure'});else await route.continue();});
 await page.locator('#reference-view').selectOption('860');await page.waitForFunction(()=>Object.keys(window.mindthecabDebug.report().world.delivery.errors).length>0);const held=await report();await page.waitForTimeout(500);assert.deepEqual((await report()).snapshot,held.snapshot);assert.match(await page.locator('#intro-text').innerText(),/Loading/);
 fail=false;await page.locator('#retry-delivery').click();await ready();await view('860');assert.equal((await report()).world.buildId,manifest.buildId);
 await page.route('**/content/remastered/manifest.json',route=>route.fulfill({json:{...manifest,buildId:'simulated-new-deployment'}}));
 assert.equal(await page.evaluate(async()=> (await(await fetch('/content/remastered/manifest.json')).json()).buildId),'simulated-new-deployment');
 await view('445');await view('860');assert.equal((await report()).world.buildId,manifest.buildId,'Running session remains pinned after manifest update');
 await page.unroute('**/content/remastered/manifest.json');
 for(const distance of ['820','860','890']){await view(distance);await page.locator('details').evaluate(e=>e.open=false);await page.screenshot({path:`${out}/boundary-${distance}.png`});}
 const plateau=[];for(let i=0;i<4;i++){await view('445');await view('860');plateau.push((await report()).world);}
 assert.equal(plateau.at(-1).sceneMeshes,plateau.at(-2).sceneMeshes);assert.equal(plateau.at(-1).estimatedTextureDecodedBytes,plateau.at(-2).estimatedTextureDecodedBytes);
 const bufferId=[...closure(late.resourceId)].find(id=>manifest.resources[id].kind==='buffer');assert.ok(bufferId,'Late chunk has a real glTF buffer dependency');const bufferUrl=manifest.resources[bufferId].url;await view('445');await page.route(`**${bufferUrl}`,route=>route.fulfill({status:503,body:'deliberate dependency failure'}));await page.locator('#reference-view').selectOption('860');await page.waitForFunction(()=>Object.keys(window.mindthecabDebug.report().world.delivery.errors).length>0);const dependencyFailure=await report();await page.unroute(`**${bufferUrl}`);await page.locator('#retry-delivery').click();await ready();const recoveredDependency=await report();assert.equal(recoveredDependency.world.sceneMeshes,plateau.at(-1).sceneMeshes);assert.equal(recoveredDependency.world.estimatedTextureDecodedBytes,plateau.at(-1).estimatedTextureDecodedBytes);
 await context.setOffline(true);await page.locator('#reference-view').selectOption('1420');await page.waitForFunction(()=>Object.keys(window.mindthecabDebug.report().world.delivery.errors).length>0);const disconnected=await report();await page.waitForTimeout(300);assert.deepEqual((await report()).snapshot,disconnected.snapshot);await context.setOffline(false);await page.locator('#retry-delivery').click();await ready();
 await page.locator('#reset').click();await ready();assert.equal((await report()).snapshot.positionMeters,445);
 await page.reload();await ready();const warm=await report();assert.deepEqual(errors,[]);await writeFile(`${out}/results.json`,JSON.stringify({cold,warm,plateau,held,dependencyFailure,recoveredDependency,lateOnly,requests,errors},null,2));
 console.log(JSON.stringify({coldFirstFrame:cold.firstFrameSinceNavigationMs,warmFirstFrame:warm.firstFrameSinceNavigationMs,resources:plateau.at(-1)},null,2));
}finally{await browser.close();}
