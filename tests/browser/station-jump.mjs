import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:5173';
const out=process.env.EVIDENCE_DIR??'reference-content/evidence/station-jump';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
 const page=await browser.newPage({viewport:{width:1048,height:733}});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto(`${base}/?service=island-line-full-remastered-a246-remastered`);
 const dialog=page.locator('dialog');
 await dialog.getByRole('heading',{name:'Start',exact:true}).waitFor({timeout:120000});
 await dialog.getByRole('button',{name:'Stations',exact:true}).click();
 await dialog.getByRole('heading',{name:'Stations',exact:true}).waitFor();
 const stationNames=await dialog.locator('[data-station-id]').allTextContents();
 assert.ok(stationNames.includes('Central')&&stationNames.length>3,'Exercise the retained full-service station list');
 await page.screenshot({path:`${out}/station-list.png`});
 const results=[];
 for(const [index,name] of [[stationNames.indexOf('Central'),'Central'],[0,stationNames[0]],[stationNames.length-1,stationNames.at(-1)]]) {
  if(!await dialog.getByRole('heading',{name:'Stations',exact:true}).isVisible()) {
   await page.locator('[data-player="stations"]').click();
   await dialog.getByRole('heading',{name:'Stations',exact:true}).waitFor();
  }
  const held=await page.evaluate(()=>window.mindthecabDebug.snapshot());
  assert.equal(held.paused,true);
  await page.keyboard.press('o'); await page.keyboard.press('d');
  assert.deepEqual(await page.evaluate(()=>window.mindthecabDebug.snapshot()),held,'Driving shortcuts stay isolated in the station list');
  await dialog.getByRole('button',{name:`Jump to ${name}`,exact:true}).click();
  await dialog.waitFor({state:'hidden',timeout:120000});
  const state=await page.evaluate(()=>window.mindthecabDebug.snapshot());
  assert.equal(state.currentStopIndex,index);
  assert.equal(state.completedStopIds.length,index);
  assert.equal(state.nextStop.name,name);
  assert.equal(state.positionMeters,state.nextStop.positionMeters);
  assert.equal(state.speedMps,0); assert.equal(state.powerNotch,0);
  assert.ok(state.brakeNotch>0); assert.equal(state.doorsOpen,true);
  assert.equal(state.phase,index===0?'boarding':'arrived');
  assert.ok(state.timeSeconds>=state.nextStop.arrivalSeconds && state.timeSeconds-state.nextStop.arrivalSeconds<1);
  assert.ok(Math.abs(state.scheduleErrorSeconds)<1e-7);
  assert.equal(await page.locator('#station').innerText(),name);
  assert.equal(await page.locator('#distance').innerText(),'0');
  results.push(state);
  await page.screenshot({path:`${out}/arrival-${index}.png`});
 }
 await page.locator('[data-player="stations"]').click();
 await dialog.getByRole('heading',{name:'Stations',exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await dialog.getByRole('heading',{name:'Paused',exact:true}).waitFor();
 await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 await writeFile(`${out}/results.json`,JSON.stringify({results,errors},null,2));
 console.log('PASS station overlay, shortcut isolation, on-schedule middle/backward/terminal jumps, zero speed, brakes, doors, stop count and Escape/back');
} finally {await browser.close();}
