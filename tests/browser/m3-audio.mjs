import { chromium } from '@playwright/test';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/m3-audio';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
 const page = await browser.newPage();
 await page.route('**/@vite/client', route => route.fulfill({status:200,contentType:'text/javascript',body:''}));
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 await page.goto((process.env.BASE_URL ?? 'http://127.0.0.1:5173') + '/tests/browser/m3-audio.html');
 const reports=[];
 for (const remastered of (process.env.AUDIO_MODE==='remastered' ? [true] : [false,true])) {
  console.log('Capturing', remastered ? 'remastered' : 'original');
  const result = await page.evaluate(async remastered => {
   const [{ TrainAudio }, { createService }, { serviceDrivingCommands }] = await Promise.all([import('/src/client/audio.ts'), import('/src/core/service.ts'), import('/src/core/serviceReplay.ts')]);
   const manifest = await fetch('/content/island-line/manifest.json').then(r=>r.json());
   const [service, train] = await Promise.all([fetch(manifest.serviceUrl).then(r=>r.json()), fetch(manifest.trainUrl).then(r=>r.json())]);
   const configuration={startPositionMeters:service.scenario.startPositionMeters,stops:service.serviceStops,announcements:service.announcements,adhesionEvents:service.adhesionEvents};
   const sim=createService(service.route,train,configuration), frames=[], commands=[];
   let arrivedTick=null, events=sim.drainEvents();
   while(sim.state.tick<15000) {
    for(const command of serviceDrivingCommands(sim.state,train,configuration)) {commands.push({tick:sim.state.tick,command});sim.dispatch(command);events.push(...sim.drainEvents());}
    sim.step(); events.push(...sim.drainEvents());
    if(sim.state.tick%3===0) {frames.push({state:{...sim.state,rollingSoundIndex:service.runSoundEvents?.filter(e=>e.positionMeters<=sim.state.positionMeters).at(-1)?.runIndex??0},events});events=[];}
    if(sim.state.currentStopIndex>=1 && sim.state.speedMps===0 && !arrivedTick) arrivedTick=sim.state.tick;
    if(arrivedTick && sim.state.tick>arrivedTick+22*60) break;
   }
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({frames,commands}))))).map(v=>v.toString(16).padStart(2,'0')).join('');
   const audio=new TrainAudio(train,service);audio.setRemastered(remastered);await audio.start();audio.startCapture();
   const started=performance.now(), checkpoints=[], cues=[];
   for(let i=0;i<frames.length;i++) {
    const frame=frames[i];const target=started+i*50;const wait=target-performance.now();if(wait>0) await new Promise(r=>setTimeout(r,wait));
    audio.setEnvironment(frame.state.positionMeters);audio.update(frame.state,frame.events);
    if(frame.events.length)cues.push({captureSeconds:(performance.now()-started)/1000,tick:frame.state.tick,events:frame.events});
    if(i%100===0)checkpoints.push({captureSeconds:(performance.now()-started)/1000,state:frame.state,audio:audio.resources()});
   }
   const blob=await audio.stopCapture();const resources=audio.resources();audio.pause();
   const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);
   return {base64:btoa(binary),remastered,replaySha256:hash,commands,checkpoints,cues,resources,buildId:manifest.buildId,durationSeconds:frames.length*.05,arrivedTick,userAgent:navigator.userAgent};
  },remastered);
  const {base64,...report}=result;const name=remastered?'remastered':'original';
  await writeFile(`${out}/${name}.webm`,Buffer.from(base64,'base64'));await writeFile(`${out}/${name}.json`,JSON.stringify(report,null,2));reports.push(report);
  assert.equal(report.resources.errors.length,0);assert.ok(report.arrivedTick,'Replay includes first arrival');
 }
 if(reports.length===1)reports.unshift(JSON.parse(await readFile(`${out}/original.json`,'utf8')));
 assert.equal(reports[0].replaySha256,reports[1].replaySha256);
 assert.deepEqual(errors,[]);await writeFile(`${out}/comparison.json`,JSON.stringify({browser:browser.version(),replaySha256:reports[0].replaySha256,errors,method:'Actual real-time browser TrainAudio; same deterministic createService replay in both modes, sampled each three fixed ticks. Dedicated audio harness excludes scenery/performance measurement. Human listening pending.'},null,2));
 console.log('PASS matched browser audio',reports.map(r=>({mode:r.remastered,duration:r.durationSeconds,replay:r.replaySha256})));
} finally {await browser.close();}
