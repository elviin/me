import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

test('narrow cards grow vertically and replacement mode preserves original offers', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  await mkdir('test-results', { recursive: true });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await worker.evaluate(() => chrome.storage.local.set({
    profile: { currency: 'EUR', dollar: 'USD', income: 3000, costs: 1300, hours: 160, trips: 0, minutes: 0, workdays: 20 },
    appearance: { color: '#ffe19c' },
    fx: { rows: [], retryAfter: Date.now() + 3600000 },
  }));
  const url = 'https://shop.example/variants';
  const body = `<!doctype html><style>
    body { font:14px/20px system-ui; margin:15px }
    section { display:flex; gap:8px; overflow-x:auto; width:350px }
    a { color:#333; text-decoration:none }
    section a { flex:none; width:94px; height:60px; padding:8px; overflow:hidden; border:1px solid #ccc; border-radius:5px }
    b { color:#e65c00; font-size:16px; white-space:nowrap; display:block }
    .row {display:flex}
  </style>
  <p>12 Varianten ab 439,90 €</p>
  <section>
    <a href="#first">Variant A<div>ab</div><b>469,00 €</b></a>
    <a href="#second">Variant B<div>ab</div><b class="row"><span>539,00 €</span></b></a>
    <a href="#third">Variant C<div>ab</div><b>524,90<span> €</span></b></a>
  </section>
  <p id="shipping">199,00 € inkl. Versand</p>
  <span class="a-price"><span class="a-offscreen">€200.00</span><span aria-hidden="true">€200.00</span></span>
  <div id="branded"><div><span aria-hidden="true">199,</span><div><span aria-hidden="true">–</span></div>
    <span aria-hidden="true">&nbsp;€</span></div><span style="display:block;width:1px;overflow:hidden;white-space:nowrap">199,00€</span></div>`;
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  const count = total => page.waitForFunction(n => document.querySelectorAll('[data-me-time]').length === n, total);
  await count(7);
  await page.waitForFunction(() => [...document.querySelectorAll('section a')].every(card => {
    const badge = card.querySelector('[data-me-time]').getBoundingClientRect();
    const box = card.getBoundingClientRect();
    return badge.width > 0 && badge.height > 0 && badge.right <= box.right && badge.bottom <= box.bottom && box.width === 112;
  }));
  const screenshot = async name => {
    const { y, height } = await page.locator('section').boundingBox();
    await page.screenshot({path:'test-results/' + name + '.png',clip:{x:0,y:0,width:385,height:y + height + 12}});
  };
  await screenshot('cards-grown');
  await worker.evaluate(() => chrome.storage.local.set({ appearance: { color:'#ffe19c', size:'18', padding:200 } }));
  await page.waitForFunction(() => [...document.querySelectorAll('section a')].every(card => {
    const badge = card.querySelector('[data-me-time]')?.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    return badge?.height >= 29 && badge.right <= box.right && badge.bottom <= box.bottom && card.scrollWidth <= card.clientWidth;
  }));
  await screenshot('cards-large');
  await worker.evaluate(() => chrome.storage.local.set({ appearance: { color:'#ffe19c', replace:true } }));
  await page.waitForSelector('[data-me-replace]');
  await count(7);
  assert.equal(await page.locator('section [data-me-replace]').count(), 3);
  assert.doesNotMatch(await page.locator('body').innerText(), /€/);
  assert.equal(await page.locator('.a-price').isVisible(), false);
  assert.equal(await page.locator('section a').first().evaluate(el => el.offsetHeight), 78);
  await screenshot('cards-replaced');
  const session = await context.newCDPSession(page);
  const tree = await session.send('Accessibility.getFullAXTree');
  for (const word of ['Varianten', 'Versand']) assert.ok(tree.nodes.some(n => n.name?.value.includes(word)));
  await session.detach();
  await page.locator('section a [data-me-time]').first().click();
  assert.equal(page.url(), url + '#first');
  await page.locator('#shipping [data-me-original]').evaluate(el => { el.firstChild.data = '99,00 € inkl. Versand'; });
  await count(7);
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await count(0);
  assert.equal(await page.locator('[data-me-original],[data-me-grow],[data-me-wrap]').count(), 0);
  assert.equal(await page.locator('#shipping').innerText(), '99,00 € inkl. Versand');
  assert.equal(await page.locator('section b').first().innerText(), '469,00 €');
  assert.equal(await page.locator('.a-price').isVisible(), true);
  assert.equal(await page.locator('#branded > div').isVisible(), true);
});
