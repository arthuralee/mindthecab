import assert from 'node:assert/strict';import {chromium} from '@playwright/test';import {existsSync} from 'node:fs';import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4192',out='reference-content/evidence/lt1973-retirement';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],requests=[],reports=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));await page.goto(base);await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json();assert.equal(catalog.trains.some(t=>t.id==='train-lt1973'),false);assert.equal(existsSync('public/content/trains/lt1973'),false);assert.equal(catalog.trains.filter(t=>t.baseFamilyId==='lt1973').length,1);
 await page.locator('[data-family="piccadilly-line"]').click();const labels=await page.locator('#library-train option').allTextContents();assert.equal(labels.length,1);assert.ok(labels[0].includes('[Remastered]'));await page.screenshot({path:out+'/library.png'});
 const launches=catalog.launches.filter(l=>l.trainId==='train-lt1973-remastered');assert.equal(launches.length,3);
 for(const launch of launches){
  assert.ok(launch.id.endsWith('-train-lt1973'));assert.ok(launch.scenarioOverride.serviceStops.find(s=>s.id==='knightsbridge').arrivalAssetId);
  await page.goto(base+'/?service='+encodeURIComponent(launch.id));await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});const before=await page.evaluate(()=>window.mindthecabDebug.report());assert.equal(before.trainId,'train-lt1973-remastered');assert.equal(before.routeId,launch.routeId);
  await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,{},{timeout:120000});const report=await page.evaluate(()=>window.mindthecabDebug.report());assert.deepEqual(report.audio.errors,[]);assert.deepEqual(report.errors,[]);assert.equal(report.snapshot.nextStop.name,launch.stops[0]);reports.push({launchId:launch.id,trainId:report.trainId,routeId:report.routeId,cabKind:report.cabKind,audioErrors:report.audio.errors});
 }
 await page.screenshot({path:out+'/remastered-cab.png'});await page.goto(base+'/?service='+encodeURIComponent('compatible:'+launches[0].routeId+':train-lt1973-remastered'));await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});assert.equal(await page.evaluate(()=>window.mindthecabDebug.report().launchId),launches[0].id);
 assert.deepEqual(requests.filter(p=>p.startsWith('/content/trains/lt1973/')),[]);assert.deepEqual(errors,[]);await writeFile(out+'/browser.json',JSON.stringify({passed:true,labels,reports,legacyCompatibleLink:true,noRetiredRequests:true,errors},null,2));console.log('PASS sole remastered choice, all three legacy service links, compatible URL, playable starts, announcements retained and no original package requests');
}finally{await browser.close();}
