import path from 'node:path';
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const cueIndex=process.argv.indexOf('--cues'),cuePlan=cueIndex>=0?JSON.parse(await readFile(process.argv[cueIndex+1],'utf8')):null;
if(cuePlan&&(!Array.isArray(cuePlan)||!cuePlan.length||cuePlan.some(c=>!c.serviceId||!['approach','arrival','departure'].includes(c.role)||!Number.isFinite(c.durationSeconds)||c.durationSeconds<=0||c.durationSeconds>60)))throw Error('Use an explicit nonempty cue plan with bounded durations');
const serviceIds=cuePlan?[...new Set(cuePlan.map(c=>c.serviceId))]:[process.env.SERVICE_ID,process.env.COMPARE_SERVICE_ID].filter(Boolean);
if(process.argv.includes('--help')||!serviceIds.length){
 console.log('Usage: SERVICE_ID=<launch-id> [COMPARE_SERVICE_ID=<same-operation-launch>] [EVIDENCE_DIR=<new-directory>] node tests/browser/capture-service-audio.mjs [--cues <explicit-cue-plan.json>]');
 process.exit(process.argv.includes('--help')?0:1);
}
const maximumTicks=Number(process.env.MAX_TICKS??15000);
if(!Number.isInteger(maximumTicks)||maximumTicks<60||maximumTicks>1000000)throw Error('MAX_TICKS must be an integer from 60 to 1000000');
const out = process.env.EVIDENCE_DIR ?? `reference-content/evidence/service-audio/${Date.now()}`;
await mkdir(path.dirname(out),{recursive:true});
await mkdir(out); // Require a fresh run; preserve prior recordings and partial evidence.
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
 const page = await browser.newPage();
 await page.route('**/@vite/client', route => route.fulfill({status:200,contentType:'text/javascript',body:''}));
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 await page.goto((process.env.BASE_URL ?? 'http://127.0.0.1:5173') + '/tests/browser/audio-harness.html');
 const reports=[];
 for (const serviceId of serviceIds) {
  console.log('Capturing', serviceId);
  const result = cuePlan?await capturePlannedCues(page,serviceId,cuePlan.filter(c=>c.serviceId===serviceId)):await page.evaluate(async ({serviceId,maximumTicks}) => {
   const [{ TrainAudio }, { createService }, { serviceDrivingCommands }] = await Promise.all([import('/src/client/audio.ts'), import('/src/core/service.ts'), import('/src/core/serviceReplay.ts')]);
   const {loadSessionContent}=await import('/src/client/sessionContent.ts');
   const {manifest,service,train}=await loadSessionContent('?service='+encodeURIComponent(serviceId));
   const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,adhesionEvents:service.adhesionEvents};
   const sim=createService(service.route,train,configuration), frames=[], commands=[];
   let arrivedTick=null, events=sim.drainEvents();
   while(sim.state.tick<maximumTicks) {
    for(const command of serviceDrivingCommands(sim.state,train,configuration)) {commands.push({tick:sim.state.tick,command});sim.dispatch(command);events.push(...sim.drainEvents());}
    sim.step(); events.push(...sim.drainEvents());
    if(sim.state.tick%3===0) {frames.push({state:{...sim.state,rollingSoundIndex:service.runSoundEvents?.filter(e=>e.positionMeters<=sim.state.positionMeters).at(-1)?.runIndex??0},events});events=[];}
    if(sim.state.currentStopIndex>=1 && sim.state.speedMps===0 && !arrivedTick) arrivedTick=sim.state.tick;
    if(arrivedTick && sim.state.tick>arrivedTick+22*60) break;
   }
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({frames,commands}))))).map(v=>v.toString(16).padStart(2,'0')).join('');
   const audio=new TrainAudio(train,service,manifest.presentation?.assetSourcePrefix);await audio.start();audio.startCapture();
   const started=performance.now(), checkpoints=[], cues=[];
   for(let i=0;i<frames.length;i++) {
    const frame=frames[i];const target=started+i*50;const wait=target-performance.now();if(wait>0) await new Promise(r=>setTimeout(r,wait));
    audio.setEnvironment(frame.state.positionMeters);audio.update(frame.state,frame.events);
    if(frame.events.length)cues.push({captureSeconds:(performance.now()-started)/1000,tick:frame.state.tick,events:frame.events});
    if(i%100===0)checkpoints.push({captureSeconds:(performance.now()-started)/1000,state:frame.state,audio:audio.resources()});
   }
   const blob=await audio.stopCapture();const resources=audio.resources();audio.pause();
   const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
   return {base64:btoa(binary),serviceId,replaySha256:hash,commands,checkpoints,cues,resources,buildId:manifest.buildId,durationSeconds:frames.length*.05,arrivedTick,userAgent:navigator.userAgent};
  },{serviceId,maximumTicks});
  const {base64,...report}=result;const name=cuePlan?'service-'+reports.length:reports.length?'comparison':'service';
  await writeFile(`${out}/${name}.webm`,Buffer.from(base64,'base64'));await writeFile(`${out}/${name}.json`,JSON.stringify(report,null,2));reports.push(report);
  assert.equal(report.resources.errors.length,0);if(!cuePlan)assert.ok(report.arrivedTick,'Replay includes first arrival');
 }
 if(!cuePlan&&reports.length===2)assert.equal(reports[0].replaySha256,reports[1].replaySha256,'Compared services must have identical tick-addressed operation');
 assert.deepEqual(errors,[]);await writeFile(`${out}/summary.json`,JSON.stringify({browser:browser.version(),replaySha256:reports[0].replaySha256,errors,services:reports.map(r=>({serviceId:r.serviceId,cues:r.cues})),method:cuePlan?'Targeted announcement events through the ordinary session loader and TrainAudio. Expected source hashes and play counts checked; recordings saved. This is not a driving/trigger-chain test or human listening acceptance.':'Actual real-time browser TrainAudio; same deterministic createService replay in both modes, sampled each three fixed ticks. Dedicated audio harness excludes scenery/performance measurement. Human listening pending. Optional comparison requires identical operation; a single capture makes no comparison claim.'},null,2));
 console.log(cuePlan?'PASS reviewed announcement playback':'PASS matched browser audio',reports.map(r=>cuePlan?{service:r.serviceId,cues:r.cues.length}:{service:r.serviceId,duration:r.durationSeconds,replay:r.replaySha256}));
} finally {await browser.close();}

