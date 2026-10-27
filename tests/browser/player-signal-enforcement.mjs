import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
  const catalog=await(await page.request.get(base+'/content/catalog.json')).json();
  const service=process.env.SERVICE_ID??catalog.launches.find(l=>l.trainId==='train-r46-2014-8-car-remastered')?.id;assert.ok(service);
  await page.goto(`${base}/?service=${encodeURIComponent(service)}`);
  const dialog = page.locator('dialog');
  const openSettings = async () => {
    await dialog.getByRole('button',{name:'Settings',exact:true}).waitFor({timeout:120000});
    await dialog.getByRole('button',{name:'Settings',exact:true}).click();
    return dialog.getByLabel('Signal enforcement');
  };
  let setting = await openSettings();
  assert.equal(await setting.inputValue(), 'off');
  await setting.selectOption('on');
  await page.reload();
  setting = await openSettings();
  assert.equal(await setting.inputValue(), 'on');
  await setting.selectOption('off');
  await dialog.getByRole('button',{name:'Back',exact:true}).click();
  await dialog.getByRole('button',{name:'Play',exact:true}).click();
  await dialog.waitFor({state:'hidden',timeout:60000});
  await page.keyboard.press('Escape');
  await dialog.getByRole('button',{name:'Restart',exact:true}).click();
  setting = await openSettings();
  assert.equal(await setting.inputValue(), 'off');
  assert.equal(await page.evaluate(() => window.mindthecabDebug.snapshot().emergencyBrake), false);
  assert.deepEqual(errors, []);
  console.log('PASS F Line signal setting defaults off, persists after reload and survives restart');
} finally {
  await browser.close();
}
