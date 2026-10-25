import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = process.env.EVIDENCE_DIR ?? 'reference-content/evidence/art-study/browser';
await mkdir(out, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'mindthecab-art-study-'));
const context = await chromium.launchPersistentContext(profile, {
    headless: process.env.HEADED !== '1',
    executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    viewport: { width: 1920, height: 1080 },
    args: ['--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check'],
});
const reports = {};
try {
    const page = context.pages()[0];
    const errors = [];
    const failedRequests = [];
    const generatedConcreteResponses = [];
    page.on('requestfailed', request => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    page.on('response', response => {
        if (response.status() >= 400) failedRequests.push({ url: response.url(), status: response.status() });
        if (response.url().includes('/content/art-study/materials/concrete-v1.png')) generatedConcreteResponses.push({ url: response.url(), status: response.status() });
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:4173'}/?look=study`);
    await page.waitForFunction(() => window.mindthecabDebug && window.mindthecabDebug.report().firstFrameSinceNavigationMs !== null, undefined, { timeout: 90000 });
    await page.getByRole('button', { name: 'Enter cab' }).click();
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused);
    await page.waitForTimeout(700);
    const report = () => page.evaluate(() => window.mindthecabDebug.report());
    reports.platform = await report();
    assert.equal(reports.platform.appearance, 'study');
    assert.ok(generatedConcreteResponses.some(response => response.status === 200), 'Generated concrete must load rather than silently using fallback');
    assert.equal(reports.platform.artStudy.world.decodedTextureBytes, 7076496);
    assert.equal(reports.platform.snapshot.positionMeters, 445);
    await page.screenshot({ path: `${out}/01-platform-study-1080.png` });
    await page.locator('#look-original').click();
    await page.screenshot({ path: `${out}/01b-platform-original-same-pose-1080.png` });
    await page.locator('#look-study').click();
    // This is a real manual departure; no debug movement or assisted controller.
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().dwellSeconds >= 15 - 1e-9, undefined, { timeout: 25000 });
    await page.keyboard.press('o');
    await page.keyboard.press('c');
    for (let notch = 0; notch < 3; notch++) await page.keyboard.press('d');
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().positionMeters >= 505, undefined, { timeout: 45000 });
    reports.platformExit = await report();
    await page.screenshot({ path: `${out}/02-platform-exit-study-1080.png` });
    await page.waitForFunction(() => window.mindthecabDebug.snapshot().positionMeters >= 650, undefined, { timeout: 45000 });
    await page.keyboard.press('Space');
    reports.tunnel = await report();
    assert.equal(reports.tunnel.snapshot.paused, true);
    assert.ok(reports.tunnel.snapshot.speedMps > 0);
    assert.equal(reports.tunnel.snapshot.doorsOpen, false);
    // Reference mode dismisses the pause card while keeping the operational state held.
    await page.getByText('Developer', { exact: true }).click();
    await page.locator('#reference-view').selectOption('650');
    await page.getByText('Developer', { exact: true }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/03-tunnel-study-1080.png` });
    const beforeToggle = await report();
    await page.locator('#look-original').click();
    await page.waitForTimeout(250);
    const original = await report();
    assert.equal(original.appearance, 'original');
    assert.equal(original.world.fog.mode, 0, 'Original mode restores the baseline atmosphere');
    assert.deepEqual(original.snapshot, beforeToggle.snapshot, 'Appearance switch preserves every operational field');
    assert.deepEqual(original.audio, beforeToggle.audio, 'Appearance switch preserves audio state');
    assert.equal(await page.locator('#cab').isVisible(), true);
    await page.screenshot({ path: `${out}/04-tunnel-original-same-pose-1080.png` });
    await page.locator('#look-study').click();
    assert.deepEqual((await report()).snapshot, beforeToggle.snapshot);
    assert.equal((await report()).world.fog.mode, beforeToggle.world.fog.mode);
    assert.equal((await report()).world.fog.density, beforeToggle.world.fog.density);
    await page.locator('#cab-toggle').click();
    assert.equal((await report()).artStudy.cab.enabled, false);
    await page.locator('#cab-toggle').click();
    assert.equal((await report()).artStudy.cab.enabled, true);
    const counts = value => { const { enabled, activeMeshes, ...world } = value.artStudy.world; return { scene: value.world.sceneMeshes, world, cab: { ...value.artStudy.cab, enabled: true } }; };
    const initialCounts = counts(await report());
    for (let cycle = 0; cycle < 4; cycle++) {
        await page.locator('#reset').click();
        await page.locator('#look-original').click();
        await page.locator('#look-study').click();
        const reset = await report();
        assert.equal(reset.snapshot.positionMeters, 445);
        assert.equal(reset.snapshot.paused, true);
        assert.equal(reset.audio.activeAndFadingLoops, 0);
        assert.equal(reset.audio.oneShots, 0);
        assert.deepEqual(counts(reset), initialCounts, 'Reset and appearance cycles allocate no new resources');
    }
    reports.afterCycles = await report();
    await page.getByText('Developer', { exact: true }).click();
    await page.locator('#reference-view').selectOption('860');
    await page.getByText('Developer', { exact: true }).click();
    assert.match(await page.locator('#study-status').innerText(), /Sample ended/);
    assert.equal((await report()).artStudy.world.enabled, false);
    assert.equal((await report()).artStudy.cab.enabled, true);
    const held = (await report()).snapshot;
    assert.equal(held.positionMeters, 445);
    await page.getByText('Developer', { exact: true }).click();
    await page.locator('#reference-view').selectOption('445');
    await page.getByText('Developer', { exact: true }).click();
    await page.setViewportSize({ width: 700, height: 700 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/05-platform-study-compact.png` });
    reports.compact = await report();
    const overflowing = await page.evaluate(() => [...document.querySelectorAll('.study-strip,.utility,.objective,.controls')].filter(element => { const r = element.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight; }).map(element => element.className));
    assert.deepEqual(overflowing, []);
    reports.performance = { moving1080: { frameCount: reports.tunnel.movingFrameCount, renderLoopP95Ms: reports.tunnel.movingP95Ms }, pausedRaf: {} };
    for (const viewport of [{ width: 1920, height: 1080 }, { width: 700, height: 700 }]) {
        await page.setViewportSize(viewport);
        const intervals = await page.evaluate(async () => {
            const times = [];
            let last = performance.now();
            for (let i = 0; i < 180; i++) await new Promise(resolve => requestAnimationFrame(now => { times.push(now - last); last = now; resolve(); }));
            return times.slice(10).sort((a, b) => a - b);
        });
        reports.performance.pausedRaf[`${viewport.width}x${viewport.height}`] = { p95Ms: intervals[Math.floor(intervals.length * .95)], report: await report() };
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(failedRequests, []);
    await writeFile(`${out}/measurements.json`, JSON.stringify({ browser: context.browser()?.version(), reports, generatedConcreteResponses, failedRequests, errors }, null, 2));
    console.log('PASS real manual departure, same-pose visual comparison, cab visibility, sample boundary, stable reset resources, 1080/compact frame measurements');
} finally {
    await context.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
