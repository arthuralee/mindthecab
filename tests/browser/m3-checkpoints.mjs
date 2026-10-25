import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/m3/checkpoints';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4184'}/?look=study`);await page.waitForFunction(()=>window.mindthecabDebug&&window.mindthecabDebug.report().firstFrameSinceNavigationMs!==null);
 const report=()=>page.evaluate(()=>window.mindthecabDebug.report());const study=await report();assert.equal(study.appearance,'study');assert.equal(study.artStudy.world.meshes,224);assert.equal(study.artStudy.cab.meshes,135);assert.equal(study.artStudy.world.decodedTextureBytes,7076496);
 await page.locator('#start').click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);await page.locator('details').evaluate(e=>e.open=true);await page.locator('#reference-view').selectOption('445');await page.locator('details').evaluate(e=>e.open=false);const held=(await report()).snapshot;
 await page.locator('#look-original').click();assert.deepEqual((await report()).snapshot,held);await page.locator('#look-study').click();assert.deepEqual((await report()).snapshot,held);await page.screenshot({path:`${out}/study-1080.png`});
 const count=()=>page.evaluate(()=>{const r=window.mindthecabDebug.report();return[r.world.sceneMeshes,r.artStudy.world.meshes,r.artStudy.cab.meshes];});const before=await count();for(let i=0;i<3;i++){await page.locator('#reset').click();await page.locator('#look-original').click();await page.locator('#look-study').click();}assert.deepEqual(await count(),before);
 await page.setViewportSize({width:700,height:700});await page.waitForTimeout(300);await page.screenshot({path:`${out}/study-compact.png`});assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.study-strip,.utility,.objective,.controls')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight;}).map(e=>e.className)),[]);
 assert.deepEqual(errors,[]);await writeFile(`${out}/study.json`,JSON.stringify({study,final:await report(),errors},null,2));console.log('PASS original study geometry, live entry, same-state comparison, reset plateau, compact layout');
}finally{await browser.close();}
