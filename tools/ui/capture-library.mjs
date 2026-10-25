/** Capture real in-game route views. Optional UI artwork; never run by content packaging. */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
await mkdir('public/content/ui',{recursive:true});
const routes = [['island','service=island-line-remastered-a246-remastered'],['island-original','service=island-line-a246'],['tsuen','service=tsuen-wan-a246'],['nyc-f','service=nyc-f-r46'],['nyc-f-remastered','service=nyc-f-remastered-r46']];
const requestedRoutes = process.argv.slice(2);
for (const route of requestedRoutes) {
 if (!routes.some(([id]) => id === route)) throw new Error(`Unknown preview route: ${route}`);
}
for(const [route,query] of routes.filter(([id]) => !requestedRoutes.length || requestedRoutes.includes(id))) {
 const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1});
 await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:4173'}/?${query}`);
 await page.getByRole('heading',{name:'Your cab is ready'}).waitFor({timeout:120000});
 await page.evaluate(()=>document.querySelectorAll('dialog').forEach(dialog=>dialog.close()));
 if(route === 'nyc-f-remastered') {
  const developer=page.locator('details').filter({has:page.locator('#reference-view')});
  await developer.locator('summary').click();
  await page.locator('#reference-view').selectOption('1000');
  await page.waitForFunction(()=>window.mindthecabDebug.report().comparisonDistance === 1000);
  await page.locator('#cab-toggle').click();
  await page.waitForTimeout(1500);
 }
 await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(dialog=>dialog.close());document.querySelectorAll('main>*:not(.viewport)').forEach(el=>el.style.visibility='hidden');document.querySelector('#cab').style.visibility='hidden';});
 await page.waitForTimeout(500);
 await page.locator('#world').screenshot({path:`public/content/ui/library-${route}.png`});
 if(route === 'nyc-f-remastered') {
  const report=await page.evaluate(()=>window.mindthecabDebug.report());
  const evidence=process.env.EVIDENCE_DIR ?? 'reference-content/evidence/nyc-f/stillwell-library';
  await mkdir(evidence,{recursive:true});
  await writeFile(`${evidence}/preview.json`,JSON.stringify({source:'actual in-game route renderer',service:query,comparisonDistance:report.comparisonDistance,cabHidden:true,viewport:{width:1600,height:1000},caption:'Stillwell remastered scenery · paused inspection camera',buildId:report.buildId,sourceBuildId:report.sourceBuildId,routeId:report.routeId,trainId:report.trainId,world:report.world},null,2));
 }
 await page.close();
}
await browser.close();
