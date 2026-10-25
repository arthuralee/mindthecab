import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/m2-browser';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=metal']});
try{
const page=await browser.newPage({viewport:{width:Number(process.env.VIEWPORT_WIDTH??1920),height:Number(process.env.VIEWPORT_HEIGHT??1080)}});
await page.addInitScript(()=>performance.setResourceTimingBufferSize(2000));const network=await page.context().newCDPSession(page);await network.send('Network.enable');let networkEncodedBytes=0;network.on('Network.loadingFinished',event=>networkEncodedBytes+=event.encodedDataLength);
const errors=[],requests=[],internalRequestFailures=[];page.on('pageerror',error=>{errors.push(error.message);console.log('PAGEERROR',error.message);});page.on('console',msg=>{if(msg.type()==='error')console.log('CONSOLE',msg.text());});page.on('requestfailed',request=>{const entry={url:request.url(),failure:request.failure()};if(/^https?:/.test(request.url()))requests.push(entry);else internalRequestFailures.push(entry);});page.on('response',response=>{if(response.status()>=400){requests.push({url:response.url(),status:response.status()});console.log('HTTP',response.status(),response.url());}});
await page.goto(process.env.BASE_URL ?? 'http://127.0.0.1:4173/?demo=imported');await page.waitForFunction(()=>window.mindthecabDebug && window.mindthecabDebug.report().firstFrameSinceNavigationMs!==null,{},{timeout:90000});await page.waitForTimeout(600);await page.screenshot({path:`${out}/entry.png`});
assert.equal(await page.locator('#capture').isDisabled(),true);
const explicitStartAt=Date.now();await page.getByRole('button',{name:'Enter cab'}).click();await page.waitForFunction(()=>window.mindthecabDebug.report().audio.buffers>0&&!window.mindthecabDebug.snapshot().paused);const audioStartReadyMs=Date.now()-explicitStartAt;const preload=await page.evaluate(()=>window.mindthecabDebug.report());assert.ok(preload.audio.buffers>=29);assert.equal(preload.audio.errors.length,0);assert.ok(preload.cab.images>=10);
// Source dwell interlock: closing doors and applying power immediately must hold.
await page.keyboard.press('o');await page.keyboard.press('d');assert.equal((await page.evaluate(()=>window.mindthecabDebug.snapshot())).powerNotch,0);
await page.keyboard.press('e');assert.equal((await page.evaluate(()=>window.mindthecabDebug.snapshot())).emergencyBrake,true);await page.keyboard.press('q');assert.equal((await page.evaluate(()=>window.mindthecabDebug.snapshot())).emergencyBrake,false);
await page.keyboard.press('h');await page.waitForTimeout(200);await page.getByRole('button',{name:'Sound on',exact:true}).click();assert.equal((await page.evaluate(()=>window.mindthecabDebug.report())).audio.muted,true);await page.getByRole('button',{name:'Sound muted',exact:true}).click();
await page.keyboard.press('Space');const held=await page.evaluate(()=>window.mindthecabDebug.snapshot());await page.waitForTimeout(400);assert.equal((await page.evaluate(()=>window.mindthecabDebug.snapshot())).tick,held.tick);assert.equal((await page.evaluate(()=>window.mindthecabDebug.report())).audio.loopVoices,0);
await page.locator('#reset').click();assert.equal((await page.evaluate(()=>window.mindthecabDebug.snapshot())).positionMeters,445);assert.equal((await page.evaluate(()=>window.mindthecabDebug.report())).audio.loopVoices,0);
await page.getByRole('button',{name:'Enter cab'}).click();await page.getByText('Developer',{exact:true}).click();
if(process.env.TRAINING==='1')await page.getByRole('button',{name:'Restrictive signal training'}).click();
await page.getByRole('button',{name:'Record audio output'}).click();await page.getByRole('button',{name:'Run assisted service'}).click();await page.getByText('Developer',{exact:true}).click();await page.keyboard.press('h');
const checkpoints=[];const start=Date.now();let lastPhase='';
while(true){await page.waitForTimeout(1000);const report=await page.evaluate(()=>window.mindthecabDebug.report());if(report.snapshot.phase!==lastPhase||Math.floor(report.snapshot.timeSeconds)%30===0){checkpoints.push(report);console.log(`tick${report.snapshot.tick} ${report.snapshot.phase} ${report.snapshot.positionMeters.toFixed(1)}m ${report.snapshot.speedMps.toFixed(2)}m/s audio${report.audio.loopVoices}`);lastPhase=report.snapshot.phase;}
 await writeFile(`${out}/checkpoint.json`,JSON.stringify({report,errors,requests,internalRequestFailures},null,2));
 if(report.snapshot.phase==='completed'||process.env.SMOKE_ONLY==='1')break;
 assert.equal(report.snapshot.paused,false,'Unintended pause during replay');assert.ok(Date.now()-start<400000,'Service replay timeout');
}
await page.screenshot({path:`${out}/driving.png`});await page.getByText('Developer',{exact:true}).click();await page.getByRole('button',{name:'Stop audio recording'}).click();await page.waitForFunction(()=>window.mindthecabDebug.recording()!==null);
const base64=await page.evaluate(async()=>{const blob=window.mindthecabDebug.recording();const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);return btoa(binary);});await writeFile(`${out}/browser-audio.webm`,Buffer.from(base64,'base64'));
const final=await page.evaluate(()=>({report:window.mindthecabDebug.report(),userAgent:navigator.userAgent,heap:performance.memory?{used:performance.memory.usedJSHeapSize,total:performance.memory.totalJSHeapSize}:null,resources:performance.getEntriesByType('resource').map(r=>({name:r.name,bytes:r.transferSize,duration:r.duration}))}));
await writeFile(`${out}/measurements.json`,JSON.stringify({browser:browser.version(),audioStartReadyMs,networkEncodedBytes,preload,checkpoints,...final,errors,requests,internalRequestFailures},null,2));
if(process.env.SMOKE_ONLY!=='1'){assert.equal(final.report.snapshot.completedStopIds.length,3);assert.equal(final.report.snapshot.phase,'completed');const counts=final.report.audio.playCounts;assert.equal(counts['DoorOpn.wav'],2);assert.equal(counts['DoorCls.wav'],2);assert.equal(counts['Leave.wav'],2);assert.equal(counts['Klaxon0.wav'],1);const service=await page.evaluate(async()=>fetch('/content/island-line/service.json').then(r=>r.json()));for(const event of service.announcements)assert.equal(counts[event.assetId],1,`Announcement ${event.id} must play once`);}
assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(final.report.audio.errors,[]);
await writeFile(`${out}/measurements.json`,JSON.stringify({browser:browser.version(),audioStartReadyMs,networkEncodedBytes,preload,checkpoints,...final,errors,requests,internalRequestFailures},null,2));
console.log('PASS',JSON.stringify(final.report));
}finally{await browser.close();}
