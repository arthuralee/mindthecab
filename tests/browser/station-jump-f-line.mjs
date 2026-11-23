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
    page.on('console', message => { if(message.type()==='error') errors.push(message.text()); });
    const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
    const service=process.env.SERVICE_ID??catalog.launches.find(l=>l.trainId==='train-r46-2014-8-car-remastered'&&l.stops.includes('Stillwell Av-Coney Island'))?.id;assert.ok(service);
    await page.goto(`${base}/?service=${encodeURIComponent(service)}`);
    const dialog = page.locator('dialog');
    async function openStations() {
        if (await dialog.getByRole('heading', {name: 'Stations', exact: true}).isVisible()) return;
        if(!await dialog.isVisible()) await page.getByRole('button',{name:'Pause and open service menu',exact:true}).click({timeout:10000});
        await dialog.getByRole('button', {name: 'Stations', exact: true}).click({timeout: 10000});
    }
    await dialog.getByRole('heading', {name: 'Start', exact: true}).waitFor({timeout: 120000});
    console.log('Loaded F start screen');
    const initial = await page.evaluate(() => window.mindthecabDebug.report());
    await writeFile(`${out}/initial.json`,JSON.stringify(initial,null,2));
    assert.ok(initial.world.delivery.sourcePlacements > 25000, 'Exercise a full F route, beyond the short checkpoint');
    assert.ok(initial.world.delivery.activePlacements > 1000, 'Exercise a large scenery unload');
    if(process.env.START_FIRST!=='0') {
        await dialog.getByRole('button',{name:'Play',exact:true}).click();
        await dialog.waitFor({state:'hidden',timeout:30000});
    } else await dialog.getByRole('button', {name: 'Stations', exact: true}).click();
    const stations=process.env.JUMP_STATIONS?.split('|')??['Jay Street - MetroTech','West 4th Street', '179th Street', 'Stillwell Av-Coney Island'];
    for (const name of stations) {
        await openStations();
        const started = Date.now();
        console.log('Jumping to',name);
        // The regression previously blocked inside this click for over 30 seconds.
        try {
            await dialog.getByRole('button', {name: `Jump to ${name}`, exact: true}).click({timeout: 10000});
            await dialog.waitFor({state: 'hidden', timeout: 30000});
        } catch(error) {
            const stalled=await page.evaluate(()=>window.mindthecabDebug.report());
            await writeFile(`${out}/stalled.json`,JSON.stringify(stalled,null,2));
            await page.screenshot({path:`${out}/stalled.png`});
            throw error;
        }
        const jumpMs = Date.now() - started;
        try {
            await page.waitForFunction(() => {
                const delivery = window.mindthecabDebug.report().world.delivery;
                return delivery.ready && delivery.pending.length === 0;
            }, {}, {timeout: 120000});
        } catch(error) {
            const stalled=await page.evaluate(()=>window.mindthecabDebug.report());
            await writeFile(`${out}/stalled.json`,JSON.stringify(stalled,null,2));
            await page.screenshot({path:`${out}/stalled.png`});
            throw error;
        }
        const readyMs=Date.now()-started;
        await writeFile(`${out}/arrival-ready-${results.length+1}.json`,JSON.stringify(await page.evaluate(()=>window.mindthecabDebug.report()),null,2));
        const readyTick=await page.evaluate(()=>window.mindthecabDebug.snapshot().tick);
        try {
            await page.waitForFunction(tick=>{
                const report=window.mindthecabDebug.report();
                return !report.snapshot.paused&&report.snapshot.tick>tick&&report.audio.context==='running'&&!report.audio.deliveryHeld;
            },readyTick,{timeout:30000});
        } catch(error) {
            await writeFile(`${out}/resume-stalled.json`,JSON.stringify(await page.evaluate(()=>window.mindthecabDebug.report()),null,2));
            await page.screenshot({path:`${out}/resume-stalled.png`});throw error;
        }
        const report = await page.evaluate(() => window.mindthecabDebug.report());
        await writeFile(`${out}/arrival-${results.length+1}.json`,JSON.stringify(report,null,2));
        assert.equal(report.snapshot.nextStop.name, name);
        assert.equal(report.snapshot.positionMeters, report.snapshot.nextStop.positionMeters);
        assert.equal(report.snapshot.speedMps, 0);
        assert.equal(report.snapshot.powerNotch, 0);
        assert.ok(report.snapshot.brakeNotch > 0);
        assert.equal(report.snapshot.doorsOpen, true);
        assert.deepEqual(report.world.delivery.failures, {});
        assert.deepEqual(report.errors, []);
        assert.deepEqual(report.audio.errors, []);
        // Prove the menu responds after scenery, simulation and audio resume.
        await openStations();
        await dialog.getByRole('heading', {name: 'Stations', exact: true}).waitFor();
        await page.keyboard.press('Escape');
        await dialog.getByRole('heading', {name: 'Paused', exact: true}).waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({state: 'hidden'});
        results.push({name, jumpMs, readyMs, positionMeters: report.snapshot.positionMeters, activePlacements: report.world.delivery.activePlacements});
        console.log('Verified jump', results.at(-1));
        await page.screenshot({path: `${out}/arrival-${results.length}.png`});
    }
    assert.deepEqual(errors, []);
    await writeFile(`${out}/results.json`, JSON.stringify({service, results, errors}, null, 2));
    console.log(`PASS ${results.length} F station jumps; scenery completion, resumed simulation/audio and menu responsiveness`, results);
} finally {await browser.close();}
