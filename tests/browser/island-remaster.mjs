import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const mode = process.env.REVIEW_MODE ?? 'after';
const out = process.env.EVIDENCE_DIR ?? `reference-content/evidence/island-complete/${mode}`;
await mkdir(out,{recursive:true});
const browser = await chromium.launch({headless:true,channel:'chrome'});
let page;const errors=[];
try {
    page = await browser.newPage({viewport:{width:1920,height:1080}});
    const requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
    page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/content/'))requests.push(url.pathname);});
    await page.goto(`${base}/?service=${process.env.REVIEW_LAUNCH??'island-line-remastered-a246-remastered'}`);
    await page.getByRole('button',{name:'Begin service',exact:true}).waitFor({timeout:120000});
    const ready=await page.evaluate(()=>window.mindthecabDebug.report());
    const views=[];
    if(process.env.KEEP_CAB!=='1')await page.evaluate(()=>document.querySelector('#cab-toggle').click());
    for (const distance of (process.env.VIEW_DISTANCES ? process.env.VIEW_DISTANCES.split(',').map(Number) : [350,420,445,470,650,860,890,1100,1210,1300,1400,1420,1600,1940,2080,2200,2270])) {
        await page.evaluate(distance=>{
            const select=document.querySelector('#reference-view');
            if(![...select.options].some(option=>Number(option.value)===distance))select.add(new Option(`${distance}m`,String(distance)));
            select.value=String(distance);select.dispatchEvent(new Event('change',{bubbles:true}));
        },distance);
        await page.waitForFunction(distance=>{const report=window.mindthecabDebug.report();return report.comparisonDistance===distance&&(!report.world.delivery||(report.world.delivery.position===distance&&report.world.delivery.ready&&report.world.delivery.pending.length===0));},distance,{timeout:90000});
        await page.evaluate(()=>{document.querySelectorAll('dialog').forEach(dialog=>dialog.close());document.querySelectorAll('.imported > :not(.viewport)').forEach(el=>el.style.visibility='hidden');});
        const report=await page.evaluate(()=>window.mindthecabDebug.report()); views.push({distance,world:report.world,snapshot:report.snapshot});
        if(mode==='after') {
            assert.ok(report.world.delivery.resident.every(id=>id.startsWith('remastered/')));
            assert.equal(report.world.sharedAssets,0);
            assert.deepEqual(report.world.delivery.errors,{});
            if(report.world.imageTreatment){assert.equal(report.world.imageTreatment.fxaaActive,true);assert.ok(report.world.imageTreatment.sceneryFilterLevels.includes(8));}
        }
        await page.screenshot({path:`${out}/${distance}.png`});
    }
    if(mode==='after') {
        const expected=views.find(view=>view.distance===445).world;
        for(const distance of [445,1300,2200,445]) {
            await page.evaluate(distance=>{const select=document.querySelector('#reference-view');select.value=String(distance);select.dispatchEvent(new Event('change',{bubbles:true}));},distance);
            await page.waitForFunction(distance=>{const r=window.mindthecabDebug.report();return r.world.delivery.position===distance&&r.world.delivery.ready&&!r.world.delivery.pending.length;},distance,{timeout:90000});
        }
        const repeated=await page.evaluate(()=>window.mindthecabDebug.report());
        assert.equal(repeated.world.sceneMeshes,expected.sceneMeshes);
        assert.equal(repeated.world.estimatedTextureDecodedBytes,expected.estimatedTextureDecodedBytes);
        assert.equal(repeated.world.materials,expected.materials);
    }
    await writeFile(`${out}/views.json`,JSON.stringify({browser:browser.version(),ready,views,requests,errors},null,2));
    assert.deepEqual(errors,[]);
    if(mode==='after'&&process.env.UPDATE_PREVIEW==='1'){
        await copyFile(`${out}/445.png`,'public/content/ui/library-island.png');
        await writeFile(`${out}/library-preview.json`,JSON.stringify({source:'Actual remastered source station, no HUD',cabVisible:process.env.KEEP_CAB==='1',buildId:ready.buildId,chainageMeters:445,viewport:{width:1920,height:1080}},null,2));
    }
    if(mode!=='after'||process.env.VIEWS_ONLY==='1'){console.log(`PASS ${mode} fixed viewpoints`);process.exitCode=0;}
    else {
        await page.goto(`${base}/?service=${process.env.REVIEW_LAUNCH??'island-line-remastered-a246-remastered'}`);
        await page.getByRole('button',{name:'Begin service',exact:true}).click({timeout:120000});
        await page.locator('details').evaluate(element=>{element.open=true;});
        await page.locator('#assist').click();
        await page.locator('details').evaluate(element=>{element.open=false;});
        const arrivals=[];
        for(const stop of [445,1420,2270]) {
            await page.waitForFunction(stop=>{const r=window.mindthecabDebug.report();return Math.abs(r.snapshot.positionMeters-stop)<5&&r.snapshot.doorsOpen&&r.world.platformDoors.stations.find(s=>s.stopMeters===stop)?.fraction>.99;},stop,{timeout:240000});
            const report=await page.evaluate(()=>window.mindthecabDebug.report());arrivals.push(report);
            assert.ok(report.world.platformDoors.leaves.length>0);
            assert.ok(report.world.platformDoors.leaves.some(leaf=>Math.hypot(...leaf.position.map((v,i)=>v-leaf.closed[i]))>1));
            assert.equal(report.world.lighting.station,stop===445?'Sheung Wan':stop===1420?'Central':'Admiralty');
            assert.equal(report.world.lighting.ambient,.48);
            assert.ok(report.world.platformDoors.stations.filter(s=>s.stopMeters!==stop).every(s=>s.target===0&&s.fraction===0));
            assert.deepEqual(report.audio.errors,[]);
            await page.screenshot({path:`${out}/arrival-${stop}.png`});
        }
        await page.waitForFunction(()=>window.mindthecabDebug.snapshot().phase==='completed',null,{timeout:60000});
        const completed=await page.evaluate(()=>window.mindthecabDebug.report());
        assert.equal(completed.snapshot.completedStopIds.length,3);
        assert.ok(completed.world.delivery.requested.every(id=>id.startsWith('remastered/')));
        assert.deepEqual(errors,[]);
        await page.screenshot({path:`${out}/completed.png`});
        await page.getByRole('button',{name:'Drive this service again',exact:true}).click();
        await page.getByRole('heading',{name:'Your cab is ready',exact:true}).waitFor();
        const replay=await page.evaluate(()=>window.mindthecabDebug.report());
        assert.equal(replay.snapshot.timeSeconds,0);
        assert.equal(replay.snapshot.completedStopIds.length,0);
        await writeFile(`${out}/journey.json`,JSON.stringify({browser:browser.version(),arrivals,completed,replay,errors},null,2));
        console.log('PASS full remastered service, station lighting, stop-specific moving doors, bounded streaming, audio events and replay');
    }
} catch(error) {
    await writeFile(`${out}/failure.json`,JSON.stringify({error:String(error),errors,body:await page?.locator('body').innerText().catch(()=>null),report:await page?.evaluate(()=>window.mindthecabDebug?.report()).catch(()=>null)},null,2));throw error;
} finally {await browser.close();}
