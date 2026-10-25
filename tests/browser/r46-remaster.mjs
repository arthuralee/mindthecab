/** Read-only installed-content regression. Run with node --import tsx; never publishes or authors assets. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { withCompatibleRemasteredTrains } from '../../src/content/library.ts';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/r46-remaster/runtime';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: process.env.HEADLESS === '1', executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
let page;
const results = [], errors = [], failedRequests = [];
const getJson = async url => {
  const response = await page.request.get(new URL(url, base).href);
  assert.equal(response.status(), 200, url);
  return response.json();
};
const report = () => page.evaluate(() => window.mindthecabDebug.report());
function subjectValue(subject, state, maxBrake) {
  switch (subject.kind) {
    case 'controller': return state.emergencyBrake ? -maxBrake - 1 : state.brakeNotch > 0 ? -state.brakeNotch : state.powerNotch;
    case 'speed': { const value = Math.abs(state.speedMps) * (subject.unit === 'mph' ? 2.2369362920544 : 3.6); return subject.digit === undefined ? value : Math.floor(value / 10 ** subject.digit) % 10; }
    case 'pressure': return state[({ 'straight-air-pipe': 'straightAirPipePressurePa', 'brake-pipe': 'brakePipePressurePa', 'brake-cylinder': 'brakeCylinderPressurePa', 'main-reservoir': 'mainReservoirPressurePa' })[subject.circuit]] / 1000;
    case 'doors': return subject.state === 'closed' ? Number(!state.doorsOpen) : Number(state.doorsOpen && (state.doorSide === undefined || state.doorSide === 'both' || state.doorSide === (subject.state === 'left-open' ? 'left' : 'right')));
    default: throw Error('Unexpected R46 control subject ' + subject.kind);
  }
}
async function capture(label, cab) {
  // Wait for a rendered frame after input before reading node diagnostics.
  const frame = (await report()).allFrameCount;
  await page.waitForFunction(previous => window.mindthecabDebug.report().allFrameCount > previous + 1, frame);
  const value = await report();
  assert.equal(value.cab.format, 'saved-dimensional-cab');
  assert.equal(value.cab.controls, cab.cab.controls.length);
  assert.equal(value.cab.instruments.length, cab.cab.controls.length);
  for (const control of cab.cab.controls) {
    const actual = value.cab.instruments.find(instrument => instrument.node === control.node)?.value;
    const subject = subjectValue(control.subject, value.snapshot, cab.cab.maxBrakeNotch);
    const expected = control.kind === 'visibility' ? subject === control.equals : control.initialRadians + (control.finalRadians - control.initialRadians) * (subject - control.minimum) / (control.maximum - control.minimum);
    if (typeof expected === 'boolean') assert.equal(actual, expected, `${label}: ${control.node}`);
    else assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-7, `${label}: ${control.node}: ${actual} vs ${expected}`);
  }
  assert.deepEqual(value.errors, [], label);
  results.push({ label, report: value });
  return value;
}
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') failedRequests.push({ url: request.url(), error: request.failure()?.errorText }); });
  const catalog = await getJson('/content/catalog.json'), expanded = withCompatibleRemasteredTrains(catalog);
  const train = catalog.trains.find(item => item.familyId === 'r46-remastered' && item.remasterOfTrainIds?.includes('r46')) ?? catalog.trains.find(item => item.familyId === 'r46-remastered' && item.remasterOfTrainIds?.length);
  assert.ok(train, 'Install the saved R46 remastered family before running this check');
  const family = await getJson(train.manifestUrl), variant = family.variants[train.id], cab = await getJson(variant.cabDeliveryManifestUrl);
  const source = await getJson('/content/trains/r46/manifest.json'), sourceId = train.remasterOfTrainIds[0], sourcePanel = await getJson(source.variants[sourceId].panelUrl);
  for (const [elementId, node] of [['display-1', 'r46/straight-air'], ['display-2', 'r46/brake-pipe']]) {
    const needle = sourcePanel.cab.elements.find(element => element.id === elementId), control = cab.cab.controls.find(control => control.node === node);
    assert.equal(needle.type, 'needle'); assert.deepEqual(control.subject, needle.subject);
    for (const field of ['minimum', 'maximum']) assert.equal(control[field], needle[field]);
    assert.equal(control.initialRadians, -needle.initialRadians); assert.equal(control.finalRadians, -needle.finalRadians);
  }
  const compatible = expanded.launches.filter(launch => launch.trainId === train.id);
  const routeEdition = launch => catalog.routes.find(route => route.id === launch.routeId)?.edition ?? 'original';
  const choose = edition => compatible.find(launch => routeEdition(launch) === edition && catalog.routes.find(route => route.id === launch.routeId)?.baseFamilyId === 'nyc-f') ?? compatible.find(launch => routeEdition(launch) === edition);
  const original = choose('original'), remastered = choose('remastered');
  assert.ok(original && remastered, 'R46 must inherit both an original and a remastered route pairing');
  for (const [index, launch] of [original, remastered].entries()) {
    assert.equal(launch.trainManifestUrl, train.manifestUrl);
    await page.goto(`${base}/?service=${encodeURIComponent(launch.id)}`);
    await page.bringToFront();
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 120000 });
    const ready = await capture(`${routeEdition(launch)}-ready`, cab);
    assert.equal(ready.trainId, train.id); assert.equal(ready.routeId, launch.routeId); assert.equal(ready.launchId, launch.id); assert.equal(ready.snapshot.paused, true);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused, null, { timeout: 120000 });
    await page.locator('#world').click();
    if (index === 0) {
      await page.keyboard.press('j');
      assert.ok((await report()).snapshot.brakeNotch < ready.snapshot.brakeNotch, 'keyboard brake release');
      await page.locator('[data-action="brakeUp"]').click();
      assert.equal((await report()).snapshot.brakeNotch, ready.snapshot.brakeNotch, 'mouse brake increase');
      await capture('keyboard-mouse-brake', cab);
      await page.locator('#world').click(); await page.keyboard.press('o');
      assert.equal((await report()).snapshot.doorsOpen, true, 'boarding dwell still protects doors');
      // This is a bounded departure check, using the selected service’s actual dwell rather than changing simulation state.
      await page.waitForFunction(() => { const state = window.mindthecabDebug.snapshot(); return state.dwellSeconds >= state.nextStop.dwellSeconds - 1e-8 && state.timeSeconds >= state.nextStop.departureSeconds; }, null, { timeout: 120000 });
      await page.locator('[data-action="doors"]').click();
      assert.equal((await report()).snapshot.doorsOpen, false);
      await capture('doors-closed', cab);
      await page.locator('#world').click(); await page.keyboard.press('o');
      assert.equal((await report()).snapshot.doorsOpen, true);
      await capture('doors-reopened', cab);
      await page.locator('[data-action="doors"]').click();
      await page.locator('[data-action="coast"]').click();
      await page.locator('#world').click(); await page.keyboard.press('d');
      await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps > 0.1, null, { timeout: 30000 });
      const moving = await capture('moving-mph-controller-pressure', cab);
      assert.ok(moving.snapshot.powerNotch > 0); assert.equal(moving.snapshot.brakeNotch, 0); assert.equal(moving.snapshot.doorsOpen, false);
      await page.keyboard.press('k'); await capture('service-brake', cab);
      await page.keyboard.press('e'); const emergency = await capture('emergency-brake', cab); assert.equal(emergency.snapshot.emergencyBrake, true);
      await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps === 0, null, { timeout: 30000 });
      await page.keyboard.press('q');
      await page.waitForFunction(() => !window.mindthecabDebug.snapshot().emergencyBrake);
    }
    await page.locator('#world').click(); await page.keyboard.press('Escape');
    const paused = await capture(`${routeEdition(launch)}-paused`, cab); assert.equal(paused.snapshot.paused, true);
    await page.waitForTimeout(300);
    assert.equal((await report()).snapshot.tick, paused.snapshot.tick);
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await page.waitForFunction(tick => { const state = window.mindthecabDebug.snapshot(); return !state.paused && state.tick > tick; }, paused.snapshot.tick);
    await capture(`${routeEdition(launch)}-resumed`, cab);
    await page.screenshot({ path: `${out}/${routeEdition(launch)}-route.png` });
  }
  assert.deepEqual(errors, []); assert.deepEqual(failedRequests, []);
  await writeFile(`${out}/results.json`, JSON.stringify({ browser: browser.version(), headless: process.env.HEADLESS === '1', familyBuildId: family.buildId, trainId: train.id, sourceId, launchIds: [original.id, remastered.id], method: 'Installed saved candidate; source-calibrated node diagnostics; bounded original-route departure and remastered-route load/resume. Mechanical checks do not establish visual/listening approval.', results, errors, failedRequests }, null, 2));
  console.log('PASS R46 original/remastered route pairing, source-calibrated controls, doors, keyboard/mouse, pause/resume and bounded departure');
} catch (error) {
  await writeFile(`${out}/failure.json`, JSON.stringify({ error: String(error), report: await report().catch(() => null), errors, failedRequests, results }, null, 2));
  await page?.screenshot({ path: `${out}/failure.png` }).catch(() => {});
  throw error;
} finally { await browser.close(); }
