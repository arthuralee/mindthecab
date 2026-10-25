import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:4185';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/m4/completion';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
let page;
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?service=tsuen-wan-a279`);
  await page.getByRole('button', { name: 'Begin service', exact: true }).waitFor({ timeout: 120000 });
  await page.getByRole('button', { name: 'Begin service', exact: true }).click();
  await page.locator('details').evaluate(element => { element.open = true; });
  await page.locator('#assist').click();
  await page.locator('details').evaluate(element => { element.open = false; });
  await page.waitForFunction(() => { const state = window.mindthecabDebug?.snapshot(); if (state?.paused && state.timeSeconds > 1 && state.phase !== 'completed') throw new Error(`Unexpected paused service at ${state.timeSeconds}s / ${state.positionMeters}m`); return state?.phase === 'completed'; }, {}, { timeout: 600000 });
  await page.getByRole('heading', { name: 'Service complete', exact: true }).waitFor();
  const completed = await page.evaluate(() => window.mindthecabDebug.report());
  assert.equal(completed.snapshot.completedStopIds.length, 3); assert.equal(completed.snapshot.paused, true);
  await page.screenshot({ path: `${out}/results.png` });
  await page.getByRole('button', { name: 'Drive this service again', exact: true }).click();
  await page.getByRole('heading', { name: 'Your cab is ready', exact: true }).waitFor();
  const replay = await page.evaluate(() => window.mindthecabDebug.snapshot());
  assert.equal(replay.timeSeconds, 0); assert.equal(replay.speedMps, 0); assert.equal(replay.completedStopIds.length, 0);
  assert.deepEqual(errors, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ browser: browser.version(), completed, replay, errors }, null, 2));
  console.log('PASS full selected service completion, stop count, paused results, replay reset');
} catch (error) {
  const failure = await page?.evaluate(() => window.mindthecabDebug?.report()).catch(() => null);
  await writeFile(`${out}/failure.json`, JSON.stringify({ error: String(error), report: failure }, null, 2));
  throw error;
} finally { await browser.close(); }
