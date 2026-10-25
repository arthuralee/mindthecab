import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = 'reference-content/evidence/ui-redesign/player';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const reports = [];
  for (const [name, query] of [
    ['normal', '?service=island-line-a246'],
    ['remastered', '?service=island-line-remastered-a246-remastered'],
    ['generic', '?service=tsuen-wan-a279'],
  ]) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${base}/${query}`);
    await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
    await page.screenshot({ path: `${out}/${name}-ready.png` });
    await page.getByRole('button', { name: 'Begin service', exact: true }).click();
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused);
    for (const [size, viewport] of [['desktop', { width: 1280, height: 720 }], ['mobile', { width: 390, height: 844 }], ['compact', { width: 320, height: 720 }]]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(180);
      const layout = await page.evaluate(() => {
        const rect = selector => {
          const bounds = document.querySelector(selector).getBoundingClientRect();
          return { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom, width: bounds.width, height: bounds.height };
        };
        return { hud: rect('.player-hud'), driving: rect('.player-driving'), cab: rect('#cab'), scrollWidth: document.documentElement.scrollWidth, report: window.mindthecabDebug.report() };
      });
      assert.equal(layout.scrollWidth, viewport.width);
      assert.ok(layout.hud.left >= 0 && layout.hud.right <= viewport.width);
      assert.ok(layout.driving.left >= 0 && layout.driving.right <= viewport.width && layout.driving.bottom <= viewport.height);
      assert.ok(layout.hud.height < viewport.height * .2, 'top HUD stays compact');
      assert.equal(layout.report.snapshot.paused, false);
      if (name === 'generic') assert.equal(layout.cab.height, 32);
      await page.screenshot({ path: `${out}/${name}-${size}.png` });
      reports.push({ name, size, ...layout });
    }
    if (name === 'normal') {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForFunction(() => window.mindthecabDebug.snapshot().dwellSeconds >= 15 - 1e-9);
      await page.keyboard.press('o');
      await page.keyboard.press('c');
      await page.keyboard.press('d');
      await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps > .1);
      const departure = await page.evaluate(() => window.mindthecabDebug.report());
      assert.equal(departure.snapshot.doorsOpen, false);
      assert.equal(departure.snapshot.brakeNotch, 0);
      assert.ok(departure.snapshot.powerNotch > 0);
      await page.screenshot({ path: `${out}/normal-departed.png` });
      reports.push({ name, size: 'departure', report: departure });
    }
    console.log(`PASS ${name} desktop/mobile HUD`);
  }
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ browser: browser.version(), reports, errors }, null, 2));
} finally {
  await browser.close();
}
