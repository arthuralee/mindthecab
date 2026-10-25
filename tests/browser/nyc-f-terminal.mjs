import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const out='reference-content/evidence/nyc-f/runtime';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4173'}/?service=nyc-f-r46`);
 await page.getByRole('button',{name:'Begin service',exact:true}).waitFor({timeout:120000});
 await page.getByRole('button',{name:'Begin service',exact:true}).click();
 await page.locator('details').evaluate(e=>e.open=true);
 await page.locator('#reference-view').evaluate(select=>select.add(new Option('Neptune terminal review','2347.4044512045994')));
 await page.locator('#reference-view').selectOption('2347.4044512045994');
 await page.locator('details').evaluate(e=>e.open=false);
 await page.waitForTimeout(1000);
 const report=await page.evaluate(()=>window.mindthecabDebug.report());
 assert.equal(report.buildId,'84f392af6282b3013177');assert.equal(report.comparisonDistance,2347.4044512045994);
 assert.ok(report.snapshot.paused);assert.ok(report.world.activeMeshes>100);assert.ok(report.world.sourceBackground);
 assert.deepEqual(report.errors,[]);assert.deepEqual(errors,[]);
 await page.screenshot({path:`${out}/terminal-runout.png`});
 await writeFile(`${out}/terminal-runout.json`,JSON.stringify({method:'Paused reference camera at the prior full journey final position; simulation was not advanced or mutated.',report,errors},null,2));
 console.log('PASS final package terminal camera, visible scenery and error checks');
} finally {await browser.close();}
