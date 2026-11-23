import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir, writeFile} from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/frame-stall';
await mkdir(out, {recursive: true});
const browser = await chromium.launch({headless: true, executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
    const page = await browser.newPage({viewport: {width: 1048, height: 733}});
    const errors = [], results = [];
    page.on('pageerror', error => errors.push(error.message));
    const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
    const service=process.env.SERVICE_ID??catalog.launches.find(l=>l.trainId==='train-r46-2014-8-car-remastered')?.id;
    assert.ok(service,'Choose a retained service');
    for (const query of ['?demo=synthetic', '?service='+encodeURIComponent(service)]) {
        await page.goto(base + '/' + query);
        const play = query.includes('service=') ? page.locator('dialog').getByRole('button', {name: 'Play', exact: true}) : page.locator('#start');
        await play.waitFor({state: 'visible', timeout: 120000});
        await play.click();
        console.log('Testing stalls', query);
        await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused);
        for (const stallMs of [350, 750, 1500]) {
            const held = await page.evaluate(ms => new Promise(resolve => {
                const before = window.mindthecabDebug.snapshot();
                const start = performance.now();
                while (performance.now() - start < ms) { /* Deliberate main-thread stall. */ }
                const after=window.mindthecabDebug.snapshot();
                // Sample in this same task/RAF sequence: a second CDP roundtrip
                // can include additional slow frames and invalidate a tick bound.
                requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({before,after,resumed:window.mindthecabDebug.snapshot()})));
            }), stallMs);
            assert.deepEqual(held.after, held.before, 'No simulation steps occur during the blocked task');
            const after=held.resumed;
            assert.equal(after.paused, false, 'A slow frame must not open the pause menu');
            assert.ok(after.tick>held.before.tick,'Slow rendering must not starve simulation');
            // At most six steps for the stalled frame plus fifteen for a normal
            // frame at the 250 ms threshold, rather than replaying the whole gap.
            assert.ok(after.tick - held.before.tick <= 21, 'Recovery admits bounded simulation work');
            assert.equal(await page.locator('dialog[open]').count(), 0);
            results.push({query, stallMs, ticksAfterStall: after.tick - held.before.tick});
            console.log('Recovered', query, stallMs, 'ms');
        }
        await page.keyboard.press('Space');
        const paused = await page.evaluate(() => window.mindthecabDebug.snapshot());
        assert.equal(paused.paused, true);
        await page.evaluate(() => {
            const until = performance.now() + 400;
            while (performance.now() < until) { /* A stall while explicitly paused. */ }
        });
        await page.waitForTimeout(200);
        assert.deepEqual(await page.evaluate(() => window.mindthecabDebug.snapshot()), paused);
        // Keep lifecycle pausing independent of the frame-duration policy.
        if (query.includes('service=')) await page.keyboard.press('Escape');
        else await page.locator('#start').click();
        await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        assert.equal(await page.evaluate(() => window.mindthecabDebug.snapshot().paused), true);
        if (query.includes('service=')) {
            const report = await page.evaluate(() => window.mindthecabDebug.report());
            assert.ok(report.performance.discardedFrames >= 3);
            assert.ok(report.performance.pauses.some(pause => pause.reason === 'window-blur'));
            assert.equal(await page.locator('#metrics').textContent(), '', 'Closed developer panel does not generate reports');
        }
    }
    assert.deepEqual(errors, []);
    await writeFile(`${out}/results.json`, JSON.stringify({results, errors}, null, 2));
    console.log('PASS rendering stalls recover automatically; no time catchup; manual and focus pauses remain intact', results);
} finally {await browser.close();}
