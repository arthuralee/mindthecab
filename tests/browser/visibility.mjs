import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
// Isolated temporary Chrome profile; no personal browser tabs or profile access.
// Connect without Playwright's default focus override, which otherwise keeps
// inactive tabs visible for automation and prevents this lifecycle test.
const profile=await mkdtemp(join(tmpdir(),'mindthecab-visibility-'));
const child=spawn(process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
let browser;
try {
let port;
for(let i=0;i<100;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
assert.ok(port,'Chrome did not expose its private debugging endpoint');
browser=await chromium.connectOverCDP(`http://127.0.0.1:${port}`,{noDefaults:true});
const context=browser.contexts()[0];
const page=await context.newPage();
const errors=[];page.on('pageerror',error=>errors.push(error.message));
const targetUrl=new URL(process.env.BASE_URL ?? 'http://127.0.0.1:4173');
if(!targetUrl.searchParams.has('service')){
 const catalog=await (await page.request.get(new URL('/content/catalog.json',targetUrl).href)).json();
 targetUrl.searchParams.set('service',process.env.SERVICE_ID??catalog.defaultLaunchId);
}
await page.goto(targetUrl.href);
await page.waitForFunction(()=>window.mindthecabDebug);
await page.bringToFront();await page.waitForTimeout(1500);
await page.getByRole('button',{name:'Play'}).click();
if((await page.evaluate(()=>window.mindthecabDebug.snapshot())).doorsOpen)await page.keyboard.press('o');
await page.keyboard.press('c');await page.keyboard.press('d');
for(let attempt=0;attempt<10;attempt++){const state=await page.evaluate(()=>window.mindthecabDebug.snapshot());if(state.speedMps>.3)break;if(state.paused)await page.getByRole('button',{name:'Resume'}).click();await page.waitForTimeout(300);}
assert.ok((await page.evaluate(()=>window.mindthecabDebug.snapshot())).speedMps>.3,'Train should move before visibility test');
const before=await page.evaluate(()=>({visibility:document.visibilityState,state:window.mindthecabDebug.snapshot()}));
assert.equal(before.visibility,'visible');assert.equal(before.state.paused,false);
const other=await context.newPage();await other.setContent('<title>Visibility test foreground</title><h1>Simulator background visibility verification</h1>');await other.bringToFront();
await page.waitForFunction(()=>document.visibilityState==='hidden',undefined,{polling:100,timeout:5000});
const hidden=await page.evaluate(()=>({visibility:document.visibilityState,state:window.mindthecabDebug.snapshot()}));
assert.equal(hidden.visibility,'hidden');assert.equal(hidden.state.paused,true);
await new Promise(resolve=>setTimeout(resolve,1500));
const afterHidden=await page.evaluate(()=>({visibility:document.visibilityState,state:window.mindthecabDebug.snapshot()}));
assert.equal(afterHidden.state.tick,hidden.state.tick);assert.equal(afterHidden.state.positionMeters,hidden.state.positionMeters);
await page.bringToFront();await page.waitForFunction(()=>document.visibilityState==='visible',undefined,{polling:100});
await page.waitForTimeout(500);
const returned=await page.evaluate(()=>({visibility:document.visibilityState,state:window.mindthecabDebug.snapshot()}));
assert.equal(returned.state.paused,true);assert.equal(returned.state.tick,hidden.state.tick);assert.equal(returned.state.positionMeters,hidden.state.positionMeters);
await page.getByRole('button',{name:'Resume'}).click();await page.waitForTimeout(500);
const resumed=await page.evaluate(()=>({visibility:document.visibilityState,state:window.mindthecabDebug.snapshot()}));
assert.equal(resumed.state.paused,false);assert.ok(resumed.state.tick>returned.state.tick);assert.ok(resumed.state.tick-returned.state.tick<40);
await page.screenshot({path:'test-results/service-visibility-resumed.png'});
assert.deepEqual(errors,[]);
const evidence={browser:browser.version(),mode:'headed isolated temporary profile',baseUrl:process.env.BASE_URL ?? 'http://127.0.0.1:4173',before,hidden,afterHidden,returned,resumed,errors};
await writeFile('test-results/service-visibility.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
} finally { await browser?.close(); if(child.exitCode===null && child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;} await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100}); }
