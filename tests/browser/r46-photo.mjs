import assert from'node:assert/strict';import{mkdir,writeFile}from'node:fs/promises';import{chromium}from'@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:43188',out=process.env.EVIDENCE_DIR??'reference-content/evidence/r46-photo-v3';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:false,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json(),full=catalog.launches.find(l=>l.trainId==='train-r46-2014-4-car-remastered').routeId;
 for(const[routeId,trainId]of[[full,'train-r46-2014-4-car-remastered'],['nyc-f-remastered','train-r46-2014-8-car-remastered'],['nyc-f','train-r46-2014-8-car-remastered']]){
  const service=`compatible:${routeId}:${trainId}`;await page.goto(base+'/?service='+encodeURIComponent(service));await page.bringToFront();await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
  await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused,null,{timeout:120000});await page.locator('dialog').waitFor({state:'hidden'});
  const frame=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);await page.waitForFunction(prev=>window.mindthecabDebug.report().allFrameCount>prev+3,frame);
  const report=await page.evaluate(()=>window.mindthecabDebug.report());assert.equal(report.trainId,trainId);assert.equal(report.routeId,routeId);assert.equal(report.cab.format,'normalized-cab');assert.deepEqual(report.errors,[]);
  if(routeId==='nyc-f'){
   for(const[width,height]of[[1440,900],[1280,960],[1280,720],[390,844]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(150);
    const layout=await page.locator('#cab').evaluate(canvas=>{const a=canvas.getBoundingClientRect(),b=canvas.parentElement.getBoundingClientRect(),c=canvas.getContext('2d');return{width:canvas.width,height:canvas.height,top:a.top,parentTop:b.top,bottom:a.bottom,parentBottom:b.bottom,left:a.left,parentLeft:b.left,upperPillar:c.getImageData(300,10,1,1).data[3],upperWindow:c.getImageData(600,10,1,1).data[3]};});
    assert.equal(layout.width,1280);assert.equal(layout.height,960);assert.ok(layout.top<=layout.parentTop+1);assert.ok(Math.abs(layout.bottom-layout.parentBottom)<1);assert.ok(Math.abs(layout.left-layout.parentLeft)<1);assert.ok(layout.upperPillar>=250);assert.equal(layout.upperWindow,0);
    await page.screenshot({path:`${out}/photo-${width}x${height}.png`});results.push({service,width,height,layout});
   }
   await page.setViewportSize({width:1440,height:900});await page.locator('#world').click();await page.keyboard.press('j');const released=await page.evaluate(()=>window.mindthecabDebug.snapshot().brakeNotch);assert.ok(released<report.snapshot.brakeNotch);
   await page.locator('[data-action="brakeUp"]').click();assert.equal(await page.evaluate(()=>window.mindthecabDebug.snapshot().brakeNotch),report.snapshot.brakeNotch);
   await page.waitForFunction(()=>{const s=window.mindthecabDebug.snapshot();return s.dwellSeconds>=s.nextStop.dwellSeconds-1e-8;},null,{timeout:120000});
   await page.locator('[data-action="doors"]').click();assert.equal(await page.evaluate(()=>window.mindthecabDebug.snapshot().doorsOpen),false);await page.locator('[data-action="coast"]').click();await page.locator('#world').click();await page.keyboard.press('d');
   await page.waitForFunction(()=>window.mindthecabDebug.snapshot().speedMps>.1,null,{timeout:30000});const moving=await page.evaluate(()=>window.mindthecabDebug.report());assert.ok(moving.snapshot.powerNotch>0);assert.equal(moving.snapshot.brakeNotch,0);
   await page.screenshot({path:out+'/moving.png'});results.push({service,movingSpeedMps:moving.snapshot.speedMps,resources:moving.cab});
  }else results.push({service,resources:report.cab});
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/results.json',JSON.stringify({results,errors},null,2));console.log('PASS two photographic formations, original/remastered routes, four frame sizes, transparent upper glass, live controls and bounded departure');
}finally{await browser.close();}
