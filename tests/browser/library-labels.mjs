import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto(process.env.BASE_URL??'http://127.0.0.1:5173');
 await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
 const catalog=await(await page.request.get(new URL('/content/catalog.json',page.url()).href)).json();
 const routes=catalog.routes.filter(route=>route.baseFamilyId==='nyc-f');
 assert.equal(routes.length,12);assert(routes.every(route=>route.edition==='remastered'));
 await page.locator('[data-family="nyc-f"]').click();
 const labels=await page.locator('#library-variant option').allTextContents();
 assert.equal(labels.length,12);assert.equal(new Set(labels).size,12);
 assert(labels.every(label=>/ · (Local|Express) · /.test(label)));
 assert(labels.every(label=>/(Manual|Automatic) announcements/.test(label)));
 assert(labels.every(label=>!/(Culver|Queens|Hillside|Sixth Avenue|\bCI\b|\bKH\b|\bLCL\b|\bEXP\b)/.test(label)));
 for(const route of routes){
  const label=await page.locator(`#library-variant option[value="${route.id}"]`).textContent();
  assert(label.includes(route.sourcePath.includes('/NTT/')?'Automatic announcements':'Manual announcements'));
  assert(label.includes(route.sourcePath.includes('Culver LCL -')?' · Local · ':' · Express · '));
  if(route.sourcePath.includes('(1991)'))assert(label.includes('via 53rd Street')&&label.includes('1991'));
 }
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert.equal(overflow,false);
 }
 console.log(JSON.stringify({result:'PASS',variants:labels.length,examples:[labels[0],labels.find(label=>label.includes('Express')&&label.includes('via 53rd'))],mobileOverflow:false}));
}finally{await browser.close();}
