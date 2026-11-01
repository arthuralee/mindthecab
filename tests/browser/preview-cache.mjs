/** A second content preview must not replace shader chunks used by an existing page. */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile, mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {startContentPreview} from '../../tools/content/preview.ts';
import {launchChromium} from './chromium.mjs';

const directory = path.resolve(process.argv[2] ?? 'fixtures/development');
await mkdir('test-results', {recursive:true});
const out = await mkdtemp('test-results/preview-cache-');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const snapshot = async file => existsSync(file) ? digest(await readFile(file)) : null;
const assertOptimizerFiles = async cache => {
    const metadata = JSON.parse(await readFile(path.join(cache, 'deps/_metadata.json'), 'utf8'));
    const missing = Object.values(metadata.chunks).filter(chunk => !existsSync(path.resolve(cache, 'deps', chunk.file)));
    assert.deepEqual(missing, [], 'Every optimizer chunk must resolve to an actual file so Vite versions its imports');
};
const appCache = path.resolve('node_modules/.vite');
const appMetadata = path.join(appCache, 'deps/_metadata.json');
const appBefore = await snapshot(appMetadata);
const catalog = JSON.parse(await readFile(path.join(directory, 'content/catalog.json'), 'utf8'));
const errors = [], caches = [];
let first, second, browser, releaseShader;
try {
    first = await startContentPreview(directory, 0, {isolated:true});
    caches.push(first.config.cacheDir);
    assert.notEqual(first.config.cacheDir, appCache, 'A preview must not use the running app cache');
    browser = await launchChromium();
    const page = await browser.newPage();
    const watch = page => {
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    };
    watch(page);
    const shaderHeld = new Promise(resolve => { releaseShader = resolve; });
    let heldUrl;
    await page.route('**/*', async route => {
        if (!heldUrl) {
            const file = path.resolve('.', '.' + new URL(route.request().url()).pathname);
            if (file.startsWith(first.config.cacheDir + path.sep) && file.endsWith('.js') && existsSync(file)) {
                const code = await readFile(file, 'utf8');
                if (/\bexport\s*\{[^}]*\bpbrPixelShader\b/s.test(code)) {
                    heldUrl = route.request().url();
                    await shaderHeld;
                }
            }
        }
        return route.continue();
    });
    const url = new URL(first.resolvedUrls.local[0]);
    url.searchParams.set('service', catalog.defaultLaunchId);
    await page.goto(url.href);
    const holdStarted = Date.now();
    while (!heldUrl && Date.now() - holdStarted < 60000) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(heldUrl, 'A PBR shader import must be held');
    const firstMetadata = path.join(first.config.cacheDir, 'deps/_metadata.json');
    const firstBefore = await snapshot(firstMetadata);
    assert.ok(firstBefore);
    await assertOptimizerFiles(first.config.cacheDir);
    assert.ok(new URL(heldUrl).searchParams.get('v'), 'Lazy shader imports must include a dependency version');

    // Start/reoptimize another server while the first page retains its module URLs.
    second = await startContentPreview(directory, 0, {isolated:true});
    caches.push(second.config.cacheDir);
    assert.notEqual(second.config.cacheDir, first.config.cacheDir, 'Concurrent previews need different caches');
    const other = await browser.newPage();
    watch(other);
    const otherUrl = new URL(second.resolvedUrls.local[0]);
    otherUrl.searchParams.set('service', catalog.defaultLaunchId);
    await other.goto(otherUrl.href);
    await other.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:60000});
    await second.restart(true);
    await other.reload();
    await other.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:60000});
    assert.ok(existsSync(second.config.cacheDir), 'Internal restarts retain the active cache');
    await assertOptimizerFiles(second.config.cacheDir);
    assert.equal(await snapshot(firstMetadata), firstBefore, 'Another preview cannot rewrite an existing optimizer');
    assert.equal(await snapshot(appMetadata), appBefore, 'Previews leave the running game optimizer untouched');

    releaseShader();
    await page.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:60000});
    await page.getByRole('button', {name:'Play',exact:true}).click();
    await page.waitForFunction(() => !window.mindthecabDebug.snapshot().paused && window.mindthecabDebug.report().allFrameCount > 5);
    const report = await page.evaluate(() => window.mindthecabDebug.report());
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.world.delivery.failures, {});
    assert.deepEqual(errors, []);
    await page.screenshot({path:path.join(out, 'first-session-playing.png')});
    await browser.close(); browser = undefined;
    await second.close(); second = undefined;
    await first.close(); first = undefined;
    assert.ok(caches.every(cache => !existsSync(cache)), 'Closed previews remove their temporary caches');
    await writeFile(path.join(out, 'report.json'), JSON.stringify({caches,heldShader:heldUrl,optimizerFilesMatch:true,shaderVersioned:true,mainCacheUnchanged:true,firstCacheUnchanged:true,restartPassed:true,lateShaderLoaded:true,cleanupPassed:true,errors}, null, 2)+'\n');
    console.log(JSON.stringify({out,errors}));
} finally {
    releaseShader?.();
    await browser?.close();
    await second?.close();
    await first?.close();
}
