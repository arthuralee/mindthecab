import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {mkdir,writeFile} from 'node:fs/promises';
const mode=process.env.REVIEW_MODE??'after',base=process.env.BASE_URL??'http://127.0.0.1:4194',out=`reference-content/evidence/island-screen-doors/${mode}`;await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
const launch='island-line-full-remastered-a246-remastered';
const stations=[{name:'Wan Chai',stop:3045,view:3000},{name:'Causeway Bay',stop:4195,view:4100},{name:'Tin Hau',stop:5195,view:5100},{name:'Fortrnees Hill',stop:5895,view:5800},{name:'North Point',stop:7095,view:7000},{name:'Quarry Bay',stop:7895,view:7800}];
const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const ready=()=>page.waitForFunction(()=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.ready&&r.routeScanner.positionMeters===r.routeScanner.renderedMeters;},null,{timeout:90000});
try{
 const views=[];
 await page.goto(`${base}/?service=${launch}&inspect=route&at=3000&cab=1`);await page.bringToFront();await ready();
 for(const station of stations){
  await page.getByRole('spinbutton',{name:'Go to distance'}).fill(String(station.view));await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');await ready();
  const r=await report();assert.equal(r.routeScanner.renderedMeters,station.view);assert.deepEqual(r.world.delivery.failures,{});
  const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save frame',exact:true}).click();await(await downloadEvent).saveAs(`${out}/${station.view}.png`);views.push({station,world:r.world,camera:r.camera,cab:r.cab});
 }
 await writeFile(`${out}/views.json`,JSON.stringify({browser:browser.version(),views,errors},null,2));
 if(mode==='before'){assert.deepEqual(errors,[]);console.log('PASS six baseline station views');}
 else if(process.env.SCAN_ONLY==='1'){
  await page.getByRole('spinbutton',{name:'Go to distance'}).fill('0');await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');await ready();await page.getByRole('combobox',{name:'Scan speed'}).selectOption('500');await page.getByRole('button',{name:'Scan route',exact:true}).click();
  const samples=[],start=Date.now();let end;
  while(Date.now()-start<60000){await page.waitForTimeout(250);const r=await report();samples.push({position:r.routeScanner.renderedMeters,resident:r.world.delivery.resident.length,meshes:r.world.sceneMeshes,heap:r.heapBytes,failures:r.world.delivery.failures});if(r.routeScanner.renderedMeters===7900&&r.routeScanner.ready&&!r.routeScanner.playing){end=r;break;}}
  assert.ok(end,'Whole-route screen-door scan must finish');assert.equal(end.snapshot.timeSeconds,0);assert.ok(samples.every(s=>s.resident<=4&&!Object.keys(s.failures).length));assert.deepEqual(errors,[]);
  const result={browser:browser.version(),seconds:(Date.now()-start)/1000,peakResident:Math.max(...samples.map(s=>s.resident)),peakMeshes:Math.max(...samples.map(s=>s.meshes)),samples,errors};await writeFile(`${out}/scan.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({seconds:result.seconds,peakResident:result.peakResident,peakMeshes:result.peakMeshes,errors}));
 }else{
  await page.goto(`${base}/?service=${launch}`);await page.getByRole('button',{name:'Play',exact:true}).click({timeout:90000});await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  const arrivals=[],motion=[];let closing;
  for(const station of stations){
   await page.locator('.player-toolbar [data-player="stations"]').click();await page.getByRole('button',{name:`Jump to ${station.name}`,exact:true}).click();
   await page.waitForFunction(stop=>{const r=window.mindthecabDebug.report();return !r.snapshot.paused&&r.snapshot.positionMeters===stop&&r.world.delivery.ready&&r.world.platformDoors.stations.find(s=>s.stopMeters===stop)?.fraction>.99&&r.world.platformDoors.stations.filter(s=>s.stopMeters!==stop).every(s=>s.fraction===0);},station.stop,{timeout:90000});
   const open=await report();assert.equal(open.world.platformDoors.stations.length,9);assert.ok(open.world.platformDoors.leaves.some(l=>Math.hypot(...l.position.map((v,i)=>v-l.closed[i]))>1));assert.deepEqual(open.audio.errors,[]);arrivals.push({name:station.name,open});
   await page.screenshot({path:`${out}/open-${station.stop}.png`});
   if(station.stop===3045||station.stop===4195){
    await page.waitForFunction(()=>window.mindthecabDebug.snapshot().dwellSeconds>=15,null,{timeout:25000});await page.locator('[data-action="doors"]').click();
    await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.stations.every(s=>s.fraction===0),null,{timeout:10000});
    const closed=await report();assert.equal(closed.snapshot.doorsOpen,false);assert.ok(closed.world.platformDoors.leaves.every(l=>Math.hypot(...l.position.map((v,i)=>v-l.closed[i]))<.001));closing={...closing,[station.name]:closed};
    if(station.stop===3045){await page.locator('[data-action="coast"]').click();for(let i=0;i<3;i++)await page.locator('[data-action="powerUp"]').click();
     for(let i=0;i<20;i++){await page.waitForTimeout(1000);const r=await report();motion.push({position:r.snapshot.positionMeters,time:r.snapshot.timeSeconds,heap:r.heapBytes,resident:r.world.delivery.resident.length,failures:r.world.delivery.failures,audioErrors:r.audio.errors,p95:r.traversalP95Ms,streamingMax:r.traversalStreamingMaxFrameMs,over100:r.traversalStreamingFramesOver100Ms});}
     assert.ok(motion.at(-1).position>3150);assert.ok(motion.every(s=>!Object.keys(s.failures).length&&!s.audioErrors.length));await page.screenshot({path:`${out}/departure.png`});
    }
   }
  }
  assert.deepEqual(errors,[]);await writeFile(`${out}/review.json`,JSON.stringify({browser:browser.version(),views,arrivals,closing,motion,errors},null,2));console.log(JSON.stringify({stationsOpened:arrivals.length,stationsClosed:Object.keys(closing),p95:motion.at(-1).p95,streamingMax:motion.at(-1).streamingMax,over100:motion.at(-1).over100,errors},null,2));
 }
}catch(error){await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),errors,report:await report().catch(()=>null)},null,2));throw error;}finally{await browser.close();}
