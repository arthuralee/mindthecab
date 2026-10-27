import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';

const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/station-jump-f-line';
await mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
    const page = await browser.newPage({viewport: {width: 1048, height: 733}});
    const errors = [], results = [];
    page.on('pageerror', error => errors.push(error.message));
    const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
    const service=process.env.SERVICE_ID??catalog.launches.find(l=>l.trainId==='train-r46-2014-8-car-remastered'&&l.stops.includes('Stillwell Av-Coney Island'))?.id;assert.ok(service);
    await page.goto(`${base}/?service=${encodeURIComponent(service)}`);
    const dialog = page.locator('dialog');
    async function openStations() {
        if (await dialog.getByRole('heading', {name: 'Stations', exact: true}).isVisible()) return;
        const menu = await dialog.isVisible() ? dialog : page.locator('[data-player="stations"]').locator('..');
        await menu.getByRole('button', {name: 'Stations', exact: true}).click({timeout: 10000});
    }
    await dialog.getByRole('heading', {name: 'Start', exact: true}).waitFor({timeout: 120000});
    const initial = await page.evaluate(() => window.mindthecabDebug.report());
    assert.ok(initial.world.delivery.sourcePlacements > 25000, 'Exercise a full F route, beyond the short checkpoint');
    assert.ok(initial.world.delivery.activePlacements > 1000, 'Exercise a large scenery unload');
    await dialog.getByRole('button', {name: 'Stations', exact: true}).click();
    for (const name of ['West 4th Street', '179th Street', 'Stillwell Av-Coney Island']) {
        await openStations();
        const started = Date.now();
        // The regression previously blocked inside this click for over 30 seconds.
        await dialog.getByRole('button', {name: `Jump to ${name}`, exact: true}).click({timeout: 10000});
        await dialog.waitFor({state: 'hidden', timeout: 30000});
        const jumpMs = Date.now() - started;
        await page.waitForFunction(() => {
            const delivery = window.mindthecabDebug.report().world.delivery;
            return delivery.ready && delivery.pending.length === 0;
        }, {}, {timeout: 120000});
        const report = await page.evaluate(() => window.mindthecabDebug.report());
        assert.equal(report.snapshot.nextStop.name, name);
        assert.equal(report.snapshot.positionMeters, report.snapshot.nextStop.positionMeters);
        assert.equal(report.snapshot.speedMps, 0);
        assert.equal(report.snapshot.powerNotch, 0);
        assert.ok(report.snapshot.brakeNotch > 0);
        assert.equal(report.snapshot.doorsOpen, true);
        assert.deepEqual(report.world.delivery.failures, {});
        assert.deepEqual(report.errors, []);
        // Prove the menu still responds after streaming settles. Slow render frames
        // can invoke the player's existing automatic pause on software WebGL.
        await openStations();
        await dialog.getByRole('heading', {name: 'Stations', exact: true}).waitFor();
        await page.keyboard.press('Escape');
        await dialog.getByRole('heading', {name: 'Paused', exact: true}).waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({state: 'hidden'});
        results.push({name, jumpMs, positionMeters: report.snapshot.positionMeters, activePlacements: report.world.delivery.activePlacements});
        console.log('Verified jump', results.at(-1));
        await page.screenshot({path: `${out}/arrival-${results.length}.png`});
    }
    assert.deepEqual(errors, []);
    await writeFile(`${out}/results.json`, JSON.stringify({service, results, errors}, null, 2));
    console.log('PASS full F route: middle, terminal and backward jumps; scenery completion and menu responsiveness', results);
} finally {await browser.close();}