async function capturePlannedCues(page,serviceId,selections){return page.evaluate(async({serviceId,selections})=>{
 const[{TrainAudio},{loadSessionContent},{contentUrl}]=await Promise.all([import('/src/client/audio.ts'),import('/src/client/sessionContent.ts'),import('/src/client/contentTransport.ts')]);
 const{manifest,service,train}=await loadSessionContent('?service='+encodeURIComponent(serviceId)),audio=new TrainAudio(train,service,manifest.presentation?.assetSourcePrefix);
 await audio.start();audio.startCapture();const cues=[];const state={speedMps:0,motorAccelerationMps2:0,actualBrakeNotch:0,paused:false,phase:'boarding',brakeCylinderPressurePa:0};
 for(const[index,selection]of selections.entries()){
  const cue=selection.role==='approach'?service.announcements.find(c=>c.id===selection.cueId):service.serviceStops.find(s=>s.id===selection.stopId),assetId=selection.role==='approach'?cue?.assetId:cue?.[selection.role+'AssetId'],asset=service.assets[assetId];
  if(!asset||asset.sourceSha256!==selection.sourceSha256||asset.sha256!==selection.deliverySha256)throw Error('Runtime announcement source differs from reviewed selection');
  const response=await fetch(contentUrl(asset.url));if(!response.ok)throw Error('Announcement response failed');const body=await response.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body))).map(v=>v.toString(16).padStart(2,'0')).join('');if(digest!==selection.deliverySha256)throw Error('Delivered announcement bytes differ from the reviewed recording');
  const decoded=await new OfflineAudioContext(1,1,48000).decodeAudioData(body.slice(0));
  if(Math.abs(decoded.duration-selection.durationSeconds)>.001)throw Error('Planned capture duration differs from the complete recording');
  const before=audio.resources().playCounts[assetId]??0;audio.setEnvironment(cue.positionMeters);audio.update(state,[{id:'review-'+index,type:selection.role==='approach'?'announcement':selection.role+'Cue',assetId}]);
  if(audio.resources().playCounts[assetId]!==before+1)throw Error('Selected announcement did not play once');
  const contextTimeSeconds=audio.resources().contextTimeSeconds,deadline=performance.now()+(selection.durationSeconds+15)*1000;
  // Startup/resume and a busy renderer can leave the audio clock behind wall time.
  // Keep the complete call, rather than ending a recording with its voice still live.
  while(audio.resources().contextTimeSeconds<contextTimeSeconds+decoded.duration+.15){
   if(performance.now()>deadline)throw Error('Audio clock did not complete the selected call');
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  if(audio.resources().oneShots!==0)throw Error('Selected announcement did not finish naturally');
  cues.push({role:selection.role,cueId:selection.cueId,stopId:selection.stopId,assetId,sourcePath:asset.sourcePath,sourceSha256:asset.sourceSha256,deliverySha256:asset.sha256,contextTimeSeconds,endedAtContextSeconds:audio.resources().contextTimeSeconds,durationSeconds:decoded.duration,naturallyCompleted:true});
 }
 const blob=await audio.stopCapture(),resources=audio.resources();audio.pause();const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
 return{base64:btoa(binary),serviceId,cues,resources,buildId:manifest.buildId,userAgent:navigator.userAgent};
},{serviceId,selections});}
