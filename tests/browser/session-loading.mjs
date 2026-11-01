/** Pending startup resources must remain identifiable and recoverable. Uses saved fixture content. */
import assert from 'node:assert/strict';
import {readFile, mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {startContentPreview} from '../../tools/content/preview.ts';
import {launchChromium} from './chromium.mjs';

const directory = path.resolve(process.argv[2] ?? 'fixtures/development');
await mkdir('test-results', {recursive:true});
const out = await mkdtemp('test-results/session-loading-');
const read = async url => JSON.parse(await readFile(path.join(directory, url), 'utf8'));
const catalog = await read('/content/catalog.json');
const launch = catalog.launches.find(item => item.id === catalog.defaultLaunchId);
const owner = await read(launch.routeManifestUrl);
const variant = owner.schemaVersion === 2 ? owner.variants[launch.routeId] : owner;
const service = await read(variant.serviceUrl);
const trainOwner = await read(launch.trainManifestUrl);
const train = trainOwner.schemaVersion === 2 ? trainOwner.variants[launch.trainId] : trainOwner;
let server, browser;
const errors = [];
try {
    server = await startContentPreview(directory, 0, {isolated:true,cacheDirectory:path.resolve(out,'vite-cache')});
    const base = server.resolvedUrls.local[0];
    browser = await launchChromium();
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    page.on('pageerror', error => errors.push(error.message));
    // Simulate a request that never returns, then use the actual recovery control.
    let firstMetadata = true, releaseMetadata;
    const metadataHeld = new Promise(resolve => { releaseMetadata = resolve; });
    await page.route('**/*', async route => {
        if (new URL(route.request().url()).pathname === variant.serviceUrl && firstMetadata) {
            firstMetadata = false;
            await metadataHeld;
            return route.abort();
        }
        return route.continue();
    });
    await page.clock.install();
    const url = new URL(base);
    url.searchParams.set('service', launch.id);
    const requestedMetadata = page.waitForRequest(request => new URL(request.url()).pathname === variant.serviceUrl);
    await page.goto(url.href);
    await requestedMetadata;
    assert.equal(await page.locator('.loading-title').textContent(), 'Loading route and train…');
    assert.equal(await page.locator('#loading-progress').getAttribute('value'), '0');
    assert.equal(await page.getByRole('button', {name:'Retry loading',exact:true}).isVisible(), false);
    await page.clock.fastForward(16_000);
    await page.getByRole('button', {name:'Retry loading',exact:true}).waitFor();
    await page.clock.runFor(500);
    await page.screenshot({path:path.join(out, 'pending-metadata.png')});
    const reloaded = page.waitForRequest(request => request.isNavigationRequest());
    await page.getByRole('button', {name:'Retry loading',exact:true}).click();
    await reloaded;
    releaseMetadata();
    await page.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:60000});
    assert.equal(new URL(page.url()).searchParams.get('service'), launch.id, 'Retry preserves the selected service');
    assert.equal(await page.locator('#session-loading').count(), 0);

    // Parallel scenery/sound completion must identify the actual unfinished task.
    const audioUrl = Object.values({...service.assets,...train.assets}).find(asset => asset.kind === 'audio').url;
    let releaseAudio;
    const audioHeld = new Promise(resolve => { releaseAudio = resolve; });
    await page.route('**/*', async route => {
        if (new URL(route.request().url()).pathname === audioUrl) await audioHeld;
        return route.continue();
    });
    const requestedAudio = page.waitForRequest(request => new URL(request.url()).pathname === audioUrl);
    await page.reload();
    await requestedAudio;
    await page.waitForFunction(() => document.querySelector('#loading-progress')?.value === 55);
    assert.equal(await page.locator('.loading-title').textContent(), 'Loading sound…');
    assert.match(await page.locator('#loading-progress').getAttribute('aria-valuetext'), /waiting for sound/);
    await page.clock.fastForward(16_000);
    await page.getByRole('button', {name:'Retry loading',exact:true}).waitFor();
    await page.clock.runFor(500);
    await page.screenshot({path:path.join(out, 'pending-sound.png')});
    releaseAudio();
    await page.getByRole('button', {name:'Play',exact:true}).waitFor({timeout:60000});
    await page.clock.fastForward(16_000);
    assert.equal(await page.locator('#loading-recovery').count(), 0, 'Slow loads can still finish without retry');
    await page.screenshot({path:path.join(out, 'ready.png')});
    await page.route('**/*', route => new URL(route.request().url()).pathname === variant.serviceUrl
        ? route.fulfill({status:503,body:'Temporarily unavailable'}) : route.continue());
    await page.reload();
    await page.getByRole('heading', {name:'Service could not load',exact:true}).waitFor();
    await page.clock.fastForward(16_000);
    assert.match(await page.locator('#load-error').textContent(), /503/);
    assert.equal(await page.locator('#retry-loading').count(), 0);
    assert.equal(await page.getByRole('button', {name:'Retry',exact:true}).isVisible(), true);
    assert.deepEqual(errors, []);
    await writeFile(path.join(out, 'report.json'), JSON.stringify({pendingMetadata:true,retryPreservedSelection:true,pendingSound:true,lateCompletion:true,failedMetadata:true,errors}, null, 2)+'\n');
    console.log(JSON.stringify({out,errors}));
} finally {
    await browser?.close();
    await server?.close();
}
