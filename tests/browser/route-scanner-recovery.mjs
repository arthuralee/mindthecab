import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4192',browser=await chromium.launch({headless:true,channel:'chrome'}),page=await browser.newPage({viewport:{width:1440,height:900}});
const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const ready=()=>page.waitForFunction(()=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.ready&&r.routeScanner.renderedMeters===r.routeScanner.positionMeters&&r.world.delivery.pending.length===0;},null,{timeout:90000});
try{
 await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered&inspect=route`);await ready();let fail=true;
 await page.route('**/content/routes/island-line-remastered/assets/*.gltf',route=>{if(fail){fail=false;return route.abort('failed');}return route.continue();});
 await page.getByRole('spinbutton',{name:'Go to distance'}).fill('3000');await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');await page.getByRole('button',{name:'Retry scenery',exact:true}).waitFor();
 const failed=await report();assert.equal(failed.routeScanner.playing,false);assert.equal(failed.routeScanner.renderedMeters,0);
 await page.getByRole('button',{name:'Retry scenery',exact:true}).click();await ready();const recovered=await report();assert.equal(recovered.routeScanner.renderedMeters,3000);assert.deepEqual(recovered.world.delivery.failures,{});
 await page.getByRole('button',{name:'Scan route',exact:true}).click();await page.waitForFunction(()=>window.mindthecabDebug.report().routeScanner.positionMeters>3025);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
 const hidden=await report();assert.equal(hidden.routeScanner.playing,false);const heldAt=hidden.routeScanner.positionMeters;await page.waitForTimeout(300);assert.equal((await report()).routeScanner.positionMeters,heldAt);
 await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});await ready();assert.equal((await report()).routeScanner.playing,false);
 await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered&inspect=route&at=1300&cab=1`);await ready();const original=await report();assert.equal(original.routeScanner.renderedMeters,1300);assert.ok(original.routeScanner.endMeters>3000);assert.equal(original.routeScanner.cabVisible,true);assert.equal(original.snapshot.paused,true);assert.equal(original.snapshot.timeSeconds,0);assert.deepEqual(original.errors,[]);
 await page.setViewportSize({width:800,height:1100});await ready();await page.screenshot({path:'reference-content/evidence/route-scanner/portrait.png'});
 const layout=await page.locator('.route-scanner').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight};});assert.ok(layout.left>=0&&layout.right<=layout.width&&layout.top>=0&&layout.bottom<=layout.height);
 await writeFile('reference-content/evidence/route-scanner/recovery.json',JSON.stringify({failed:failed.routeScanner,recovered:recovered.routeScanner,hidden:hidden.routeScanner,original:original.routeScanner,portrait:layout},null,2));console.log('PASS asset failure/retry, hidden-tab hold, retained full route, portrait layout');
}finally{await browser.close();}
