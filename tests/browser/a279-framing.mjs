import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:4197',out='reference-content/evidence/a279-framing';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:false,channel:'chrome'}),results=[],errors=[];
try{
 const page=await browser.newPage({viewport:{width:1600,height:936}});page.on('pageerror',e=>errors.push(e.message));
 const load=async(id,scan=false)=>{await page.goto(`${base}/?service=${encodeURIComponent(id)}${scan?'&inspect=route&at=700&cab=1&hud=1':''}`);await page.bringToFront();if(scan)await page.waitForFunction(()=>window.mindthecabDebug?.report().routeScanner?.ready,{},{timeout:120000});else{await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);}await page.waitForFunction(()=>window.mindthecabDebug.report().allFrameCount>3);};
 const scene=async()=>page.evaluate(async()=>{const {EngineStore}=await import(performance.getEntriesByType('resource').find(r=>/\/@babylonjs_core\.js\?/.test(r.name)).name);window.reviewScene=EngineStore.LastCreatedScene;});
 const capture=async name=>{const report=await page.evaluate(()=>mindthecabDebug.report());assert.deepEqual(report.errors,[]);results.push({name,report});await page.screenshot({path:`${out}/${name}.png`});return report;};
 await load('bulk-route-5ab3ae5f93fe87f6-train-kwun-tong-line-a279-a262');await capture('before-play');
 const id='compatible:route-5ab3ae5f93fe87f6:train-kwun-tong-line-a279-a262-remastered';
 await load(id);await scene();const start=await capture('after-play');assert.equal(start.cab.format,'source-animated-cab');assert.equal(start.cab.parts,15);
 const parts=()=>page.evaluate(()=>reviewScene.transformNodes.filter(n=>n.name==='source cab part').map(n=>({position:n.position.asArray(),rotation:n.rotationQuaternion?.asArray(),enabled:n.getChildMeshes().map(m=>m.isEnabled())})));
 const open=await parts();
 await page.waitForFunction(()=>{const s=mindthecabDebug.snapshot();return s.dwellSeconds+1e-8>=s.nextStop.dwellSeconds;});
 await page.keyboard.press('o');await page.waitForFunction(()=>!mindthecabDebug.snapshot().doorsOpen);await page.waitForTimeout(100);const closed=await parts();assert.notDeepEqual(closed[9].enabled,open[9].enabled);assert.notDeepEqual(closed[11].enabled,open[11].enabled);
 await page.keyboard.press('c');await page.keyboard.press('d');await page.keyboard.press('d');await page.keyboard.press('d');await page.waitForFunction(()=>mindthecabDebug.snapshot().speedMps>3,{},{timeout:60000});
 const moving=await parts();assert.notDeepEqual(moving[8].rotation,closed[8].rotation);assert.notDeepEqual(moving[7].rotation,closed[7].rotation);const travel=await capture('after-moving');assert.ok(travel.snapshot.positionMeters>start.snapshot.positionMeters);
 await page.keyboard.press('e');await page.waitForFunction(()=>mindthecabDebug.snapshot().brakeCylinderPressurePa>100000);await page.waitForTimeout(250);assert.notDeepEqual((await parts())[13].rotation,moving[13].rotation);
 await page.setViewportSize({width:1280,height:960});await load(id);await capture('after-4by3');
 await page.setViewportSize({width:1600,height:936});
 for(const [name,id]of [['kwun-tong','compatible:route-19aea975d3ec04be:train-kwun-tong-line-a279-a262-remastered'],['prepared-tsuen-wan','compatible:tsuen-wan:a279-remastered']]){await load(id);await capture(name);}
 await load('island-line-full-remastered-a246-remastered',true);const island=await capture('island-comparison');assert.equal(island.cab.brightness,.35);
 assert.deepEqual(errors,[]);await writeFile(`${out}/runtime-results.json`,JSON.stringify({results,errors,method:'Visible normal play: source/remaster views, physical departure, needle/handle rotation, door states, emergency pressure response, 4:3 framing, every inherited route/configuration pair. Island tunnel comparison uses paused route inspection. No full route or listening acceptance is claimed.'},null,2));
 console.log('PASS A279 views, three pairings, 4:3, moving speed/pressure needles, handle and door lamps');
}finally{await browser.close();}
