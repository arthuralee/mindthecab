import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = 'reference-content/evidence/separate-remaster/runtime';
const launchId = 'island-line-remastered-a246-remastered';
const packageRoot = `/content/library/${launchId}/`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
let page;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], requests = [];
  let trackRequests = true;
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (trackRequests && path.startsWith('/content/')) requests.push(path);
  });
  await page.goto(`${base}/?service=${launchId}`);
  await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
  const ready = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(ready.launchId, launchId);
  assert.equal(ready.serviceId, launchId);
  assert.equal(ready.routeId, 'island-line-remastered');
  assert.equal(ready.trainId, 'a246-remastered');
  assert.equal(ready.appearance, 'remastered');
  assert.equal(ready.cabKind, 'remastered');
  assert.ok(ready.deliveryManifestUrl.startsWith(packageRoot));
  assert.ok(ready.world.cabBindings.speedNeedle);
  assert.ok(ready.world.cabBindings.brakeNeedle);
  assert.equal(await page.locator('.study-strip').count(), 0);
  assert.equal(await page.locator('#look-original').count(), 0);
  await page.getByRole('button', { name: 'Begin service', exact: true }).click();
  await page.waitForFunction(() => window.mindthecabDebug.snapshot().dwellSeconds >= 15 - 1e-9, {}, { timeout: 30000 });
  await page.keyboard.press('o');
  await page.keyboard.press('c');
  await page.keyboard.press('d');
  await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps > .1);
  const departure = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(departure.snapshot.doorsOpen, false);
  assert.equal(departure.snapshot.brakeNotch, 0);
  assert.ok(departure.snapshot.powerNotch > 0);
  assert.equal(departure.audio.remastered, true);
  assert.ok(departure.audio.buffers > 0);
  assert.ok(Object.keys(departure.audio.playCounts).length > 0);
  assert.notDeepEqual(departure.world.cabBindings.handle, ready.world.cabBindings.handle);
  assert.deepEqual(departure.audio.errors, []);
  await page.screenshot({ path: `${out}/remaster-departed.png` });

  // A paused reference view verifies the selected package at Central, beyond the legacy sample.
  await page.locator('details').evaluate(element => { element.open = true; });
  await page.locator('#reference-view').selectOption('1420');
  await page.waitForFunction(() => {
    const report = window.mindthecabDebug.report();
    return report.comparisonDistance === 1420 && report.world.delivery.position === 1420 && report.world.delivery.ready && report.world.delivery.pending.length === 0;
  }, {}, { timeout: 90000 });
  await page.locator('details').evaluate(element => { element.open = false; });
  const continuation = await page.evaluate(() => window.mindthecabDebug.report());
  const fullRoute = continuation.world.platformDoors.stations?.length === 3;
  if (fullRoute) {
    assert.ok(continuation.world.delivery.resident.every(id => id.startsWith('remastered/')));
    assert.equal(continuation.world.sharedAssets, 0);
    assert.equal(continuation.world.lighting.station, 'Central');
  } else {
    assert.ok(continuation.world.delivery.resident.some(id => id.startsWith('original/')));
    assert.ok(continuation.world.sharedAssets > 0);
  }
  assert.equal(continuation.appearance, 'remastered');
  await page.screenshot({ path: `${out}/source-continuation-1420.png` });
  assert.ok(requests.length > 20);
  assert.deepEqual(requests.filter(path => path !== '/content/library/catalog.json' && !path.startsWith(packageRoot)), []);
  trackRequests = false;

  // A stale look flag cannot change the independently selectable original package.
  await page.goto(`${base}/?service=island-line-a246&look=remastered`);
  await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
  const original = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(original.routeId, 'island-line');
  assert.equal(original.trainId, 'a246');
  assert.equal(original.appearance, 'original');
  assert.equal(original.deliveryManifestUrl, null);
  assert.equal(original.audio.remastered, false);
  assert.equal(await page.locator('#look-original').count(), 0);
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({
    browser: browser.version(), ready, departure, continuation, original, requests, errors,
  }, null, 2));
  console.log('PASS independent remaster identity, pinned own-namespace cab/audio/scenery, departure, Central coverage and original isolation');
} catch (error) {
  const report = await page?.evaluate(() => window.mindthecabDebug?.report()).catch(() => null);
  await writeFile(`${out}/failure.json`, JSON.stringify({ error: String(error), report }, null, 2));
  throw error;
} finally {
  await browser.close();
}
