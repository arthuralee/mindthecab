import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:4192',out='reference-content/evidence/route-scanner';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'}),page=await browser.newPage({viewport:{width:1600,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
const ready=()=>page.waitForFunction(()=>{const s=window.mindthecabDebug?.report().routeScanner;return s?.ready&&s.renderedMeters===s.positionMeters;},null,{timeout:90000});
const go=async distance=>{await page.getByRole('spinbutton',{name:'Go to distance'}).fill(String(distance));await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');await ready();assert.equal((await report()).routeScanner.renderedMeters,distance);};
try{
 await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered&inspect=route`);await page.bringToFront();await ready();
 assert.equal(await page.locator('dialog[open]').count(),0);const initial=await report();assert.equal(initial.snapshot.paused,true);assert.equal(initial.routeScanner.endMeters,7900);assert.equal(initial.routeScanner.cabVisible,false);
 let delayed=false;
 await page.route('**/*.gltf',async route=>{if(delayed)await new Promise(resolve=>setTimeout(resolve,750));await route.continue();});
 delayed=true;
 await page.getByRole('spinbutton',{name:'Go to distance'}).fill('3000');await page.getByRole('spinbutton',{name:'Go to distance'}).press('Tab');
 await page.waitForFunction(()=>{const s=window.mindthecabDebug.report().routeScanner;return s.positionMeters===3000&&!s.ready;});
 const held=await report();assert.equal(held.routeScanner.renderedMeters,0);assert.equal(await page.getByRole('button',{name:'Save frame'}).isDisabled(),true);
 await ready();delayed=false;
 await page.getByRole('button',{name:'Inspect Causeway Bay',exact:true}).click();await ready();assert.equal((await report()).routeScanner.positionMeters,4195);
 await page.getByRole('button',{name:'Previous station'}).click();await ready();assert.equal((await report()).routeScanner.positionMeters,3045);
 await page.getByRole('combobox',{name:'Jump to station'}).selectOption('3045');await ready();
 await page.getByRole('button',{name:'Back 25 metres'}).click();await ready();assert.equal((await report()).routeScanner.positionMeters,3020);
 await page.keyboard.press('ArrowRight');await ready();assert.equal((await report()).routeScanner.positionMeters,3045);
 await go(3000);await page.getByRole('button',{name:'Cab',exact:true}).click();await page.waitForFunction(()=>window.mindthecabDebug.report().routeScanner.cabVisible);
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save frame',exact:true}).click();const download=await downloadEvent;await download.saveAs(`${out}/frame.png`);const png=await readFile(`${out}/frame.png`);assert.equal(png.readUInt32BE(16),1600);assert.equal(png.readUInt32BE(20),900);assert.ok(png.length>20000);
 await page.screenshot({path:`${out}/scanner-cab.png`});
 await page.getByRole('button',{name:'Cab',exact:true}).click();await page.screenshot({path:`${out}/scanner.png`});
 // Exercise a complete camera sweep, independent of the operational service.
 await go(0);await page.getByRole('combobox',{name:'Scan speed'}).selectOption('500');await page.getByRole('button',{name:'Scan route',exact:true}).click();
 const samples=[];let endpoint;let sweepSeconds;
 const started=Date.now();
 while(Date.now()-started<90000){await page.waitForTimeout(250);const r=await report();samples.push({scan:r.routeScanner,resident:r.world.delivery.resident.length,failures:r.world.delivery.failures,sim:r.snapshot.positionMeters,time:r.snapshot.timeSeconds});if(r.routeScanner.positionMeters===7900&&!r.routeScanner.playing&&r.routeScanner.ready){endpoint=r;sweepSeconds=(Date.now()-started)/1000;break;}}
 assert.ok(endpoint,'Scanner must reach the full source endpoint');assert.equal(endpoint.snapshot.timeSeconds,0);assert.equal(endpoint.snapshot.positionMeters,initial.snapshot.positionMeters);assert.ok(samples.every(s=>s.resident<=5));assert.ok(samples.every(s=>Object.keys(s.failures).length===0));
 await page.getByRole('button',{name:'Reverse scan direction'}).click();await page.getByRole('button',{name:'Scan route',exact:true}).click();await page.waitForFunction(()=>window.mindthecabDebug.report().routeScanner.positionMeters<7800);await page.getByRole('button',{name:'Pause scan',exact:true}).click();await ready();const reversed=await report();assert.equal(reversed.routeScanner.direction,-1);
 // A bookmark restores the view paused, including the selected train/camera visibility.
 const href=await page.evaluate(async()=>{const {routeScanUrl}=await import('/src/client/routeScan.ts');return routeScanUrl(location.href,{positionMeters:3000,metersPerSecond:250,direction:-1,cabVisible:true,hudVisible:false});});
 await page.goto(href);await ready();const restored=await report();assert.equal(restored.routeScanner.positionMeters,3000);assert.equal(restored.routeScanner.playing,false);assert.equal(restored.routeScanner.cabVisible,true);assert.equal(restored.routeScanner.metersPerSecond,250);assert.equal(restored.routeScanner.direction,-1);
 await page.getByRole('link',{name:'Play service'}).click();await page.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:90000});assert.equal(new URL(page.url()).searchParams.has('inspect'),false);assert.equal((await report()).routeScanner,null);await page.getByRole('button',{name:'Play',exact:true}).click();await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);await page.waitForTimeout(300);assert.ok((await report()).snapshot.timeSeconds>0);
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/review.json`,JSON.stringify({browser:browser.version(),initial,held,endpoint,reversed,restored,samples,fullSweepSeconds:sweepSeconds,errors},null,2));
 console.log(JSON.stringify({fullExtentMeters:endpoint.routeScanner.endMeters,samples:samples.length,peakResident:Math.max(...samples.map(s=>s.resident)),simulationTime:endpoint.snapshot.timeSeconds,captureBytes:png.length,errors}));
}catch(error){await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),report:await report().catch(()=>null),errors},null,2));throw error;}finally{await browser.close();}
