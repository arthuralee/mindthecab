import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const base=process.env.BASE_URL??'http://127.0.0.1:43194';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/r46-height';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:false,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],results=[];
 page.on('pageerror',error=>errors.push(error.message));
 // Preview the staged owner against byte-identical live dependencies before activation.
 if(process.env.TRAIN_MANIFEST){const body=await readFile(process.env.TRAIN_MANIFEST,'utf8');await page.route('**/content/trains/r46-remastered/manifest.json',route=>route.fulfill({contentType:'application/json',body}));}
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
 const full=catalog.launches.find(l=>l.routeId==='route-08e23b193acff69f'&&l.trainId==='train-r46-2014-4-car-remastered');assert.ok(full);
 const cases=[['nyc-f-r46',1145,.3,-.812],['nyc-f-remastered-r46',1145,.3,-.812],[full.id,9444,1.191,-.555]];
 for(const [service,at,xMeters,zMeters]of cases){
  await page.goto(`${base}/?service=${encodeURIComponent(service)}&inspect=route&at=${at}&cab=1`);await page.bringToFront();
  await page.waitForFunction(at=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.ready&&r.routeScanner.renderedMeters===at;},at,{timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.deepEqual(report.camera.driverEye,{xMeters,yMeters:2.5,zMeters});assert.equal(report.camera.verticalFovDegrees,45);assert.ok(Math.abs(report.camera.sourceDriverPitchRadians+5*Math.PI/180)<1e-12);assert.deepEqual(report.errors,[]);
  assert.equal(report.cab.format,'normalized-cab');await page.screenshot({path:`${out}/${service}-${at}.png`});
  results.push({service,at,camera:report.camera,scanner:report.routeScanner,cab:report.cab});
 }
 await page.getByRole('button',{name:'Scan route',exact:true}).click();
 await page.waitForFunction(()=>{const s=window.mindthecabDebug.report().routeScanner;return s.renderedMeters>9469;},null,{timeout:60000});
 await page.getByRole('button',{name:'Pause scan',exact:true}).click();
 await page.waitForFunction(()=>window.mindthecabDebug.report().routeScanner.ready);
 results.push({inspectionMotion:await page.evaluate(()=>window.mindthecabDebug.report().routeScanner)});
 // Ordinary launch verifies train presentation wins over the historical route eye.
 await page.goto(base+'/?service=nyc-f-r46');await page.bringToFront();
 await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,null,{timeout:120000});await page.locator('dialog').waitFor({state:'hidden'});
 const frame=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);await page.waitForFunction(n=>window.mindthecabDebug.report().allFrameCount>n+3,frame);
 const report=await page.evaluate(()=>window.mindthecabDebug.report());assert.equal(report.camera.driverEye.yMeters,2.5);assert.ok(Math.abs(report.camera.sourceDriverPitchRadians+5*Math.PI/180)<1e-12);assert.deepEqual(report.errors,[]);
 await page.screenshot({path:out+'/normal-cab.png'});await page.locator('#world').click();await page.keyboard.press('j');assert.ok(await page.evaluate(()=>window.mindthecabDebug.snapshot().brakeNotch)<report.snapshot.brakeNotch);
 assert.deepEqual(errors,[]);await writeFile(out+'/results.json',JSON.stringify({results,normalLaunch:{camera:report.camera,trainId:report.trainId,routeId:report.routeId},errors},null,2));
 console.log('PASS R46 4/8-car height/pitch, original/remastered/full F services, elevated/underground views, inspection motion and normal launch/brake control');
} finally {await browser.close();}
