/** Fast normal-player verification against any complete saved development library. */
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {launchChromium} from './chromium.mjs';
import {startContentPreview} from '../../tools/content/preview.ts';
import {verifyCanonicalContent} from '../../tools/content/verify.ts';
const [directory,evidence]=process.argv.slice(2);
if(!directory)throw Error('Usage: node --import tsx tests/browser/content-service.mjs <saved-public-root> [new-evidence-directory]');
const started=performance.now(),integrity=verifyCanonicalContent(directory);
const evidenceRoot=path.resolve(evidence??'test-results/content-service');
await mkdir(path.dirname(evidenceRoot),{recursive:true});
const out=evidence?(await mkdir(evidenceRoot),evidenceRoot):await mkdtemp(evidenceRoot+'-');
const read=async url=>JSON.parse(await readFile(path.join(directory,url),'utf8'));
const catalog=await read('/content/catalog.json'),launch=catalog.launches.find(l=>l.id===catalog.defaultLaunchId);
const owner=await read(launch.routeManifestUrl),variant=owner.schemaVersion===2?owner.variants[launch.routeId]:owner;
const service=await read(variant.serviceUrl),stops=service.serviceStops;
const trainOwner=await read(launch.trainManifestUrl),trainVariant=trainOwner.schemaVersion===2?trainOwner.variants[launch.trainId]:trainOwner;
const train=await read(trainVariant.trainUrl),cab=await read(trainVariant.cabDeliveryManifestUrl);
const audioAssets=Object.values({...service.assets,...trainVariant.assets}).filter(asset=>asset.kind==='audio');
const audioUrls=new Set(audioAssets.map(asset=>asset.url));
const audioRequests=[];
let releaseAudio;
const audioReady=new Promise(resolve=>{releaseAudio=resolve;});
let releaseMetadata;
const metadataReady=new Promise(resolve=>{releaseMetadata=resolve;});
let releaseCab;
const cabReady=new Promise(resolve=>{releaseCab=resolve;});
const cabResourceUrl=cab.resources[cab.cab.resourceId].url;
assert.ok(stops.length>=3,'Use a multi-stop fixture');
let server,browser;
const errors=[],failedRequests=[],httpErrors=[],externalRequests=[],screenshots=[];
try{
 server=await startContentPreview(directory,0,{isolated:true});
 const base=server.resolvedUrls.local[0];
 browser=await launchChromium();
 const context=await browser.newContext({viewport:{width:1280,height:800}});
 // Reject network dependencies: this library must run entirely from the checkout.
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==new URL(base).origin){externalRequests.push(url.href);return route.abort();}
  if(url.pathname===variant.serviceUrl)await metadataReady;
  if(url.pathname===cabResourceUrl)await cabReady;
  if(audioUrls.has(url.pathname)){audioRequests.push(url.pathname);await audioReady;}
  return route.continue();
 });
 const page=await context.newPage();page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('requestfailed',r=>failedRequests.push({url:r.url(),error:r.failure()}));
 page.on('response',r=>{if(r.status()>=400)httpErrors.push({url:r.url(),status:r.status()});});
 const snapshot=()=>page.evaluate(()=>window.mindthecabDebug.snapshot());
 const report=()=>page.evaluate(()=>window.mindthecabDebug.report());
 const ready=()=>page.waitForFunction(()=>{const r=window.mindthecabDebug?.report();return r?.firstFrameSinceNavigationMs!==null&&r?.world.delivery.ready&&r.world.delivery.pending.length===0;});
 const capture=async name=>{await page.screenshot({path:path.join(out,name+'.png')});screenshots.push(name+'.png');};
 // A missing resource must be an actual 404, never the live library or Vite's HTML fallback.
 const missing=await context.request.get(base+'content/not-in-this-library.json');assert.equal(missing.status(),404);
 await page.goto(base);await page.locator('#library-train').waitFor();
 assert.equal(await page.locator('#library-train').inputValue(),launch.id);
 await capture('library');
 const firstMetadata=page.waitForRequest(request=>new URL(request.url()).pathname===variant.serviceUrl);
 await page.locator('#library-start').click();await firstMetadata;
 await page.locator('#session-loading').waitFor();
 const loadingScreen=await page.locator('#session-loading').elementHandle();
 const sessionRoot=await page.locator('main').elementHandle();
 const loadingBar=await page.getByRole('progressbar',{name:'Approximate loading progress'}).elementHandle();
 assert.equal(await loadingBar.evaluate(node=>node.value),0,'Progress waits for completed work');
 assert.equal(await loadingBar.evaluate(node=>node.closest('[aria-busy="true"]')),null,'Loading progress is outside the busy scene subtree');
 await capture('loading-metadata');
 const firstAudio=page.waitForRequest(request=>audioUrls.has(new URL(request.url()).pathname));
 releaseMetadata();await firstAudio;
 await page.locator('#session-loading').waitFor();
 assert.equal(await loadingScreen.evaluate(node=>node===document.querySelector('#session-loading')),true,'One loading screen survives metadata and asset preparation');
 assert.equal(await sessionRoot.evaluate(node=>node===document.querySelector('main')),true,'Session mounts into the existing loading host');
 const loadingPresentation=await loadingScreen.evaluate(node=>{
  const rect=node.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  return {onTop:node.contains(document.elementFromPoint(x,y)),stack:document.elementsFromPoint(x,y).map(element=>({tag:element.tagName,id:element.id,className:element.className}))};
 });
 assert.equal(loadingPresentation.onTop,true,`Loading message stays above resource initialization: ${JSON.stringify(loadingPresentation.stack)}`);
 assert.equal(await page.locator('main').getAttribute('data-loading'),'true');
 assert.equal(await page.locator('.viewport').getAttribute('aria-busy'),'true');
 assert.equal(await page.locator('dialog[open]').count(),0,'Start stays hidden until audio is prepared');
 const assetProgress=await loadingBar.evaluate(node=>node.value);
 assert.ok(assetProgress>=15&&assetProgress<=55,'Progress stays incomplete while sound is held');
 await capture('loading');
 const firstCab=page.waitForRequest(request=>new URL(request.url()).pathname===cabResourceUrl);
 releaseAudio();await firstCab;
 assert.equal(await loadingBar.evaluate(node=>node.value),80,'Both parallel tasks contribute before cab preparation');
 assert.equal(await loadingScreen.evaluate(node=>node===document.querySelector('#session-loading')),true);
 await capture('loading-cab');releaseCab();
 const dialog=page.locator('dialog');await dialog.getByRole('heading',{name:'Start',exact:true}).waitFor();await ready();
 assert.equal(await loadingScreen.evaluate(node=>node.isConnected),false,'Loading screen is removed only when the session is ready');
 assert.equal(await loadingBar.evaluate(node=>node.value),100,'Only full readiness completes the bar');
 assert.equal(await sessionRoot.evaluate(node=>node===document.querySelector('main')&&!node.hasAttribute('data-loading')),true);
 assert.equal(await page.locator('.viewport').getAttribute('aria-busy'),null);
 const initial=await report();assert.equal(initial.cabKind,'saved-dimensional');assert.equal(initial.snapshot.paused,true);
 assert.equal(initial.audio.buffers,audioAssets.length,'All sound is decoded during black-screen loading');
 assert.equal(initial.audio.enabled,false);assert.deepEqual(initial.audio.playCounts,{});
 const preparedRequests=audioRequests.length;
 await dialog.getByRole('button',{name:'Play',exact:true}).click();await dialog.waitFor({state:'hidden'});
 assert.equal(audioRequests.length,preparedRequests,'Play reuses the prepared sound without downloading again');
 await page.keyboard.press('d');assert.equal((await snapshot()).powerNotch,0,'Open doors interlock traction');
 await page.waitForFunction(()=>{const s=window.mindthecabDebug.snapshot();return s.dwellSeconds>=s.nextStop.dwellSeconds;});
 await page.keyboard.press('o');await page.keyboard.press('c');await page.keyboard.press('d');
 await page.waitForFunction(()=>window.mindthecabDebug.snapshot().speedMps>.3);
 await page.keyboard.press('h');
 await page.waitForFunction(horn=>window.mindthecabDebug.report().audio.playCounts[horn]>0,train.sounds.horn0);
 const moving=await report();assert.ok(moving.snapshot.positionMeters>initial.snapshot.positionMeters);
 assert.ok(moving.audio.buffers>0);assert.equal(moving.audio.context,'running');
 for(const control of cab.cab.controls.filter(c=>c.kind==='rotation')){
  const value=r=>r.cab.instruments.find(i=>i.node===control.node).value;
  assert.notEqual(value(moving),value(initial),`Saved instrument responds: ${control.node}`);
 }
 await capture('driving');
 // Pause an actual one-shot through the ordinary controls and outwait the clip.
 await page.keyboard.press('h');
 await page.waitForFunction(({horn,count})=>window.mindthecabDebug.report().audio.playCounts[horn]>count,{horn:train.sounds.horn0,count:moving.audio.playCounts[train.sounds.horn0]});
 const beforePause=(await report()).audio;
 await page.keyboard.press('Space');
 await page.waitForFunction(()=>window.mindthecabDebug.report().audio.context==='suspended');
 const paused=await report();assert.ok(paused.audio.oneShots>0,'Pause retains the playing horn');
 assert.equal(paused.audio.oneShots,beforePause.oneShots);
 await page.waitForTimeout(600);
 const afterPauseWait=await report();
 assert.equal(afterPauseWait.snapshot.tick,paused.snapshot.tick);
 assert.equal(afterPauseWait.audio.contextTimeSeconds,paused.audio.contextTimeSeconds,'Paused audio cannot advance inaudibly');
 assert.equal(afterPauseWait.audio.oneShots,paused.audio.oneShots);
 assert.deepEqual(afterPauseWait.audio.playCounts,paused.audio.playCounts);
 await dialog.getByRole('button',{name:'Resume',exact:true}).click();await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(time=>window.mindthecabDebug.report().audio.contextTimeSeconds>time+.4,paused.audio.contextTimeSeconds);
 const resumed=await report();
 assert.equal(resumed.audio.context,'running');assert.equal(resumed.audio.oneShots,0,'Resumed one-shots reach their natural end');
 assert.equal(resumed.audio.playCounts[train.sounds.horn0],beforePause.playCounts[train.sounds.horn0],'Resume continues the horn without replaying it');
 assert.equal(audioRequests.length,preparedRequests,'Resume reuses decoded sound');
 await page.keyboard.press('Space');
 // Station navigation exercises far-window loading and terminal dwell through ordinary UI.
 await dialog.getByRole('button',{name:'Stations',exact:true}).click();
 await dialog.getByRole('button',{name:`Jump to ${stops.at(-1).name}`,exact:true}).click();await dialog.waitFor({state:'hidden'});
 await ready();assert.equal((await snapshot()).positionMeters,stops.at(-1).positionMeters);
 await page.waitForFunction(()=>window.mindthecabDebug.snapshot().phase==='completed');
 const terminal=await report();await capture('terminal');
 // Ordinary inspector renders the tunnel and reloads the starting scenery window.
 const zone=service.scenery.lighting.zones[0],at=(zone.startMeters+zone.endMeters)/2;
 const inspect=new URL(base);inspect.search=new URLSearchParams({service:launch.id,inspect:'route',at:String(at),cab:'1',hud:'1'}).toString();
 await page.goto(inspect.href);
 await page.waitForFunction(distance=>{const r=window.mindthecabDebug?.report();return r?.routeScanner?.renderedMeters===distance&&r.routeScanner.ready&&r.world.delivery.pending.length===0;},at);
 await page.waitForFunction(()=>window.mindthecabDebug.report().allFrameCount>3);
 const tunnel=await report();assert.equal(tunnel.world.lighting.zone,zone.name);assert.deepEqual(tunnel.world.delivery.failures,{});
 assert.equal(tunnel.audio.buffers,0,'Scenery inspection does not prepare unused audio');
 assert.ok(!tunnel.world.delivery.resident.some(id=>initial.world.delivery.resident.includes(id)),'Old placement window unloaded');
 await capture('tunnel');
 for(const r of [initial,moving,paused,afterPauseWait,resumed,terminal,tunnel]){assert.deepEqual(r.errors,[]);assert.deepEqual(r.audio.errors,[]);assert.deepEqual(r.world.delivery.failures,{});}
 assert.deepEqual(errors,[]);assert.deepEqual(failedRequests,[]);assert.deepEqual(httpErrors,[]);assert.deepEqual(externalRequests,[]);
 const result={seconds:(performance.now()-started)/1000,integrity,browser:browser.version(),initial,moving,paused,afterPauseWait,resumed,terminal,tunnel,screenshots,errors,failedRequests,httpErrors,externalRequests,method:'Normal catalog/player: loading, doors, traction, horn, responsive saved cab, pause/resume preserving an in-flight sound and frozen audio clock, terminal station jump and dwell, tunnel inspector and scenery eviction. Full driving is verified separately by the fixed-step unit test; screenshots and audio decoding are not visual/listening acceptance.'};
 await writeFile(path.join(out,'report.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({result:'PASS',seconds:result.seconds,contentBytes:integrity.bytes,evidence:out}));
}finally{releaseMetadata();releaseAudio();releaseCab();try{await browser?.close();}finally{await server?.close();}}
