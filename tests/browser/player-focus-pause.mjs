import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const catalog = await (await page.request.get(base + '/content/catalog.json')).json();
  const service = process.env.SERVICE_ID ?? catalog.defaultLaunchId;
  assert.ok(service, 'Choose a playable service');
  await page.goto(`${base}/?service=${encodeURIComponent(service)}`);
  const dialog = page.locator('dialog');
  const setting = dialog.getByLabel('Pause when unfocused');
  const openSettings = async () => {
    await dialog.getByRole('button',{name:'Settings',exact:true}).waitFor({timeout:120000});
    await dialog.getByRole('button',{name:'Settings',exact:true}).click();
  };
  const play = async () => {
    await dialog.getByRole('button',{name:'Back',exact:true}).click();
    await dialog.locator('.player-primary').click();
    await dialog.waitFor({state:'hidden',timeout:60000});
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused);
  };
  const loseFocus = async type => page.evaluate(type => {
    if (type === 'blur') window.dispatchEvent(new Event('blur'));
    else {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      try { document.dispatchEvent(new Event('visibilitychange')); }
      finally { delete document.hidden; }
      document.dispatchEvent(new Event('visibilitychange'));
    }
    return window.mindthecabDebug.snapshot().paused;
  }, type);
  await openSettings();
  assert.equal(await setting.inputValue(), 'on');
  await play();
  assert.equal(await loseFocus('blur'), true, 'Default focus loss pauses');
  await openSettings();
  await setting.selectOption('off');
  await play();
  for (const type of ['blur', 'visibilitychange']) {
    assert.equal(await loseFocus(type), false, `${type} respects the disabled setting`);
    const tick = await page.evaluate(() => window.mindthecabDebug.snapshot().tick);
    await page.waitForFunction(tick => window.mindthecabDebug.snapshot().tick > tick, tick);
    assert.equal(await dialog.isVisible(), false);
  }
  await page.keyboard.press('Space');
  assert.equal(await loseFocus('blur'), true, 'Manual pause stays paused when disabled');
  await page.reload();
  await openSettings();
  assert.equal(await setting.inputValue(), 'off', 'Choice persists after reload');
  await dialog.getByRole('button',{name:'Reset',exact:true}).click();
  assert.equal(await setting.inputValue(), 'on', 'Reset restores focus pausing');
  await play();
  assert.equal(await loseFocus('visibilitychange'), true, 'Hidden tab pauses after re-enabling');
  assert.deepEqual(errors, []);
  console.log('PASS focus pause defaults on; off applies immediately, persists, preserves manual pause; reset restores visibility pausing');
} finally {
  await browser.close();
}
