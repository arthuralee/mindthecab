import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4187';
const out = 'reference-content/evidence/m4/generic-cab-visual'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?service=tsuen-wan-a279`);
  await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
  await page.getByRole('button', { name: 'Begin service', exact: true }).click();
  await page.waitForFunction(() => window.mtrDebug.snapshot().dwellSeconds >= 15 - 1e-9);
  await page.keyboard.press('o'); await page.keyboard.press('c'); await page.keyboard.press('d');
  await page.waitForFunction(() => window.mtrDebug.snapshot().speedMps > .1);
  const layouts = [];
  for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport); await page.waitForTimeout(250);
    const layout = await page.evaluate(() => {
      const canvas = document.querySelector('#cab'), bounds = canvas.getBoundingClientRect();
      return { width: bounds.width, height: bounds.height, top: bounds.top, left: bounds.left, bottom: bounds.bottom, right: bounds.right, backingWidth: canvas.width, backingHeight: canvas.height, lowerPanelsTop: Math.min(document.querySelector('.controls').getBoundingClientRect().top, document.querySelector('.instruments').getBoundingClientRect().top), report: window.mtrDebug.report() };
    });
    assert.equal(layout.backingWidth, Math.round(layout.width * 2));
    assert.equal(layout.backingHeight, Math.round(layout.height * 2));
    assert.ok(layout.top >= 0 && layout.left >= 0 && layout.right <= viewport.width && layout.bottom <= viewport.height);
    assert.ok(layout.bottom <= layout.lowerPanelsTop - 8, 'generic instruments clear the lower HUD');
    assert.equal(layout.report.snapshot.paused, false); assert.equal(layout.report.cabKind, 'generic');
    await page.screenshot({ path: `${out}/${name}-unpaused.png`, scale: 'css' });
    await page.locator('#cab').screenshot({ path: `${out}/${name}-instruments.png` });
    layouts.push({ name, ...layout });
  }
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ browser: browser.version(), layouts, errors }, null, 2));
  console.log('PASS crisp generic cab at desktop/mobile sizes, no instrument clipping or lower HUD overlap, actual unpaused movement');
} finally { await browser.close(); }
