import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:5173',out='reference-content/piccadilly-import/evidence';
await mkdir(out,{recursive:true});
const catalog=JSON.parse(await readFile('public/content/catalog.json','utf8'));
const launches=catalog.launches.filter(l=>['train-lt1973','train-lt1973-remastered'].includes(l.trainId));assert.equal(launches.length,3);
assert.equal(catalog.routes.filter(r=>r.sourcePath.includes('Piccadilly')&&r.availability==='unsupported').length,2);
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const launch of launches){
  assert.equal(launch.routeFamilyId,'piccadilly-line');assert.ok(['lt1973','lt1973-remastered'].includes(launch.trainFamilyId));
  await page.goto(`${base}/?service=${launch.id}`);
  await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>window.mindthecabDebug&&!window.mindthecabDebug.snapshot().paused,{},{timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(report.trainId,launch.trainId);assert.equal(report.cabKind,'source');assert.equal(report.snapshot.positionMeters,68294);assert.equal(report.errors.length,0);
  assert.equal(report.audio.errors.length,0);assert.ok(report.world.activeMeshes>0);
  await page.screenshot({path:`${out}/${launch.routeId}.png`});
  results.push({launchId:launch.id,report});console.log('PASS',launch.title);
 }
 const peak=launches.find(l=>catalog.routes.find(r=>r.id===l.routeId).sourcePath.endsWith('Peak.csv'));
 const spatial=await page.evaluate(async id=>{
  const {loadSessionContent}=await import('/src/client/sessionContent.ts'),{TrainAudio}=await import('/src/client/audio.ts');
  const loaded=await loadSessionContent('?service='+id),audio=new TrainAudio(loaded.train,loaded.service,loaded.manifest.presentation.assetSourcePrefix);
  await audio.start();const cue=loaded.service.ambientSounds[0],state={speedMps:20,motorAccelerationMps2:0,actualBrakeNotch:0,paused:false,phase:'driving',brakeCylinderPressurePa:0};
  audio.setEnvironment(cue.positionMeters-100);audio.update(state,[]);const approach=audio.resources();
  audio.setEnvironment(cue.positionMeters+100);audio.update(state,[]);const recede=audio.resources();
  audio.pause();return{cue,approach,recede,paused:audio.resources()};
 },peak.id);
 assert.equal(spatial.approach.spatialVoices.length,1);assert.ok(spatial.approach.spatialVoices[0].playbackRate>1);assert.ok(spatial.recede.spatialVoices[0].playbackRate<1);assert.equal(spatial.paused.spatialVoices.length,0);assert.deepEqual(spatial.approach.errors,[]);assert.deepEqual(errors,[]);
 await writeFile(`${out}/browser.json`,JSON.stringify({passed:true,browser:browser.version(),results,spatial,errors},null,2));console.log('PASS actual crowd recording: spatial loop, approach/recession Doppler and pause cleanup');
}finally{await browser.close();}
