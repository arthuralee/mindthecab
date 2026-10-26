import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.locator('#library-train').waitFor();
  const families = await page.locator('[data-family]').evaluateAll(cards => cards.map(card => card.dataset.family));
  const viewports = [1440,1048,901,900,899,844,768,621,620,390].map(width => ({width,height:700}));
  viewports.push({width:900,height:900},{width:621,height:900},{width:844,height:390},{width:390,height:844});
  for (const viewport of viewports) {
    const {width} = viewport;
    await page.setViewportSize(viewport);
    for (const family of families) {
      await page.locator(`[data-family="${family}"]`).click();
      const layout = await page.evaluate(() => {
        const heading = document.querySelector('.library-route-heading').getBoundingClientRect();
        const panel = document.querySelector('.library-service-panel').getBoundingClientRect();
        return {gap:panel.top-heading.bottom,scrollWidth:document.documentElement.scrollWidth};
      });
      assert.ok(Math.abs(layout.gap)<1,`${width}px ${family}: selectors stay directly below the route heading`);
      assert.ok(layout.scrollWidth<=width,`${width}px ${family}: menu fits the window`);
      const train = page.getByRole('combobox',{name:'TRAIN / CONFIGURATION',exact:true});
      const choices = await train.locator('option').evaluateAll(options => options.map(option => option.value));
      assert.ok(choices.length>0);
      await train.selectOption(choices.at(-1));
      assert.equal(await train.inputValue(),choices.at(-1));
      await train.scrollIntoViewIfNeeded();
      const hit = await train.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return rect.width>0 && rect.height>0 && document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===element;
      });
      assert.ok(hit,`${width}px ${family}: train selector is reachable and unobstructed`);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS all route families: train selection, compact briefing placement and no horizontal overflow at 14 desktop/tablet/phone sizes');
} finally {
  await browser.close();
}
