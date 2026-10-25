import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:5173';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/a246-retirement';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1048,height:733}}),errors=[],requests=[],reports=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>requests.push(new URL(request.url()).pathname));
 await page.goto(base);
 await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
 assert.equal(catalog.trains.some(train=>['a246','train-island-line-a246'].includes(train.id)),false);
 assert.equal(existsSync('public/content/trains/a246'),false);
 for(const family of ['island-line','tsuen-wan']){
  await page.locator(`[data-family="${family}"]`).click();
  const labels=await page.locator('#library-train option').allTextContents();
  assert.equal(labels.filter(label=>/A246/.test(label)).length,1);
  assert.ok(labels.filter(label=>/A246/.test(label)).every(label=>label.includes('[Remastered]')));
 }
 await page.screenshot({path:`${out}/library.png`});
 const launches=catalog.launches.filter(launch=>launch.trainId==='a246-remastered');
 assert.ok(launches.length>=4);
 for(const launch of launches){
  await page.goto(base+'/?service='+encodeURIComponent(launch.id));
  await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(report.trainId,'a246-remastered');assert.equal(report.routeId,launch.routeId);
  assert.equal(report.cabKind,'saved-dimensional');assert.equal(report.world.renderer,'shared-route');
  assert.equal(report.snapshot.nextStop.name,launch.stops[0]);
  reports.push({id:launch.id,trainId:report.trainId,routeId:report.routeId,cab:report.cab});
 }
 await page.goto(base+'/?service='+encodeURIComponent('compatible:island-line:a246-remastered'));
 await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
 assert.equal(await page.evaluate(()=>window.mindthecabDebug.report().launchId),'island-line-a246');
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.locator('dialog').waitFor({state:'hidden',timeout:120000});
 assert.equal(await page.evaluate(()=>window.mindthecabDebug.snapshot().paused),false);
 assert.deepEqual(requests.filter(url=>url.startsWith('/content/trains/a246/')),[]);
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/results.json`,JSON.stringify({reports,errors},null,2));
 console.log('PASS sole A246 library choice, original package absent, all retained route pairings, saved cab, legacy compatible link, playable start and no retired asset requests');
}finally{await browser.close();}
