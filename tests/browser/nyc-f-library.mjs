import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/nyc-f/stillwell-library';
await mkdir(out, {recursive:true});
const browser = await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page = await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByRole('heading',{name:'Take the driving seat.'}).waitFor();
 const catalog=await(await page.request.get(`${base}/content/library/catalog.json`)).json();
 assert.equal(catalog.defaultLaunchId,'island-line-remastered-a246-remastered');
 assert.equal(catalog.launches.length,7);
 assert.deepEqual(new Set(catalog.launches.map(launch=>launch.routeId)),new Set(['island-line','island-line-remastered','tsuen-wan','nyc-f','nyc-f-remastered']));
 assert.equal(await page.locator('[data-launch]').count(),5);
 assert.equal(await page.locator('[data-launch="island-line-remastered-a246-remastered"]').getAttribute('aria-pressed'),'true');
 const preview=await page.request.get(`${base}/content/ui/library-nyc-f-remastered.png`);
 assert.equal(preview.status(),200);assert.match(preview.headers()['content-type'],/image\/png/);
 for (const [launchId,trainId,image] of [['island-line-a246','a246','library-island-original.png'],['island-line-remastered-a246-remastered','a246-remastered','library-island.png'],['tsuen-wan-a246','a246','library-tsuen.png'],['nyc-f-r46','r46','library-nyc-f.png']]) {
  await page.locator(`[data-launch="${launchId}"]`).click();
  assert.equal(await page.locator('#library-train').inputValue(),launchId);
  assert.equal(catalog.launches.find(launch=>launch.id===launchId).trainId,trainId);
  assert.ok((await page.locator('.library-backdrop').getAttribute('style')).includes(image));
 }
 const layouts=[];
 for (const viewport of [{width:1440,height:1000},{width:1440,height:800},{width:390,height:844}]) {
  await page.setViewportSize(viewport);
  await page.locator('[data-launch="nyc-f-remastered-r46"]').click();
  assert.equal(await page.locator('#library-train').inputValue(),'nyc-f-remastered-r46');
  assert.match(await page.locator('#library-train').innerText(),/R46/);
  assert.equal(await page.locator('#library-appearance').count(),0);
  assert.match(await page.locator('.library-briefing').innerText(),/Stillwell/);
  assert.match(await page.locator('.library-briefing').innerText(),/original|source/i);
  assert.match(await page.locator('.library-briefing').innerText(),/review|candidate/i);
  assert.match(await page.locator('.library-backdrop').getAttribute('style'),/library-nyc-f-remastered\.png/);
  const layout=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,cards:[...document.querySelectorAll('[data-launch]')].map(el=>({id:el.dataset.launch,width:el.getBoundingClientRect().width,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom}))}));
  assert.ok(layout.scrollWidth<=viewport.width);
  assert.ok(layout.cards.every(card=>card.width>0&&card.width<=viewport.width));
  if(viewport.width>900) assert.ok(layout.cards.every(card=>card.top>=0&&card.bottom<=viewport.height),"All five desktop cards fit in the viewport");
  layouts.push(layout);
  await page.screenshot({path:`${out}/selector-${viewport.width}x${viewport.height}.png`,fullPage:true});
 }
 await page.getByRole('button',{name:'Prepare this service'}).click();
 await page.getByRole('heading',{name:'Your cab is ready',exact:true}).waitFor({timeout:120000});
 assert.equal(new URL(page.url()).searchParams.get('service'),'nyc-f-remastered-r46');
 const report=await page.evaluate(()=>window.mindthecabDebug.report());
 assert.equal(report.trainId,'r46');assert.equal(report.cab.format,'normalized-cab');
 assert.equal(report.routeId,'nyc-f-remastered');
 assert.equal(report.launchId,'nyc-f-remastered-r46');
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/results.json`,JSON.stringify({defaultLaunchId:catalog.defaultLaunchId,launchCount:catalog.launches.length,layouts,preparedService:new URL(page.url()).searchParams.get('service'),trainId:report.trainId,cabFormat:report.cab.format,errors},null,2));
 console.log('PASS five route cards, seven launches, unchanged default, F preview, desktop/mobile layout and F/R46 preparation');
} finally {await browser.close();}
