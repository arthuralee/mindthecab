import assert from'node:assert/strict';import{mkdir,writeFile}from'node:fs/promises';import{chromium}from'@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:43189',out='reference-content/evidence/cab-brightness';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:false,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
 const catalog=await(await page.request.get(base+'/content/catalog.json')).json(),launch=catalog.launches.find(l=>l.routeId==='route-08e23b193acff69f'&&l.trainId==='train-r46-2014-8-car');assert.ok(launch);
 await page.goto(base+'/?service='+encodeURIComponent(`compatible:${launch.routeId}:train-r46-2014-8-car-remastered`)+'&inspect=route&at=8800&cab=1&hud=1');await page.bringToFront();
 const sample=async distance=>{
  const input=page.getByRole('spinbutton',{name:'Go to distance'});await input.fill(String(distance));await input.press('Enter');await input.blur();
  await page.waitForFunction(d=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.ready&&r.routeScanner.renderedMeters===d&&Math.abs(r.cab.brightness-r.cab.targetBrightness)<.001;},distance,{timeout:120000});
  const frame=await page.evaluate(()=>window.mindthecabDebug.report().allFrameCount);await page.waitForFunction(n=>window.mindthecabDebug.report().allFrameCount>n+2,frame);
  const value=await page.evaluate(()=>{const r=window.mindthecabDebug.report(),c=document.querySelector('#cab').getContext('2d');let red=[0,0,0,0];const digits=c.getImageData(510,658,28,22).data;for(let i=0;i<digits.length;i+=4)if(digits[i]>red[0]&&digits[i]>digits[i+1]*1.5)red=Array.from(digits.slice(i,i+4));return{cab:r.cab,scanner:r.routeScanner,frames:r.allFrameCount,paint:Array.from(c.getImageData(350,500,1,1).data),windowAlpha:c.getImageData(600,400,1,1).data[3],digit:red,worldFilter:getComputedStyle(document.querySelector('#world')).filter,hudFilter:getComputedStyle(document.querySelector('.instruments')).filter,paused:r.snapshot.paused};});
  assert.equal(value.windowAlpha,0);assert.equal(value.worldFilter,'none');assert.equal(value.hudFilter,'none');assert.equal(value.paused,true);results.push({distance,...value});return value;
 };
 await page.getByRole('spinbutton',{name:'Go to distance'}).waitFor({timeout:120000});
 const outdoor=await sample(8800);await page.screenshot({path:out+'/outdoor.png'});
 assert.ok(Math.abs(outdoor.cab.brightness-190/255)<.001);
 const tunnel=await sample(9000);await page.screenshot({path:out+'/tunnel.png'});assert.equal(tunnel.cab.brightness,.35);assert.ok(tunnel.paint[0]<outdoor.paint[0]*.55);assert.deepEqual(tunnel.digit,outdoor.digit);assert.ok(tunnel.digit[0]>100);
 const station=await sample(9300);await page.screenshot({path:out+'/lit-station.png'});assert.ok(station.cab.brightness>.97);
 const exit=await sample(13200);await page.screenshot({path:out+'/outdoor-return.png'});assert.ok(exit.cab.brightness>.94);
 const before=await sample(8873),transition=await sample(8874),inside=await sample(8875);assert.ok(before.cab.brightness>transition.cab.brightness);assert.ok(transition.cab.brightness>inside.cab.brightness);
 // Actual scanner motion across the authored portal, without changing simulation state.
 await sample(8860);await page.getByRole('combobox',{name:'Scan speed'}).selectOption('25');await page.locator('[data-scan="play"]').click();await page.waitForFunction(()=>window.mindthecabDebug.report().routeScanner.renderedMeters>8900,null,{timeout:30000});await page.locator('[data-scan="play"]').click();
 const moving=await page.evaluate(()=>window.mindthecabDebug.report());assert.ok(moving.cab.brightness<.4);assert.ok(moving.routeScanner.renderedMeters>8900);assert.deepEqual(moving.errors,[]);assert.deepEqual(errors,[]);
 await writeFile(out+'/results.json',JSON.stringify({results,motion:{frames:moving.allFrameCount,renderedMeters:moving.routeScanner.renderedMeters,cab:moving.cab,p95Ms:moving.p95Ms},errors,method:'Visible ordinary route scanner with real scene movement; simulation paused/audio off. Pixel checks verify cab paint darkens, speed digits remain unchanged, glass stays transparent, and no world/HUD filter is applied.'},null,2));
 console.log('PASS source-authored tunnel/station/daylight exposure, portal interpolation and motion, preserved speed pixels, transparent glass and unaffected HUD/world');
}finally{await browser.close();}
