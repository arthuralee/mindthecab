import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const root=process.env.PUBLIC_ROOT??'public',base=process.env.BASE_URL??'http://localhost:5173',out='reference-content/evidence/f-announcements/queens-plaza';
const read=async url=>JSON.parse(await readFile(root+url,'utf8'));
const catalog=await read('/content/catalog.json'),manifest=await read('/content/routes/nyc-f/manifest.json');
const candidate=JSON.parse(await readFile('reference-content/f-announcement-repair/saved-v2/candidate.json','utf8'));
const targets=candidate.variants.filter(v=>v.stationSounds.some(c=>c.departure?.replacesSourceSha256));
assert.equal(targets.length,8);let launchCount=0;
for(const target of targets){const service=await read(manifest.variants[target.id].serviceUrl),stop=service.serviceStops.find(s=>s.id==='queens-plaza'),ely=service.serviceStops.find(s=>s.id==='23rd-street-ely-avenue');assert.ok(service.assets[stop.departureAssetId].sourcePath.endsWith('/QP_dep.wav'));assert.ok(service.assets[ely.departureAssetId].sourcePath.endsWith('/ely_dep.wav'));for(const launch of catalog.launches.filter(l=>l.routeId===target.id)){const override=launch.scenarioOverride.serviceStops.find(s=>s.id===stop.id);assert.equal(override.departureAssetId,stop.departureAssetId);assert.equal(override.departureSoundDurationSeconds,stop.departureSoundDurationSeconds);launchCount++;}}
await mkdir(out,{recursive:true});const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
 const page=await browser.newPage({viewport:{width:800,height:600}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const target=targets[0],launch=catalog.launches.find(l=>l.routeId===target.id),service=await read(manifest.variants[target.id].serviceUrl),stop=service.serviceStops.find(s=>s.id==='queens-plaza');
 await page.goto(base+'/?service='+launch.id);await page.getByRole('button',{name:'Play',exact:true}).click({timeout:120000});await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
 await page.keyboard.press('Escape');const dialog=page.locator('dialog');await dialog.getByRole('button',{name:'Stations',exact:true}).click();await dialog.getByRole('button',{name:'Jump to Queens Plaza',exact:true}).click();
 await page.waitForFunction(()=>{const r=window.mindthecabDebug.report();return !r.snapshot.paused&&r.world.delivery.ready;},null,{timeout:120000});
 await page.waitForFunction(id=>window.mindthecabDebug.report().audio.playCounts[id]===1,stop.departureAssetId,{timeout:30000});
 const report=await page.evaluate(()=>window.mindthecabDebug.report());assert.equal(report.snapshot.nextStop.id,stop.id);assert.deepEqual(report.audio.errors,[]);assert.deepEqual(report.errors,[]);assert.deepEqual(errors,[]);
 await writeFile(`${out}/review.json`,JSON.stringify({targets:targets.map(t=>t.id),launchCount,played:report.audio.playCounts[stop.departureAssetId],asset:service.assets[stop.departureAssetId],errors},null,2));console.log('PASS Queens Plaza recording at Queens Plaza; Ely unchanged;',targets.length,'services and',launchCount,'launches');
} finally {await browser.close();}
