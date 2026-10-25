import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/island-complete/performance';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),cdp=await page.context().newCDPSession(page);
await cdp.send('Network.enable');await cdp.send('Network.clearBrowserCache');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:50,downloadThroughput:25e6/8,uploadThroughput:25e6/8});
let transferred=0;const trace=[];cdp.on('Network.loadingFinished',e=>{transferred+=e.encodedDataLength;trace.push({type:'finished',time:e.timestamp,bytes:e.encodedDataLength,id:e.requestId});});cdp.on('Network.requestWillBeSent',e=>trace.push({type:'request',time:e.timestamp,url:e.request.url,id:e.requestId}));
cdp.on('Network.responseReceived',e=>trace.push({type:'response',time:e.timestamp,url:e.response.url,status:e.response.status,fromDiskCache:e.response.fromDiskCache??false,headers:Object.fromEntries(Object.entries(e.response.headers).filter(([key])=>['content-encoding','content-type','content-length','vary','cache-control'].includes(key.toLowerCase())))}));
const errors=[];page.on('pageerror',e=>errors.push(e.message));const report=()=>page.evaluate(()=>window.mtrDebug.report());
const ready=()=>page.waitForFunction(()=>window.mtrDebug?.report().startupReadyMs!==null&&window.mtrDebug?.report().world.delivery.pending.length===0,null,{timeout:90000});
try{
 await page.goto(`${process.env.BASE_URL??'http://127.0.0.1:4173'}/?service=island-line-remastered-a246-remastered`);await ready();await page.getByRole('button',{name:'Begin service',exact:true}).click();await page.waitForFunction(()=>!window.mtrDebug.snapshot().paused,null,{timeout:90000});const cold=await report(),initialBytes=transferred;cold.readyToDriveMs=await page.evaluate(()=>performance.now());
 await page.locator('details').evaluate(e=>e.open=true);await page.locator('#assist').click();await page.locator('details').evaluate(e=>e.open=false);
 await page.waitForFunction(()=>!window.mtrDebug.snapshot().paused,null,{timeout:90000});
 const samples=[];const sampler=setInterval(()=>{void report().then(r=>{void writeFile(`${out}/checkpoint.json`,JSON.stringify(r));samples.push({time:r.snapshot.timeSeconds,position:r.snapshot.positionMeters,heapBytes:r.heapBytes,textures:r.world.estimatedTextureDecodedBytes+r.cab.estimatedDecodedBytes,audio:r.audio.decodedBytes,meshes:r.world.sceneMeshes,materials:r.world.materials,delivery:r.world.delivery});});},1000);
 await page.waitForFunction(()=>window.mtrDebug.snapshot().phase==='completed'||window.mtrDebug.snapshot().paused,null,{timeout:450000});
 clearInterval(sampler);const completed=await report();const peakHeapBytes=Math.max(0,...samples.map(s=>s.heapBytes??0)),peakTextureBytes=Math.max(0,...samples.map(s=>s.textures)),peakAudioBytes=Math.max(0,...samples.map(s=>s.audio));await page.screenshot({path:`${out}/completed.png`});
 await page.reload();await ready();const warm=await report();
 const checks={completed:completed.snapshot.phase==='completed',startup:cold.readyToDriveMs<=10000,initialBytes:initialBytes<=20*1024**2,p95:completed.traversalP95Ms<=20,streaming:completed.traversalStreamingFramesOver100Ms===0,heap:completed.heapBytes===null?null:peakHeapBytes<=192*1024**2,textures:peakTextureBytes<=128*1024**2,audio:peakAudioBytes<=64*1024**2,errors:errors.length===0};
 await writeFile(`${out}/results.json`,JSON.stringify({browser:browser.version(),userAgent:await page.evaluate(()=>navigator.userAgent),viewport:{width:1920,height:1080},network:{downloadMbps:25,latencyMs:50},cold,warm,completed,initialBytes,transferred,checks,peakHeapBytes,peakTextureBytes,peakAudioBytes,samples,errors,trace},null,2));console.log(JSON.stringify({checks,initialBytes,startupMs:cold.readyToDriveMs,p95:completed.traversalP95Ms,streamingMaxMs:completed.traversalStreamingMaxFrameMs,heapBytes:completed.heapBytes},null,2));
 if(Object.values(checks).some(v=>v===false))process.exitCode=1;
}finally{await browser.close();}
