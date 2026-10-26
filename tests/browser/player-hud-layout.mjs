import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  for (const touch of [false,true]) {
    const page = await browser.newPage({viewport:{width:1280,height:720},isMobile:touch,hasTouch:touch});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered`);
    await page.getByRole('button',{name:'Play',exact:true}).click({timeout:120000});
    await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
    for (const viewport of [{width:1440,height:900},{width:1184,height:666},{width:1048,height:500},{width:1000,height:500},{width:844,height:390},{width:667,height:375},{width:568,height:320}]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(100);
      const layout = await page.evaluate(()=>{
        const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
        return {frame:rect('main'),hud:rect('.player-hud'),objective:rect('.objective'),toolbar:rect('.player-toolbar'),station:rect('.stopping-hud'),speed:rect('.player-instrument-rail'),buttons:[...document.querySelectorAll('.player-toolbar button')].map(button=>button.getBoundingClientRect().toJSON())};
      });
      const context = `${touch?'touch':'mouse'} ${viewport.width}x${viewport.height}`;
      assert.ok(layout.objective.right<=layout.toolbar.left,`${context}: route status and buttons do not overlap`);
      assert.ok(layout.toolbar.top>=layout.hud.top&&layout.toolbar.bottom<=layout.hud.bottom+.1,`${context}: buttons stay inside top bar`);
      assert.ok(layout.station.top>=layout.hud.bottom,`${context}: station panel clears the status bar`);
      assert.ok(layout.speed.top>=layout.hud.bottom,`${context}: speed panel clears the menu buttons`);
      assert.ok(layout.hud.left>=layout.frame.left&&layout.hud.right<=layout.frame.right+.1,`${context}: header fits the game frame`);
      assert.ok(layout.hud.height<=75,`${context}: status bar remains shallow`);
      if(touch&&viewport.width<=1000)assert.ok(layout.buttons.every(button=>button.width>=43.9&&button.height>=43.9),`${context}: phone buttons retain 44px touch targets`);
      if(viewport.width===844)await page.screenshot({path:`/private/tmp/mtr-hud-${touch?'touch':'mouse'}.png`});
    }
    const originalHeight = await page.locator('.player-hud').evaluate(header=>header.getBoundingClientRect().height);
    // A wrapped departure/loading message must push the lower panels down too.
    await page.locator('#status').evaluate(status=>status.style.maxWidth='40px');
    await page.waitForFunction(height=>{
      const header = document.querySelector('.player-hud').getBoundingClientRect();
      const station = document.querySelector('.stopping-hud').getBoundingClientRect();
      const speed = document.querySelector('.player-instrument-rail').getBoundingClientRect();
      return header.height>height+.5&&station.top>=header.bottom&&speed.top>=header.bottom;
    },originalHeight);
    await page.locator('#status').evaluate(status=>status.style.removeProperty('max-width'));
    await page.waitForFunction(height=>Math.abs(document.querySelector('.player-hud').getBoundingClientRect().height-height)<.5,originalHeight);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS status/menu separation, station and speed clearance including wrapped messages, compact bar and phone touch targets across seven scaled mouse/touch sizes');
} finally {
  await browser.close();
}
