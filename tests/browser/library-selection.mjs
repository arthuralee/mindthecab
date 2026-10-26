import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const selectionKey = 'mindthecab.library.selection';
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const openMenu = async () => { await page.goto(base); await page.locator('#library-train').waitFor(); };
  await openMenu();
  const catalog = await (await page.request.get(`${base}/content/catalog.json`)).json();
  assert.equal(await page.locator('#library-train').inputValue(), catalog.defaultLaunchId);

  // Exercise a nondefault family, service variant and train configuration.
  await page.locator('[data-family="nyc-f"]').click();
  const variants = await page.locator('#library-variant option').evaluateAll(options => options.map(option => option.value));
  assert.ok(variants.length > 1);
  const routeId = variants.at(-1);
  await page.locator('#library-variant').selectOption(routeId);
  const trains = await page.locator('#library-train option').evaluateAll(options => options.map(option => option.value));
  assert.ok(trains.length > 1);
  const launchId = trains.at(-1);
  await page.locator('#library-train').selectOption(launchId);
  const assertSelection = async target => {
    await target.locator('#library-train').waitFor();
    assert.equal(await target.locator('#library-variant').inputValue(), routeId);
    assert.equal(await target.locator('#library-train').inputValue(), launchId);
    assert.equal(await target.locator('[data-family="nyc-f"]').getAttribute('aria-pressed'), 'true');
  };
  await page.reload();
  await assertSelection(page);
  const reopened = await context.newPage();
  await reopened.goto(base);
  await assertSelection(reopened);
  await reopened.close();

  await page.getByRole('button', {name:'Play', exact:true}).click();
  await page.getByRole('heading', {name:'Start', exact:true}).waitFor({timeout:120000});
  assert.equal(new URL(page.url()).searchParams.get('service'), launchId);
  await page.getByRole('button', {name:'Back to main menu', exact:true}).click();
  await assertSelection(page);
  await page.goBack();
  await page.getByRole('heading', {name:'Start', exact:true}).waitFor({timeout:120000});
  await page.goBack();
  await assertSelection(page);

  await page.evaluate(key => localStorage.setItem(key, 'removed-service'), selectionKey);
  await page.reload();
  await page.locator('#library-train').waitFor();
  assert.equal(await page.locator('#library-train').inputValue(), catalog.defaultLaunchId);

  // Browser privacy policies must not prevent menu use.
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
  });
  await openMenu();
  await page.locator('[data-family="nyc-f"]').click();
  await page.locator('#library-variant').selectOption(routeId);
  await page.locator('#library-train').selectOption(launchId);
  await assertSelection(page);
  assert.deepEqual(errors, []);
  console.log('PASS menu selection survives reload, reopening, player return and browser Back; removed services and blocked storage remain usable');
} finally {
  await browser.close();
}
