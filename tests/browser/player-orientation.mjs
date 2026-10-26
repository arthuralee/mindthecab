import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered`);
  const rotate = page.getByRole('heading',{name:'Rotate your phone',exact:true});
  await rotate.waitFor({timeout:120000});
  const bounds = await page.locator('.player-rotate').boundingBox();
  assert.deepEqual(bounds,{x:0,y:0,width:390,height:844});
  assert.equal(await page.getByRole('button',{name:'Play',exact:true}).count(),0);
  await page.keyboard.press('Escape');
  await rotate.waitFor();
  await page.screenshot({path:'/private/tmp/mtr-rotate-phone.png'});

  await page.setViewportSize({width:844,height:390});
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  await page.setViewportSize({width:390,height:844});
  await rotate.waitFor();
  await page.waitForFunction(()=>window.mindthecabDebug.snapshot().paused);
  const paused = await page.evaluate(()=>window.mindthecabDebug.snapshot());
  await page.keyboard.press('d');
  await page.keyboard.press('o');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const held = await page.evaluate(()=>window.mindthecabDebug.snapshot());
  assert.equal(held.tick,paused.tick);
  assert.equal(held.powerNotch,paused.powerNotch);
  assert.equal(held.doorsOpen,paused.doorsOpen);
  await page.setViewportSize({width:844,height:390});
  await page.getByRole('heading',{name:'Paused',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.mindthecabDebug.snapshot().paused),true);
  await page.getByRole('button',{name:'Resume',exact:true}).tap();
  await page.waitForFunction(()=>!window.mindthecabDebug.snapshot().paused);
  await page.setViewportSize({width:390,height:844});
  await rotate.waitFor();
  await page.getByRole('button',{name:'Back to main menu',exact:true}).tap();
  await page.getByRole('heading',{name:'Routes',exact:true}).waitFor();
  assert.equal(await rotate.count(),0);

  const desktop = await browser.newPage({viewport:{width:600,height:900}});
  await desktop.goto(`${base}/?service=island-line-full-remastered-a246-remastered`);
  await desktop.getByRole('button',{name:'Play',exact:true}).waitFor({timeout:120000});
  assert.equal(await desktop.locator('.player-rotate').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS viewport-sized portrait prompt, landscape start, pause and shortcut isolation on rotation, explicit resume, portrait library and narrow desktop');
} finally {
  await browser.close();
}
