import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/nyc-f/stillwell-library';
await mkdir(out, {recursive:true});
const browser = await chromium.launch({headless:process.env.HEADLESS === '1',executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page = await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base);
 await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const response=await page.request.get(`${base}/content/catalog.json`);
 assert.equal(response.status(),200);
 const catalog=await response.json();
 const forward=catalog.routes.find(route=>route.id==='nyc-f-remastered');
 const original=catalog.routes.find(route=>route.id==='nyc-f');
 const launch=catalog.launches.find(launch=>launch.id==='nyc-f-remastered-r46');
 assert.ok(forward && original && launch,'Original and candidate F services are registered');
 assert.equal(forward.baseFamilyId??forward.familyId??forward.id,original.baseFamilyId??original.familyId??original.id);
 assert.match(forward.presentation.remasterNote,/West 8th/);
 assert.match(launch.notes,/1145.*1723/);
 assert.match(launch.notes,/review|candidate/i);
 assert.equal(launch.trainId,'r46');
 assert.match(launch.routeManifestUrl,/^\/content\/routes\/nyc-f-remastered\//);
 assert.match(launch.trainManifestUrl,/^\/content\/trains\/r46\//);
 const preview=await page.request.get(new URL(forward.presentation.previewImage,base).href);
 assert.equal(preview.status(),200);assert.match(preview.headers()['content-type'],/image\/png/);
 const selectedDefault=await page.locator('#library-train').inputValue();
 assert.equal(selectedDefault,catalog.defaultLaunchId);
 const layouts=[];
 let scrolled=false;
 const family=forward.baseFamilyId??forward.familyId??forward.id;
 for (const viewport of [{width:1440,height:1000},{width:1440,height:800},{width:1048,height:500},{width:390,height:844}]) {
  await page.setViewportSize(viewport);
  await page.locator(`[data-family="${family}"]`).click();
  for(const routeId of [original.id,forward.id]) {
   await page.locator('#library-variant').selectOption(routeId);
   assert.equal(await page.locator('#library-variant').inputValue(),routeId);
  }
  await page.locator('#library-train').selectOption(launch.id);
  assert.equal(await page.locator('#library-train').inputValue(),launch.id);
  assert.match(await page.locator('#library-train').innerText(),/R46/);
  assert.equal(await page.locator('#library-appearance').count(),0);
  assert.equal(await page.locator(`[data-family="${family}"]`).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.library-inventory,.library-guidance,.library-badge,.library-pending').count(),0);
  assert.doesNotMatch(await page.locator('.rail-library').innerText(),/PLAYABLE|PENDING|Compatibility notes|Remaster candidate|Train families|Experimental/);
  assert.equal(await page.getByRole('combobox',{name:'TRAIN / CONFIGURATION'}).count(),1);
  assert.match(await page.locator('.library-extent').innerText(),/KM.*MIN/);
  const backdrop=await page.evaluate(()=>{
   window.scrollTo(0,0);
   const el=document.querySelector('.library-backdrop');
   const before=el.getBoundingClientRect().toJSON();
   window.scrollTo(0,document.documentElement.scrollHeight);
   return {before,after:el.getBoundingClientRect().toJSON(),scrollY,position:getComputedStyle(el).position,height:innerHeight};
  });
  scrolled ||= backdrop.scrollY>0;
  assert.equal(backdrop.position,'fixed');
  assert.equal(backdrop.before.height,backdrop.height);
  assert.deepEqual(backdrop.before,backdrop.after,'Backdrop stays fixed at viewport size during scrolling');
  assert.ok((await page.locator('.library-backdrop').getAttribute('style')).includes(forward.presentation.previewImage));
  const layout=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,cards:[...document.querySelectorAll('[data-family]')].map(el=>({id:el.dataset.family,width:el.getBoundingClientRect().width}))}));
  assert.ok(layout.scrollWidth<=viewport.width);
  assert.ok(layout.cards.every(card=>card.width>0&&card.width<=viewport.width));
  layouts.push(layout);
  await page.screenshot({path:`${out}/selector-${viewport.width}x${viewport.height}.png`,fullPage:true});
 }
 assert.ok(scrolled,'Long route list actually scrolls in at least one viewport');
 await page.getByRole('button',{name:'Play'}).click();
 await page.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
 assert.equal(new URL(page.url()).searchParams.get('service'),launch.id);
 const report=await page.evaluate(()=>window.mindthecabDebug.report());
 assert.equal(report.trainId,'r46');assert.equal(report.cab.format,'normalized-cab');
 assert.equal(report.routeId,forward.id);assert.equal(report.launchId,launch.id);
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/results.json`,JSON.stringify({catalogUrl:'/content/catalog.json',defaultLaunchId:catalog.defaultLaunchId,launchCount:catalog.launches.length,layouts,previewImage:forward.presentation.previewImage,preparedService:launch.id,buildId:report.buildId,trainId:report.trainId,cabFormat:report.cab.format,errors},null,2));
 console.log('PASS canonical F family/variant selection, saved preview, responsive layout and source R46 preparation');
} finally {await browser.close();}
