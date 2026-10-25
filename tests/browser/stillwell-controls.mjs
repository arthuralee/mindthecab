import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4173'}/?service=nyc-f-remastered-r46`);
 await page.getByRole('button',{name:'Begin service',exact:true}).click({timeout:120000});
 await page.locator('summary').click();
 await page.locator('#reference-view').selectOption('1000');
 await page.locator('#cab-toggle').click();
 await page.waitForTimeout(250);
 const before=await page.evaluate(()=>window.mindthecabDebug.report());
 assert.equal(before.comparisonDistance,1000);assert.equal(before.snapshot.paused,true);
 assert.equal(await page.locator('.player-dialog').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#cab').evaluate(e=>e.classList.contains('hidden')),true);
 await page.waitForTimeout(2000);
 assert.deepEqual(await page.evaluate(()=>window.mindthecabDebug.snapshot()),before.snapshot);
 await page.locator('summary').click();
 await page.screenshot({path:'reference-content/evidence/stillwell/runtime/visible-inspection.png'});
 await page.locator('summary').click();
 await page.locator('#cab-toggle').click();
 await page.locator('#reference-view').selectOption('live');
 await page.locator('summary').click();
 await page.getByRole('button',{name:'Open paused service menu',exact:true}).click();
 await page.getByRole('button',{name:'Resume service',exact:true}).click();
 await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
 const resumed=await page.evaluate(()=>window.mindthecabDebug.report());
 assert.equal(resumed.comparisonDistance,null);assert.equal(await page.locator('#cab').evaluate(e=>e.classList.contains('hidden')),false);
 // Ordinary pause still opens the player menu after leaving inspection.
 await page.keyboard.press('Space');
 await page.waitForFunction(()=>document.querySelector('.player-dialog').open);
 assert.equal(await page.evaluate(()=>window.mindthecabDebug.snapshot().paused),true);
 assert.deepEqual(errors,[]);
 await writeFile('reference-content/evidence/stillwell/runtime/visible-controls.json',JSON.stringify({before,resumed,errors},null,2));
 console.log('PASS visible Begin → Developer → reference camera → Cab off, held state, Live → Resume and ordinary pause');
} finally {await browser.close();}
