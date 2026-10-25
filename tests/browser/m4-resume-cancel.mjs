import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const page = await browser.newPage();
await page.addInitScript(() => {
  const original = AudioContext.prototype.resume;
  AudioContext.prototype.resume = async function () {
    window.__resumeEntered = true;
    await new Promise(resolve => { window.__releaseAudio = resolve; });
    if (window.__failAudio) throw new Error('Browser audio start refused');
    return original.call(this);
  };
});
await page.goto(`${process.env.BASE_URL ?? 'http://127.0.0.1:5173'}/?service=island-line-a246`);
await page.getByRole('heading',{name:'Your cab is ready'}).waitFor({timeout:120000});
await page.getByRole('button',{name:'Begin service'}).click();
await page.waitForFunction(()=>window.__resumeEntered);
await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));window.__releaseAudio();});
await page.waitForTimeout(300);
assert.equal(await page.locator('dialog[open]').count(),1);
assert.equal(await page.getByRole('heading',{name:'Your cab is ready'}).isVisible(),true);
await page.evaluate(()=>{window.__resumeEntered=false;window.__failAudio=true;});
await page.getByRole('button',{name:'Begin service'}).click();
await page.waitForFunction(()=>window.__resumeEntered);
await page.evaluate(()=>window.__releaseAudio());
await page.getByText('Sound could not start. Try resuming again.').waitFor();
assert.equal(await page.locator('dialog[open]').count(),1);
await browser.close(); console.log('Delayed/canceled and refused browser audio starts preserve the paused modal.');
