import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser = await chromium.launch({headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
  await page.route('**/player-keyboard-harness', route => route.fulfill({contentType: 'text/html', body: '<main><section class="objective"></section><section class="instruments"><div class="readouts"></div></section><section class="controls"><details><summary>Developer</summary><div class="dev"></div></details></section></main>'}));
  await page.goto(base + '/player-keyboard-harness');
  await page.evaluate(async () => {
    const {mountPlayerExperience} = await import('/src/client/playerExperience.ts');
    window.starts = 0; window.replays = 0; window.routes = 0; window.leakedKeys = [];
    window.resumeMode = 'success';
    window.addEventListener('keydown', event => window.leakedKeys.push(event.key));
    window.player = mountPlayerExperience({serviceName: 'Island Line', trainName: 'A246',
      setPaused: paused => {
        if (paused) return;
        window.starts++;
        return window.resumeMode === 'pending' ? new Promise(resolve => { window.finishStart = resolve; }) : true;
      },
      setVolume: volume => { window.volume = volume; }, setQuality: quality => { window.quality = quality; },
      setSignalEnforcement: enabled => { window.signalEnforcement = enabled; },
      replay: () => { window.replays++; }, returnToLibrary: () => { window.routes++; },
    });
  });
  const dialog = page.locator('dialog');
  const focused = () => page.evaluate(() => document.activeElement?.dataset.menuItem);
  const press = key => page.keyboard.press(key);

  assert.equal(await focused(), 'Play');
  await press('End'); assert.equal(await focused(), 'Back to main menu');
  await press('ArrowDown'); assert.equal(await focused(), 'Play');
  await press('ArrowUp'); assert.equal(await focused(), 'Back to main menu');
  await press('Home'); assert.equal(await focused(), 'Play');
  assert.equal(await page.evaluate(() => document.activeElement.matches(':focus-visible')), true);
  await press('Shift+Tab'); assert.equal(await focused(), 'Back to main menu');
  await press('Tab'); assert.equal(await focused(), 'Play');
  await press('ArrowDown'); await press('Enter');
  await dialog.getByRole('heading', {name: 'Controls', exact: true}).waitFor();
  assert.equal(await focused(), 'Back');
  await press('d'); await press('r'); await press('o');
  assert.deepEqual(await page.evaluate(() => window.leakedKeys), []);
  await press('Escape');
  await dialog.getByRole('heading', {name: 'Start', exact: true}).waitFor();
  assert.equal(await focused(), 'Controls');
  await press('ArrowDown'); await press('Enter');
  assert.equal(await focused(), 'volume');
  const volume = Number(await dialog.getByLabel('Volume').inputValue());
  await press('ArrowLeft');
  assert.ok(Number(await dialog.getByLabel('Volume').inputValue()) < volume);
  assert.equal(await focused(), 'volume');
  await press('Tab'); assert.equal(await focused(), 'quality');
  // Native select type-ahead works in headless macOS Chrome as well as desktop browsers.
  await press('l');
  assert.equal(await dialog.getByLabel('Quality').inputValue(), 'low');
  await press('Tab'); assert.equal(await focused(), 'signalEnforcement');
  assert.equal(await dialog.getByLabel('Signal enforcement').inputValue(), 'off');
  assert.equal(await page.evaluate(() => window.signalEnforcement), false);
  await dialog.getByLabel('Signal enforcement').selectOption('on');
  assert.equal(await page.evaluate(() => window.signalEnforcement), true);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mindthecab.player.settings')).signalEnforcement), true);
  await press('Tab'); assert.equal(await focused(), 'Reset');
  await press('Enter');
  assert.equal(await focused(), 'Reset');
  assert.equal(await dialog.getByLabel('Volume').inputValue(), '0.7');
  assert.equal(await dialog.getByLabel('Quality').inputValue(), 'high');
  assert.equal(await dialog.getByLabel('Signal enforcement').inputValue(), 'off');
  assert.equal(await page.evaluate(() => window.signalEnforcement), false);
  await press('Escape'); assert.equal(await focused(), 'Settings');
  await press('ArrowUp'); await press('Space');
  await dialog.getByRole('heading', {name: 'Controls', exact: true}).waitFor();
  await press('Space'); assert.equal(await focused(), 'Controls');
  await press('End'); await press('Enter');
  assert.equal(await page.evaluate(() => window.routes), 1);
  await press('Home'); await press('Enter');
  await dialog.waitFor({state: 'hidden'});
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'MAIN');

  await press('Escape');
  await dialog.getByRole('heading', {name: 'Paused', exact: true}).waitFor();
  assert.equal(await focused(), 'Resume');
  await press('ArrowDown'); await press('ArrowDown'); await press('Enter');
  await press('Escape'); assert.equal(await focused(), 'Settings');
  await press('Escape'); await dialog.waitFor({state: 'hidden'});
  await page.evaluate(() => { window.player.update({paused: false}); window.player.update({paused: true}); });
  await dialog.getByRole('heading', {name: 'Paused', exact: true}).waitFor();
  assert.equal(await focused(), 'Resume');
  await press('End'); await press('ArrowUp'); await press('Enter');
  assert.equal(await page.evaluate(() => window.replays), 1);
  assert.equal(await focused(), 'Play');

  await page.evaluate(() => { window.resumeMode = 'pending'; });
  const before = await page.evaluate(() => window.starts);
  await press('Enter');
  await page.waitForFunction(() => !!window.finishStart);
  for (const key of ['Enter', 'ArrowDown', 'Escape', 'Tab', 'Space']) await press(key);
  assert.equal(await page.evaluate(() => window.starts), before + 1);
  assert.equal(await dialog.getAttribute('aria-busy'), 'true');
  await page.evaluate(() => window.finishStart(false));
  await dialog.getByRole('alert').waitFor();
  assert.equal((await page.evaluate(() => document.activeElement.textContent)), 'Retry');
  await page.evaluate(() => { window.resumeMode = 'success'; });
  await press('Enter'); await dialog.waitFor({state: 'hidden'});

  await page.evaluate(() => window.player.showResults({servedStops: 3, totalStops: 3}));
  assert.equal(await focused(), 'Restart');
  await press('Escape'); assert.equal(await dialog.isVisible(), true);
  await press('ArrowUp'); assert.equal(await focused(), 'Back to main menu');
  await press('Enter'); assert.equal(await page.evaluate(() => window.routes), 2);
  await press('ArrowDown'); await press('Enter');
  assert.equal(await focused(), 'Play');
  await page.evaluate(() => { window.player.dispose(); window.leakedKeys = []; });
  assert.equal(await page.locator('main').getAttribute('tabindex'), null);
  await press('d'); assert.deepEqual(await page.evaluate(() => window.leakedKeys), ['d']);
  assert.deepEqual(errors, []);
  console.log('PASS keyboard menu focus, arrows/wrapping, Tab trap, Enter/Space, Escape/back/resume, native settings, retries, results, shortcut isolation and disposal');
} finally {
  await browser.close();
}
