import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';

const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
try {
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto((process.env.BASE_URL??'http://localhost:5173')+'/?service=island-line-full-remastered-a246-remastered');
 const ready=()=>page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:90000});
 const lens=name=>page.evaluate(name=>window.mindthecabDebug.report().cab.instruments.find(control=>control.node===name).value,name);
 await ready();
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
 const doors='art cab / doors proved lens',emergency='art cab / emergency lens';
 const open=await lens(doors),normal=await lens(emergency);
 // The source service keeps doors open until its initial boarding dwell is complete.
 await page.waitForFunction(()=>{const state=window.mindthecabDebug.snapshot();return state.dwellSeconds+1e-8>=state.nextStop.dwellSeconds;});
 await page.keyboard.press('o');
 await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().doorsOpen);
 await page.waitForFunction(previous=>JSON.stringify(window.mindthecabDebug.report().cab.instruments.find(control=>control.node==='art cab / doors proved lens').value)!==JSON.stringify(previous),open);
 assert.notDeepEqual(await lens(doors),open);
 await page.keyboard.press('e');
 await page.waitForFunction(()=>window.mindthecabDebug.snapshot().emergencyBrake);
 await page.waitForFunction(previous=>JSON.stringify(window.mindthecabDebug.report().cab.instruments.find(control=>control.node==='art cab / emergency lens').value)!==JSON.stringify(previous),normal);
 assert.notDeepEqual(await lens(emergency),normal);
 await page.reload();await ready();
 assert.equal(await page.evaluate(()=>window.mindthecabDebug.report().cab.controls),8);
 assert.deepEqual(errors,[]);
 console.log('PASS saved A246 cab loads, door/emergency lenses react, and page reload succeeds');
} finally {await browser.close();}
