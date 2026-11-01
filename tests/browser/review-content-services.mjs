/** Bounded normal-player review for explicit saved-library launches. No content mutation. */
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile}from 'node:fs/promises';
import path from 'node:path';
import{createHash}from 'node:crypto';
import{chromium}from '@playwright/test';
const[planFile,destination]=process.argv.slice(2);
assert(planFile&&destination,'Use <review-plan.json> <fresh-evidence-directory>');
const plan=JSON.parse(await readFile(planFile,'utf8')),out=path.resolve(destination);await mkdir(path.dirname(out),{recursive:true});await mkdir(out);
const base=process.env.BASE_URL??'http://127.0.0.1:5173',browser=await chromium.launch({headless:process.env.HEADLESS==='1',executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[],errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
 for(const[index,item]of plan.entries()){
  const url=new URL('/',base);url.searchParams.set('service',item.serviceId);
  if(item.fromLibrary){
   assert(item.familyId&&item.routeId,'Library review requires explicit familyId and routeId');await page.goto(base);await page.locator('#library-train').waitFor();await page.locator(`[data-family="${item.familyId}"]`).click();await page.locator('#library-variant').selectOption(item.routeId);await page.locator('#library-train').selectOption(item.serviceId);await page.getByRole('button',{name:'Play',exact:true}).click();
  }else await page.goto(url.href);
  await page.bringToFront();
  await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);await page.waitForFunction(()=>window.mindthecabDebug.report().allFrameCount>5);
  const start=await report();assert.deepEqual(start.errors,[]);assert.deepEqual(start.audio?.errors??[],[]);if(item.cabFormat)assert.equal(start.cab.format,item.cabFormat);
  const prefix=String(index+1).padStart(2,'0');await page.screenshot({path:path.join(out,prefix+'-start.png')});let moving,braking;
  if(item.drive){
   await page.waitForFunction(()=>{const s=window.mindthecabDebug.snapshot();return s.dwellSeconds+1e-8>=s.nextStop.dwellSeconds;},null,{timeout:120000});
   await page.keyboard.press('o');await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().doorsOpen);await page.keyboard.press('c');for(let n=0;n<(item.powerNotches??3);n++)await page.keyboard.press('d');
   await page.waitForFunction(()=>window.mindthecabDebug.snapshot().speedMps>1,null,{timeout:60000});
   if(item.driveSeconds!==undefined){assert(Number.isFinite(item.driveSeconds)&&item.driveSeconds>=0&&item.driveSeconds<=30,'driveSeconds must be 0–30');await page.waitForTimeout(item.driveSeconds*1000);}
   moving=await report();assert(moving.snapshot.positionMeters>start.snapshot.positionMeters+.1);const instrument=page.locator(item.cabFormat==='normalized-cab'?'#cab':'#world');
   const instrumentPixels=()=>item.cabFormat==='normalized-cab'?instrument.evaluate(canvas=>canvas.toDataURL('image/png')):instrument.screenshot(),before=await instrumentPixels();
   await page.screenshot({path:path.join(out,prefix+'-moving.png')});await page.keyboard.press('e');await page.waitForFunction(()=>window.mindthecabDebug.snapshot().brakeCylinderPressurePa>100000,null,{timeout:30000});
   await page.waitForTimeout(300);braking=await report();const after=await instrumentPixels();if(item.cabFormat==='normalized-cab')assert.notEqual(createHash('sha256').update(before).digest('hex'),createHash('sha256').update(after).digest('hex'),'Cab canvas instruments must respond during braking');await page.screenshot({path:path.join(out,prefix+'-braking.png')});
  }
  if(item.inspectMeters!==undefined){
   url.searchParams.set('inspect','route');url.searchParams.set('at',String(item.inspectMeters));url.searchParams.set('cab','1');url.searchParams.set('hud','1');await page.goto(url.href);await page.bringToFront();await page.waitForFunction(d=>{const s=window.mindthecabDebug?.report().routeScanner;return s?.ready&&s.renderedMeters===d;},item.inspectMeters,{timeout:120000});await page.screenshot({path:path.join(out,prefix+'-inspection.png')});
  }
  const end=await report();assert.deepEqual(end.errors,[]);assert.deepEqual(end.audio?.errors??[],[]);assert.deepEqual(end.world.delivery.failures,{});results.push({serviceId:item.serviceId,fromLibrary:!!item.fromLibrary,start,moving,braking,end});
  await writeFile(path.join(out,'review.json'),JSON.stringify({base,browser:browser.version(),results,errors,method:'Visible normal-player startup; selected launches drive with ordinary doors/power/emergency controls. Bounded technical and visual evidence, not full-route or listening acceptance.'},null,2)+'\n');
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({out,launches:results.length,moving:results.filter(r=>r.moving).length,errors}));
}finally{await browser.close();}
