import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const base=process.env.BASE_URL??'http://127.0.0.1:4196',root=process.env.PUBLIC_ROOT??'reference-content/f-announcement-repair/publication-v1/staged-public',out='reference-content/evidence/f-announcements';
const candidate=JSON.parse(await readFile('reference-content/f-announcement-repair/saved-v1/candidate.json','utf8'));
const manifest=JSON.parse(await readFile(root+'/content/routes/nyc-f/manifest.json','utf8'));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']}),results=[];let page;
try {
 page=await browser.newPage({viewport:{width:800,height:600}});const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 const recordings=[...new Map(Object.values(candidate.resources).map(resource=>[resource.file,resource])).values()].map(resource=>({url:'/content/routes/nyc-f/assets/'+resource.file.split('/').at(-1),duration:resource.duration}));
 const decoded=await page.evaluate(async recordings=>{
  const context=new AudioContext(),results=[];
  try {for(const recording of recordings){const response=await fetch(recording.url);if(!response.ok)throw Error(recording.url+': '+response.status);const buffer=await context.decodeAudioData(await response.arrayBuffer());if(Math.abs(buffer.duration-recording.duration)>.06)throw Error('Audio duration changed: '+recording.url);let peak=0;for(let i=0;i<buffer.length;i++)peak=Math.max(peak,Math.abs(buffer.getChannelData(0)[i]));results.push({url:recording.url,duration:buffer.duration,peak});}} finally {await context.close();}return results;
 },recordings);
 assert.ok(decoded.every(recording=>recording.peak>0));console.log('PASS browser decoding of',decoded.length,'source recordings');
 for(const [routeId,kind]of [['route-74118a87e6f9db0f','departure'],['route-08e23b193acff69f','announcement']]){
  const service=JSON.parse(await readFile(root+manifest.variants[routeId].serviceUrl,'utf8'));
  const cue=kind==='departure'?{assetId:service.serviceStops[0].departureAssetId,positionMeters:service.serviceStops[0].positionMeters}:service.announcements[0];
  assert.ok(cue.assetId.startsWith('audio-f-recovered-'),'Exercise an actually restored cue');
  await page.goto(base+'/?service=bulk-'+routeId+'-train-r46-2014-8-car');
  await page.getByRole('button',{name:'Play',exact:true}).click({timeout:120000});
  await page.locator('details').evaluate(element=>{element.open=true;});await page.locator('#assist').click();await page.locator('details').evaluate(element=>{element.open=false;});
  if(kind==='announcement')await page.waitForFunction(position=>window.mindthecabDebug.snapshot().positionMeters>position-90,cue.positionMeters,{timeout:180000});
  await page.locator('details').evaluate(element=>{element.open=true;});await page.locator('#capture').click();await page.locator('details').evaluate(element=>{element.open=false;});
  await page.waitForFunction(id=>{const r=window.mindthecabDebug.report();if(r.snapshot.paused)throw Error('Unexpected pause during cue verification');return r.audio.playCounts[id]===1;},cue.assetId,{timeout:180000});
  const observed=await page.evaluate(()=>window.mindthecabDebug.report());
  assert.equal(observed.audio.playCounts[cue.assetId],1);assert.deepEqual(observed.audio.errors,[]);assert.deepEqual(observed.errors,[]);
  const seconds=candidate.resources[cue.assetId].duration;await page.waitForTimeout((seconds+.5)*1000);
  await page.locator('details').evaluate(element=>{element.open=true;});await page.locator('#capture').click();await page.waitForFunction(()=>window.mindthecabDebug.recording()!==null);
  const encoded=await page.evaluate(async()=>{const bytes=new Uint8Array(await window.mindthecabDebug.recording().arrayBuffer());let value='';for(const b of bytes)value+=String.fromCharCode(b);return btoa(value);});await writeFile(`${out}/${kind}.webm`,Buffer.from(encoded,'base64'));
  results.push({routeId,kind,cue,positionMeters:observed.snapshot.positionMeters,timeSeconds:observed.snapshot.timeSeconds,played:observed.audio.playCounts[cue.assetId],audioErrors:observed.audio.errors});
  console.log('PASS restored',kind,'cue in actual F service',routeId);
 }
 assert.deepEqual(errors,[]);await writeFile(`${out}/results.json`,JSON.stringify({browser:browser.version(),decoded,results,errors},null,2));
} catch(error){const failure=await page?.evaluate(()=>{const r=window.mindthecabDebug?.report();return r?{snapshot:r.snapshot,audio:r.audio,delivery:r.world.delivery,errors:r.errors}:null;}).catch(()=>null);await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),failure},null,2));throw error;}
finally {await browser.close();}
