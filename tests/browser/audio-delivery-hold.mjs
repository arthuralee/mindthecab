import path from 'node:path';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const serviceId=process.env.SERVICE_ID;
if(!serviceId||process.argv.includes('--help')){console.log('Usage: SERVICE_ID=<launch-with-announcement> [EVIDENCE_DIR=<directory>] node tests/browser/audio-delivery-hold.mjs');process.exit(process.argv.includes('--help')?0:1);}
const out=process.env.EVIDENCE_DIR??`reference-content/evidence/audio-hold/${Date.now()}`;await mkdir(path.dirname(out),{recursive:true});await mkdir(out);
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
 const page=await browser.newPage();await page.route('**/@vite/client',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
 await page.goto((process.env.BASE_URL??'http://127.0.0.1:5173')+'/tests/browser/audio-harness.html');
 const result=await page.evaluate(async(serviceId)=>{
  const {TrainAudio}=await import('/src/client/audio.ts');
  const {loadSessionContent}=await import('/src/client/sessionContent.ts');
  const {manifest,service,train}=await loadSessionContent('?service='+encodeURIComponent(serviceId));
  assertAnnouncement();
  function assertAnnouncement(){if(!service.announcements?.length)throw Error('Choose a service with a route announcement');}
  const audio=new TrainAudio(train,service,manifest.presentation?.assetSourcePrefix);audio.setEnvironment(650);await audio.start();audio.startCapture();
  const state={speedMps:8,motorAccelerationMps2:1,actualBrakeNotch:0,paused:false,phase:'driving',brakeCylinderPressurePa:0};
  audio.update(state,[{id:'hold-announcement',type:'announcement',assetId:service.announcements[0].assetId}]);
  await new Promise(r=>setTimeout(r,300));const before=audio.resources();audio.setDeliveryHeld(true);
  await new Promise(r=>setTimeout(r,200));const held=audio.resources();
  await new Promise(r=>setTimeout(r,1400));const afterWait=audio.resources();
  audio.setDeliveryHeld(false);await new Promise(r=>setTimeout(r,700));const resumed=audio.resources();
  const blob=await audio.stopCapture();audio.pause();const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
  return{base64:btoa(binary),before,held,afterWait,resumed,method:'Actual browser AudioContext suspend freezes source offsets including in-flight announcement, then resumes same voices. No scenery dependency. Capture includes intentional delivery silence; not a loop dropout.'};
 },serviceId);
 const {base64,...report}=result;await writeFile(`${out}/delivery-held.webm`,Buffer.from(base64,'base64'));await writeFile(`${out}/delivery-held.json`,JSON.stringify(report,null,2));
 assert.equal(report.held.context,'suspended');assert.equal(report.afterWait.contextTimeSeconds,report.held.contextTimeSeconds);
 assert.equal(report.held.oneShots,report.before.oneShots);assert.ok(report.held.oneShots>0);
 assert.equal(report.resumed.context,'running');assert.ok(report.resumed.contextTimeSeconds>report.held.contextTimeSeconds+.4);
 assert.deepEqual(report.resumed.playCounts,report.before.playCounts);assert.deepEqual(report.resumed.loopSamples,report.before.loopSamples);
 assert.equal(report.resumed.activeAndFadingLoops,report.before.activeAndFadingLoops);
 console.log('PASS delivery-held audio clock and in-flight announcement offset preservation');
}finally{await browser.close();}
