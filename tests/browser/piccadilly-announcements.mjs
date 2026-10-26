import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:4192',out='reference-content/piccadilly-announcement-repair/evidence';
const candidate=JSON.parse(await readFile('reference-content/piccadilly-announcement-repair/saved-v1/candidate.json','utf8'));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']}),results=[];
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 for(const variant of candidate.variants){
  const result=await page.evaluate(async({id,resource})=>{
   const {loadSessionContent}=await import('/src/client/sessionContent.ts'),{TrainAudio}=await import('/src/client/audio.ts'),{createService}=await import('/src/core/service.ts'),{serviceDrivingCommands}=await import('/src/core/serviceReplay.ts');
   const loaded=await loadSessionContent('?service=bulk-'+id+'-train-lt1973'),s=loaded.service,stop=s.serviceStops.find(x=>x.id==='knightsbridge');
   if(stop.arrivalAssetId!==resource.id)throw Error('Missing loaded Knightsbridge binding');
   const context=new AudioContext();let decoded;try{const a=s.assets[stop.arrivalAssetId],response=await fetch(a.url),buffer=await context.decodeAudioData(await response.arrayBuffer());let peak=0;for(const v of buffer.getChannelData(0))peak=Math.max(peak,Math.abs(v));decoded={durationSeconds:buffer.duration,channels:buffer.numberOfChannels,peak};}finally{await context.close();}
   // Replay the actual package from Baron's Court using ordinary driving controls.
   const configuration={startPositionMeters:s.scenario.startPositionMeters,stops:s.serviceStops,announcements:s.announcements,speedLimits:s.speedLimitEvents,routeSignals:s.routeSignals,adhesionEvents:s.adhesionEvents},sim=createService(s.route,loaded.train,configuration);
   let arrival,arrivalState;
   for(let i=0;i<300000&&!arrival;i++){
    for(const command of serviceDrivingCommands(sim.state,loaded.train,configuration))sim.dispatch(command);sim.step();
    arrival=sim.drainEvents().find(e=>e.type==='arrivalCue'&&e.stationId==='knightsbridge');if(arrival)arrivalState=sim.state;
   }
   if(!arrival)throw Error('Replay did not produce Knightsbridge arrival');
   const audio=new TrainAudio(loaded.train,s,loaded.manifest.presentation.assetSourcePrefix);await audio.start();
   try{audio.update(arrivalState,[arrival]);audio.update(arrivalState,[arrival]);const resources=audio.resources();return {id,stop,decoded,arrival,ticks:sim.state.tick,positionMeters:sim.state.positionMeters,completedStopIds:sim.state.completedStopIds,playCount:resources.playCounts[resource.id],oneShots:resources.oneShots,audioErrors:resources.errors};}finally{audio.pause();}
  },{id:variant.id,resource:candidate.resource});
  await writeFile(out+'/'+variant.id+'.json',JSON.stringify(result,null,2));
  assert.ok(Math.abs(result.decoded.durationSeconds-candidate.resource.durationSeconds)<.001);assert.equal(result.decoded.channels,1);assert.ok(result.decoded.peak>.01);assert.equal(result.playCount,1);assert.equal(result.oneShots,1);assert.deepEqual(result.audioErrors,[]);assert.ok(Math.abs(result.positionMeters-variant.stop.positionMeters)<=5);
  results.push(result);console.log('PASS',variant.id,'actual package replay → Knightsbridge arrival → one audio playback');
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/browser.json',JSON.stringify({passed:true,browser:browser.version(),results,errors},null,2));
}finally{await browser.close();}
