import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/f-line-stalls/final';
const seconds = Number(process.env.DRIVE_SECONDS ?? 90);
await mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-precise-memory-info']});
try {
    const page = await browser.newPage({viewport: {width: 1048, height: 733}});
    const errors = [], samples = [];
    page.on('pageerror', error => errors.push(error.message));
    const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
    const service=process.env.SERVICE_ID??catalog.launches.find(l=>l.trainId==='train-r46-2014-8-car-remastered'&&l.stops.includes('East Broadway'))?.id;assert.ok(service);
    await page.goto(`${base}/?service=${encodeURIComponent(service)}`);
    const dialog = page.locator('dialog');
    await dialog.getByRole('heading', {name: 'Start', exact: true}).waitFor({timeout: 120000});
    await dialog.getByRole('button', {name: 'Stations', exact: true}).click();
    await dialog.getByRole('button', {name: 'Jump to East Broadway', exact: true}).click({timeout: 30000});
    await dialog.waitFor({state: 'hidden', timeout: 120000});
    await page.waitForFunction(() => {
        const report = window.mindthecabDebug.report(), state = report.snapshot;
        return report.world.delivery.ready && !report.world.delivery.pending.length
            && state.dwellSeconds >= state.nextStop.dwellSeconds && state.timeSeconds >= state.nextStop.departureSeconds;
    }, null, {timeout: 120000});
    const initial = await page.evaluate(() => window.mindthecabDebug.report());
    await page.keyboard.press('o'); await page.keyboard.press('c');
    await page.keyboard.press('d'); await page.keyboard.press('d');
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().speedMps > .5);
    console.log('Driving full F route from East Broadway');
    const cdp = process.env.PROFILE === '1' ? await page.context().newCDPSession(page) : null;
    if (cdp) {await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');}
    for (let index = 0; index < seconds; index++) {
        await page.waitForTimeout(1000);
        if (index === 15 || index === 45 || index === 75) {
            await page.evaluate(() => {
                const until = performance.now() + 750;
                while (performance.now() < until) { /* Exercise slow-frame recovery during a real drive. */ }
            });
        }
        const report = await page.evaluate(() => window.mindthecabDebug.report());
        samples.push({positionMeters: report.snapshot.positionMeters, timeSeconds: report.snapshot.timeSeconds,
            paused: report.snapshot.paused, speedMps: report.snapshot.speedMps,
            heapBytes: report.heapBytes, meshes: report.world.sceneMeshes,
            pendingAssets: report.world.delivery.pending.length});
        assert.equal(report.snapshot.paused, false, `Unexpected pause after ${index + 1} seconds`);
        assert.equal(await page.locator('dialog[open]').count(), 0);
        if (index % 15 === 0) console.log('Drive sample', index + 1, samples.at(-1));
    }
    if (cdp) await writeFile(`${out}/drive.cpuprofile`, JSON.stringify((await cdp.send('Profiler.stop')).profile));
    const final = await page.evaluate(() => window.mindthecabDebug.report());
    assert.ok(final.snapshot.positionMeters - initial.snapshot.positionMeters > 200, 'Actually drive through scenery window changes');
    assert.ok(final.snapshot.timeSeconds - initial.snapshot.timeSeconds > seconds * .5, 'Simulation continues after stalls');
    assert.ok(final.performance.discardedFrames >= Math.floor((seconds + 14) / 30), 'Record injected stalls');
    assert.deepEqual(final.world.delivery.failures, {});
    assert.deepEqual(final.errors, []); assert.deepEqual(errors, []);
    assert.deepEqual(final.performance.pauses, [], 'No forced pause transitions during the drive');
    assert.equal(await page.locator('#metrics').textContent(), '');
    await page.screenshot({path: `${out}/driving.png`});
    // Manual pauses still hold position and time after a long moving session.
    await page.keyboard.press('Escape');
    await dialog.getByRole('heading', {name: 'Paused', exact: true}).waitFor();
    const held = await page.evaluate(() => window.mindthecabDebug.snapshot());
    await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => window.mindthecabDebug.snapshot()), held);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state: 'hidden'});
    await page.waitForFunction(tick => window.mindthecabDebug.snapshot().tick > tick, held.tick);
    await writeFile(`${out}/results.json`, JSON.stringify({initial, final, samples, errors}, null, 2));
    console.log('PASS full F drive with real streaming, injected stalls, automatic recovery and manual pause/resume', {
        metersDriven: final.snapshot.positionMeters - initial.snapshot.positionMeters,
        discardedFrames: final.performance.discardedFrames, phases: final.performance.phases,
    });
} finally {await browser.close();}
