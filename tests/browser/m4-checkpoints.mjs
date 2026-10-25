import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4186';
const out = 'reference-content/evidence/m4/checkpoints'; await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?demo=imported`);
  await page.waitForFunction(() => window.mindthecabDebug?.report().firstFrameSinceNavigationMs != null, {}, { timeout: 90000 });
  const original = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(original.serviceId, 'island-first-service'); assert.equal(original.appearance, 'original'); assert.ok(original.cab.images > 0);
  await page.goto(`${base}/?look=remastered`);
  await page.waitForFunction(() => window.mindthecabDebug?.report().firstFrameSinceNavigationMs != null, {}, { timeout: 90000 });
  const before = await page.evaluate(() => window.mindthecabDebug.report());
  await page.locator('#look-original').evaluate(button => button.click());
  await page.waitForFunction(() => window.mindthecabDebug.report().cab.images > 0, {}, { timeout: 90000 });
  const source = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(source.appearance, 'original'); assert.deepEqual(source.snapshot, before.snapshot);
  await page.locator('#look-study').evaluate(button => button.click());
  const remastered = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(remastered.appearance, 'remastered'); assert.deepEqual(remastered.snapshot, before.snapshot);
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ original, source, remastered, errors }, null, 2));
  console.log('PASS explicit M2 baseline and M3 pinned original/remastered same-state comparison');
} finally { await browser.close(); }
