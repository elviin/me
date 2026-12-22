import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

test('standalone playground runs offline with editable prices and live style changes', async t => {
  await mkdir('test-results', {recursive:true});
  execFileSync(process.execPath, ['scripts/playground.js','--check']);
  const browser = await chromium.launch({ channel:'chromium' });
  t.after(() => browser.close());
  const page = await browser.newPage({ offline:true, viewport:{ width:1250, height:910 } });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    if (request.url().startsWith('http')) errors.push(request.url());
  });
  await page.goto(pathToFileURL(resolve('../docs/ME-playground.html')).href);
  const badge = page.locator('#livePrice [data-me-time]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 8);
  assert.equal(await page.locator('#status').textContent(), 'Offline demo');
  // Sample the M, the transparent diagonal and the E in the embedded artwork.
  const alpha = await page.locator('.brand svg').evaluate(async svg => {
    const image = new Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 580;
    canvas.height = 380;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return [247, 252, 257].map(x => ctx.getImageData(x, 210, 1, 1).data[3]);
  });
  assert.deepEqual(alpha, [255, 0, 255]);
  const original = await badge.boundingBox();
  await page.screenshot({path:'test-results/playground-wide.png', fullPage:true});
  for (const scale of ['thousands','millions','billions','mixed']) {
    await page.locator('#scale').selectOption(scale);
    await page.locator('#rows [data-me-time]').nth(6).waitFor();
    assert.equal(await page.locator('#rows [data-me-time]').count(), 7);
  }
  await page.locator('[name=padding]').fill('200');
  const radius = page.locator('[name=radius]');
  await radius.fill('0');
  assert.equal(await radius.getAttribute('aria-valuetext'), '0 px');
  assert.equal((await badge.boundingBox()).width, original.width + 16);
  await page.locator('[name=mode][value=share]').check();
  await page.getByRole('button', {name:'Narrow card'}).click();
  await page.locator('[name=replacePrice]').check();
  await page.locator('#livePrice [data-me-replace]').waitFor();
  await page.locator('#priceInput').fill('2K reviews');
  await badge.waitFor({state:'detached'});
  await page.getByRole('button', {name:'Load Czech in the preview'}).click();
  await badge.waitFor();
  assert.equal(await page.locator('#lang').inputValue(), 'cs');
  await page.locator('[name=language]').selectOption('cs');
  await badge.click();
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  assert.ok(nodes.some(n => /^5\s*%$/.test(n.name?.value)));
  assert.ok(nodes.some(n => /2\s*500,00\s*CZK ≈ 100,00\s*€/.test(n.name?.value)));
  assert.ok(!nodes.some(n => n.name?.value.includes('ECB')));
  await session.detach();
  await page.keyboard.press('Escape');
  await page.locator('#reset').click();
  assert.equal(await radius.inputValue(), '9');
  assert.equal(await page.locator('#priceInput').inputValue(), '€249.00');
  assert.equal((await badge.boundingBox()).width, original.width);
  await page.locator('#theme').click();
  await page.setViewportSize({width:320,height:740});
  await page.getByText('Shop layouts',{exact:true}).click();
  await page.locator('#rows [data-me-time]').nth(7).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.screenshot({path:'test-results/playground-phone.png',fullPage:true});
  await page.getByText('Edge cases',{exact:true}).click();
  await page.locator('#rows [data-me-time]').nth(4).waitFor();
  assert.equal(await page.locator('#rows [data-me-time]').count(), 5);
  assert.deepEqual(errors, []);
});

test('localhost uses the installed extension while Pages isolates the sample budget', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel:'chromium', args:['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile:{currency:'EUR', dollar:'USD', income:3000, costs:1000, hours:160, trips:0, minutes:0, workdays:20},
    fx:{rows:[], retryAfter:Date.now()+3600000},
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const url = 'http://127.0.0.1:4173/';
  await page.route(url, route => route.fulfill({path:'playground/index.html', contentType:'text/html; charset=utf-8'}));
  await page.goto(url);
  const badge = page.locator('#livePrice [data-me-time]');
  await badge.waitFor();
  assert.ok(await page.locator('#appearance').isHidden());
  await worker.evaluate(() => chrome.storage.local.set({enabled:false}));
  await badge.waitFor({state:'detached'});
  assert.equal(await page.locator('[data-me-time]').count(), 0);

  await worker.evaluate(() => chrome.storage.local.set({enabled:true, appearance:{replace:true}}));
  const pages = 'https://elviin.github.io/me/';
  await page.route(pages, route => route.fulfill({path:'../docs/index.html'}));
  await page.route(pages + 'ME-playground.html', route => route.fulfill({path:'../docs/ME-playground.html'}));
  await page.goto(pages);
  const demo = page.frameLocator('iframe');
  await demo.locator('#livePrice [data-me-time]').waitFor();
  assert.equal(await demo.locator('#status').textContent(), 'Sample data');
  assert.equal(await demo.locator('[data-me-time]').count(), 8);
  assert.equal(await demo.locator('[data-me-replace]').count(), 0);
  await demo.locator('[name=replacePrice]').check();
  await demo.locator('#livePrice [data-me-replace]').waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 0);
});
