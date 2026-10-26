import{chromium}from'@playwright/test';import assert from'node:assert/strict';import{mkdir,writeFile}from'node:fs/promises';
const mode=process.env.REVIEW_MODE??'after',base=process.env.BASE_URL??'http://127.0.0.1:4194',out=`reference-content/evidence/sheung-wan-doors/${mode}`;await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
const report=()=>page.evaluate(()=>window.mindthecabDebug.report()),ready=()=>page.waitForFunction(()=>{const s=window.mindthecabDebug?.report().routeScanner;return s?.ready&&s.positionMeters===s.renderedMeters;},null,{timeout:90000});
const launch='island-line-full-remastered-a246-remastered';
try{
 await page.goto(`${base}/?service=${launch}&inspect=route&at=317.5&cab=1`);await page.bringToFront();await ready();const views=[];
 for(const distance of [225,317.5,337.5,362.5,450,465,477.5]){await page.getByRole('spinbutton',{name:'Go to distance'}).fill(String(distance));await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');await ready();const r=await report();assert.equal(r.routeScanner.renderedMeters,distance);assert.deepEqual(r.world.delivery.failures,{});const event=page.waitForEvent('download');await page.getByRole('button',{name:'Save frame',exact:true}).click();await(await event).saveAs(`${out}/${distance}.png`);views.push({distance,camera:r.camera,world:r.world});}
 let open,closed,motion;
 if(mode==='after'&&process.env.VIEWS_ONLY!=='1'){
  await page.goto(`${base}/?service=${launch}`);await page.getByRole('button',{name:'Play',exact:true}).click({timeout:90000});await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  await page.locator('.player-toolbar [data-player="stations"]').click();await page.getByRole('button',{name:'Jump to Sheung Wan',exact:true}).click();
  await page.waitForFunction(()=>{const r=window.mindthecabDebug.report();return r.snapshot.positionMeters===445&&!r.snapshot.paused&&r.world.delivery.ready&&r.world.platformDoors.stations.find(s=>s.stopMeters===445)?.fraction>.99;},null,{timeout:90000});open=await report();assert.ok(open.world.platformDoors.leaves.filter(l=>l.name.includes('psd-added/')).some(l=>Math.hypot(...l.position.map((v,i)=>v-l.closed[i]))>1));assert.ok(open.world.platformDoors.stations.filter(s=>s.stopMeters!==445).every(s=>s.fraction===0));
  await page.waitForFunction(()=>window.mindthecabDebug.snapshot().dwellSeconds>=15,null,{timeout:25000});await page.locator('[data-action="doors"]').click();await page.waitForFunction(()=>window.mindthecabDebug.report().world.platformDoors.stations.every(s=>s.fraction===0));closed=await report();
  assert.ok(closed.world.platformDoors.leaves.every(l=>Math.hypot(...l.position.map((v,i)=>v-l.closed[i]))<.001));
  await page.locator('[data-action="coast"]').click();for(let i=0;i<3;i++)await page.locator('[data-action="powerUp"]').click();await page.waitForFunction(()=>window.mindthecabDebug.snapshot().positionMeters>510,null,{timeout:20000});motion=await report();assert.deepEqual(motion.world.delivery.failures,{});assert.deepEqual(motion.audio.errors,[]);
 }
 assert.deepEqual(errors,[]);await writeFile(`${out}/review.json`,JSON.stringify({browser:browser.version(),views,open,closed,motion,errors},null,2));console.log(JSON.stringify({mode,views:views.length,movingDoorsVerified:!!open,departureMeters:motion?.snapshot.positionMeters,errors},null,2));
}catch(error){await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),report:await report().catch(()=>null),errors},null,2));throw error;}finally{await browser.close();}
