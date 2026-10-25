import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4185';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/m4/sessions';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const results = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  for (const [id, trainId, cabKind] of [['island-line-a246', 'a246', 'source'], ['island-line-a279', 'a279', 'generic'], ['tsuen-wan-a246', 'a246', 'source'], ['tsuen-wan-a279', 'a279', 'generic']]) {
    console.log(`Loading ${id}`);
    await page.goto(`${base}/?service=${id}`);
    await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
    const ready = await page.evaluate(() => window.mindthecabDebug.report());
    assert.equal(ready.launchId, id); assert.equal(ready.trainId, trainId); assert.equal(ready.cabKind, cabKind);
    assert.equal(ready.snapshot.paused, true); assert.equal(ready.appearance, 'original');
    await page.getByRole('button', { name: 'Begin service', exact: true }).click();
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused, {}, { timeout: 60000 });
    console.log(`Started ${id}`);
    await page.keyboard.press('o');
    assert.equal(await page.evaluate(() => window.mindthecabDebug.snapshot().doorsOpen), true, 'boarding dwell protected');
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().dwellSeconds >= 15 - 1e-9, {}, { timeout: 30000 });
    await page.keyboard.press('o'); await page.keyboard.press('c'); await page.keyboard.press('d');
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps > .1, {}, { timeout: 20000 });
    const departure = await page.evaluate(() => window.mindthecabDebug.report());
    assert.equal(departure.snapshot.doorsOpen, false); assert.ok(departure.snapshot.powerNotch > 0); assert.equal(departure.snapshot.brakeNotch, 0);
    assert.ok(departure.audio.buffers > 0); assert.ok(Object.keys(departure.audio.playCounts).length > 0); assert.deepEqual(departure.audio.errors, []);
    await page.keyboard.press('k');
    assert.ok(await page.evaluate(() => window.mindthecabDebug.snapshot().brakeNotch) > 0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart service', exact: true }).click();
    const reset = await page.evaluate(() => window.mindthecabDebug.snapshot());
    assert.equal(reset.speedMps, 0); assert.equal(reset.doorsOpen, true); assert.equal(reset.paused, true);
    await page.screenshot({ path: `${out}/${id}.png` });
    await page.getByRole('button', { name: 'View driving controls', exact: true }).click();
    await page.getByRole('button', { name: 'Back to menu', exact: true }).click();
    await page.getByRole('button', { name: 'Return to library', exact: true }).click();
    await page.getByRole('button', { name: 'Prepare this service', exact: false }).waitFor();
    results.push({ id, ready, departure, reset });
    console.log(`Verified ${id}`);
  }
  await page.goto(`${base}/?service=unknown-service`);
  await page.getByRole('heading', { name: 'Service could not load' }).waitFor();
  assert.match(await page.locator('#load-error').innerText(), /unavailable/);
  await page.getByRole('link', { name: 'Return to library' }).click();
  await page.getByRole('button', { name: 'Prepare this service', exact: false }).waitFor();
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ results, errors }, null, 2));
  console.log('PASS all four route/train combinations, selected cabs/audio, manual driving, replay, library return, invalid selection');
} catch (error) {
  const report = await page?.evaluate(() => window.mindthecabDebug?.report()).catch(() => null);
  await writeFile(`${out}/failure.json`, JSON.stringify({ error: String(error), report }, null, 2));
  throw error;
} finally { await browser.close(); }
