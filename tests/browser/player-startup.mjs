import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage();
 const base=process.env.BASE_URL??'http://127.0.0.1:5173';
 await page.route('**/player-startup-harness',route=>route.fulfill({contentType:'text/html',body:'<main><section class="objective"></section><section class="instruments"><div class="readouts"></div></section><section class="controls"><details><summary>Developer</summary><div class="dev"></div></details></section><p id="schedule"></p><p id="signal"></p></main>'}));
 await page.goto(base+'/player-startup-harness');
 await page.evaluate(async()=>{
  const {mountPlayerExperience}=await import('/src/client/playerExperience.ts');
  window.startCalls=0;window.resumeError='Audio output permission denied';
  window.player=mountPlayerExperience({serviceName:'Source service',trainName:'Selected train',setPaused:paused=>paused?undefined:new Promise((resolve,reject)=>{window.startCalls++;window.finishStart=resolve;window.failStart=reject;}),getResumeError:()=>window.resumeError,setVolume:()=>{},setQuality:()=>{},setSignalEnforcement:()=>{},setPauseWhenUnfocused:()=>{},replay:()=>{},returnToLibrary:()=>{}});
 });
 await page.getByRole('button',{name:'Play'}).click();
 assert.equal(await page.getByRole('button',{name:'Starting…'}).isDisabled(),true);
 assert.equal(await page.locator('dialog').getAttribute('aria-busy'),'true');
 assert.match(await page.getByRole('status').textContent(),/Simulation paused/);
 await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').getAttribute('open'),'');assert.equal(await page.evaluate(()=>window.startCalls),1);
 await page.evaluate(()=>window.finishStart(false));
 await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').textContent(),/Audio output permission denied/);
 assert.equal(await page.getByRole('button',{name:'Retry'}).isEnabled(),true);
 await page.getByRole('button',{name:'Retry'}).click();await page.evaluate(()=>window.failStart(new Error('Device disconnected')));
 await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').textContent(),/Device disconnected/);
 await page.getByRole('button',{name:'Retry'}).click();await page.evaluate(()=>window.finishStart(true));
 await page.locator('dialog').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>window.startCalls),3);
 console.log('PASS player startup preparation, duplicate lock, returned-false detail, rejected output, retry');
}finally{await browser.close();}
