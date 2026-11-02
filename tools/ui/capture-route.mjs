/** Matching route-inspector captures for any saved service; never publishes preview assets. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
const [serviceId, positions='0', destination]=process.argv.slice(2);
if(!serviceId||serviceId==='--help'){
 console.log('Usage: node tools/ui/capture-route.mjs <service-id> [distance,distance,...] [new-evidence-directory]\nEnvironment: BASE_URL, BROWSER_EXECUTABLE, HEADLESS=1, VIEWPORT_WIDTH, VIEWPORT_HEIGHT, CAPTURE_CAB=0|1, CAPTURE_HUD=0|1, CAPTURE_PROFILE=1, CAPTURE_CLEAN=1');
 process.exit(serviceId==='--help'?0:1);
}
const distances=positions.split(',').map(Number),width=Number(process.env.VIEWPORT_WIDTH??1440),height=Number(process.env.VIEWPORT_HEIGHT??900);
if(!distances.length||distances.some(n=>!Number.isFinite(n)||n<0)||![width,height].every(n=>Number.isInteger(n)&&n>0))throw Error('Use nonnegative distances and positive viewport dimensions');
let out;
if(destination){out=path.resolve(destination);await mkdir(path.dirname(out),{recursive:true});await mkdir(out);}
else {const root=path.resolve('reference-content/evidence/route-capture');await mkdir(root,{recursive:true});out=await mkdtemp(path.join(root,'review-'));}
const base=process.env.BASE_URL??'http://127.0.0.1:5173',headless=process.env.HEADLESS==='1';
const cab=process.env.CAPTURE_CAB??'1',hud=process.env.CAPTURE_HUD??'1';
assert(['0','1'].includes(cab)&&['0','1'].includes(hud),'Use 0 or 1 for CAPTURE_CAB and CAPTURE_HUD');
const browser=await chromium.launch({headless,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width,height}}),errors=[],captures=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 for(const [index,distance] of distances.entries()){
  const url=new URL('/',base);url.search=new URLSearchParams({service:serviceId,inspect:'route',at:String(distance),cab,hud}).toString();
  await page.goto(url.href);await page.bringToFront();
  await page.waitForFunction(d=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.ready&&r.routeScanner.renderedMeters===d&&r.world.delivery.pending.length===0;},distance,{timeout:120000});
  if(!headless)assert.equal(await page.evaluate(()=>document.visibilityState),'visible');
  const before=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);
  await page.waitForFunction(n=>window.mindthecabDebug.report().allFrameCount>n+3,before,{timeout:120000});
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.world.delivery.failures,{});
  let performanceSample;
  if(process.env.CAPTURE_PROFILE==='1'){
   assert(!headless,'Performance review requires a visible browser');await page.getByRole('button',{name:'Measure performance',exact:true}).click();const output=page.getByLabel('Performance sample');await output.waitFor({state:'visible',timeout:30000});performanceSample=JSON.parse(await output.textContent());assert.equal(performanceSample.backgrounded,false,'Performance sample was backgrounded');
  }
  const file=`${index+1}-${distance}m.png`;await page.screenshot({path:path.join(out,file)});
  if(process.env.CAPTURE_CLEAN==='1'){
   const style=await page.addStyleTag({content:'.route-scanner,.route-scanner-heading { visibility:hidden !important; }'});
   await page.screenshot({path:path.join(out,`${index+1}-${distance}m-clean.png`)});await style.evaluate(n=>n.remove());
  }
  const canvas=await page.locator('#world').screenshot();
  captures.push({distanceMeters:distance,file,worldSha256:createHash('sha256').update(canvas).digest('hex'),report,...(performanceSample?{performanceSample}:{})});
 }
 assert.deepEqual(errors,[]);
 await writeFile(path.join(out,'capture.json'),JSON.stringify({serviceId,base,headless,viewport:{width,height},browser:browser.version(),captures,errors,method:'Ordinary route inspector; exact rendered distance and fresh frames verified before captures. Simulation paused; visual/listening acceptance separate.'},null,2)+'\n');
 console.log(JSON.stringify({out,captures:captures.length}));
}finally{await browser.close();}
