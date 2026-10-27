import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto(process.env.BASE_URL??'http://127.0.0.1:5173');await page.getByRole('heading',{name:'Routes'}).waitFor();
 const catalog=await(await page.request.get(new URL('/content/catalog.json',page.url()).href)).json();
 const routes=catalog.routes.filter(route=>route.id.startsWith('route-')&&route.sourcePath.includes('/Route/NYCT-F'));
 assert.equal(routes.length,36);const labels=[];
 for(const route of routes){const launch=catalog.launches.find(item=>item.routeId===route.id);labels.push(await page.locator(`[data-launch="${launch.id}"] .library-card-label strong`).textContent());}
 assert.equal(new Set(labels).size,36);assert.ok(labels.every(label=>/(?:Manual|Automatic) announcements/.test(label)));
 const full=catalog.launches.find(launch=>routes.some(route=>route.id===launch.routeId)&&launch.stops.length>30);
 await page.locator(`[data-launch="${full.id}"]`).click();
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  const layout=await page.locator('.library-stops').evaluate(element=>({count:element.children.length,width:element.clientWidth,scroll:element.scrollWidth,minStop:Math.min(...[...element.children].map(item=>item.getBoundingClientRect().width)),pageOverflow:document.documentElement.scrollWidth>innerWidth}));
  assert.equal(layout.count,full.stops.length);assert.ok(layout.scroll>layout.width);assert.ok(layout.minStop>=100);assert.equal(layout.pageOverflow,false);
 }
 for(const launch of catalog.launches.filter(launch=>launch.routeId===full.routeId)){const title=catalog.trains.find(train=>train.id===launch.trainId).title;assert.ok((await page.locator(`#library-train option[value="${launch.id}"]`).textContent()).startsWith(title));}
 const curated=catalog.launches.find(launch=>launch.routeId==='island-line');await page.locator(`[data-launch="${curated.id}"]`).click();assert.equal(await page.locator('.library-stops-many').count(),0);assert.equal(await page.locator('.library-stops li').count(),3);
 console.log('PASS 36 distinct source F labels and bounded readable full-route stop diagram on desktop/mobile');
}finally{await browser.close();}
