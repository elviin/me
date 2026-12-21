import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

test('Alza prices without Kč convert from CZK, including VAT, variants and savings', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  await mkdir('test-results', { recursive: true });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile: { currency:'EUR', dollar:'USD', income:3000, costs:2000, hours:160, trips:0, minutes:0, workdays:20 },
    fx: { rows: [{ date:new Date().toISOString().slice(0, 10), base:'EUR', quote:'CZK', rate:25 }], retryAfter:Date.now() + 3600000 },
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const url = 'https://www.alza.cz/siemens-tp511r01-eq500-classic-d12457397.htm';
  const variants = [['Nový','9 999'], ['Rozbalený','9 095'], ['Zánovní','8 695'], ['Použitý','8 395']];
  const body = `<!doctype html><style>
    body { font:16px/1.6 system-ui; margin:24px; color:#272623 }
    .ads-pb__price-value { font-size:26px; font-weight:700 }
    .detailVariants { display:flex; gap:8px; margin-block:16px }
    button { font:inherit; border:1px solid #ccc; padding:10px; border-radius:8px; background:white }
  </style>
  <div data-testid="price-primary">
    <span data-slot="pb-wrapper"><span data-slot="pb-inner">
      <span data-slot="pb-title"><span>&nbsp;</span></span>
      <span data-slot="pb-price-wrapper"><span data-slot="pb-price">
        <span class="ads-pb__price-value">19&nbsp;998,-</span>
      </span></span>
    </span><div data-slot="pb-footer"><div><span class="js-secondary-price">bez DPH&nbsp;16&nbsp;527,-</span></div></div></span>
  </div>
  <div class="detailVariants">${variants.map(([name, amount]) => `
    <button type="button"><div><span><div>${name}<svg width="10" height="10"></svg></div></span>
      <div>S kódem od ${amount.replace(' ', '&nbsp;')},-</div></div><span></span></button>`).join('')}
  </div>
  <div id="service"><span>197,-</span><div><div>Ušetříte 22,-</div></div></div>
  <div>TP511R01</div><div>12457397</div>`;
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  const badges = page.locator('[data-me-time]');
  await badges.nth(7).waitFor();
  assert.equal(await badges.count(), 8);
  assert.equal(await page.locator('button [data-me-time]').count(), 4);
  await page.screenshot({path:'test-results/czech.png', clip:{x:0,y:0,width:1000,height:250}});
  const session = await context.newCDPSession(page);
  await page.locator('.ads-pb__price-value [data-me-time]').click();
  const tree = await session.send('Accessibility.getFullAXTree');
  const conversion = tree.nodes.find(n => n.name?.value.includes('≈'))?.name.value;
  assert.match(conversion, /^CZK\s19,998\.00 ≈ €799\.92$/);
  await page.keyboard.press('Escape');
  await page.locator('button').first().evaluate(el => el.onclick = () => el.setAttribute('aria-pressed','true'));
  await page.locator('button [data-me-time]').first().click();
  assert.equal(await page.locator('button').first().getAttribute('aria-pressed'), 'true');
  await page.locator('.ads-pb__price-value').evaluate(el => { el.firstChild.data = '12 500,-'; });
  const updated = await session.send('Accessibility.getFullAXTree');
  assert.ok(updated.nodes.some(n => n.name?.value.startsWith('10 workdays in work')));
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('[data-me-replace]').nth(7).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /,-/);
  const replaced = await session.send('Accessibility.getFullAXTree');
  for (const label of ['bez DPH', 'S kódem od', 'Ušetříte']) {
    assert.ok(replaced.nodes.some(n => n.name?.value.includes(label)), label);
  }
  await session.detach();
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badges.first().waitFor({ state:'detached' });
  assert.match(await page.locator('body').innerText(), /bez DPH\s16\s527,-/);
});

async function openCzechShop(t, url, body) {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel:'chromium', args:['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile:{currency:'CZK', dollar:'USD', income:30000, costs:20400, hours:160, trips:0, minutes:0, workdays:20},
    fx:{rows:[], retryAfter:Date.now()+3600000},
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  return { page, worker };
}

test('Allegro split prices keep the guarantee icon and price caption', async t => {
  const url = 'https://allegro.cz/produkt/lego-city-60500-dodavka-lego-92b6f3df-b5b0-44d6-9b7f-53f8454b5886?offerId=18168649283';
  const { page, worker } = await openCzechShop(t, url, `<!doctype html>
    <style>#price { display:flex; align-items:center; font: bold 24px system-ui } #caption { margin-right:6px; font-size:16px }</style>
    <div id="price"><img alt="Logo Záruky nejnižší ceny" width="20" height="20"><span id="caption">cena<!-- --> </span><span id="amount">447</span>&nbsp;<span></span><span id="currency">Kč</span></div>
    <div><img alt="Product"><span>SKU</span><span>447</span><span>Kč</span></div>
    <div><span>447</span><img alt="Other product"><span>Kč</span></div>`);
  const badge = page.locator('#currency + [data-me-time]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 1);
  const session = await page.context().newCDPSession(page);
  const shows = async time => (await session.send('Accessibility.getFullAXTree')).nodes.some(
    n => n.name?.value === time + ' in work and travel. Show breakdown');
  assert.ok(await shows('7h 27m'));
  await page.locator('#amount').evaluate(el => { el.textContent = '360'; });
  assert.ok(await shows('6h'));
  await session.detach();
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('#price [data-me-replace]').waitFor();
  for (const selector of ['img', '#caption']) assert.ok(await page.locator('#price ' + selector).isVisible());
  for (const selector of ['#amount', '#currency']) assert.ok(await page.locator(selector).isHidden());
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badge.waitFor({ state:'detached' });
  assert.match(await page.locator('#price').innerText(), /360\s*Kč/);
});

test('Datart displays one badge outside the discount and keeps the coupon instructions', async t => {
  const url = 'https://www.datart.cz/zvlhcovac-vzduchu-rohnson-r-9588-cool-warm-cerny.html';
  const discount = '<div aria-hidden="true" class="discount"><div class="discount-text-container"><span class="discount-price">799&nbsp;Kč</span><span class="discount-text">Koupit s kódem</span></div></div>';
  const { page, worker } = await openCzechShop(t, url, `<!doctype html>
    <section id="offer">${discount}</section>
    <section id="copy">${discount}<span>799&nbsp;Kč</span></section>
    <section style="display:none">${discount}</section>
    <main aria-hidden="true"><span class="price">200 Kč</span></main>`);
  const badge = page.locator('#offer .discount + [data-me-time]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 2);
  assert.equal(await page.locator('#copy .discount + [data-me-time]').count(), 0);
  await badge.click();
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  assert.ok(nodes.some(n => /^CZK\s799\.00$/.test(n.name?.value)));
  await session.detach();
  await page.keyboard.press('Escape');
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('#offer [data-me-replace]').waitFor();
  assert.ok(await page.locator('#offer .discount-price').isHidden());
  assert.ok(await page.locator('#offer .discount-text').isVisible());
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badge.waitFor({ state:'detached' });
  assert.ok(await page.locator('#offer .discount-price').isVisible());
});

test('a listing behind a startup dialog is annotated once after dismissal', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel:'chromium', args:['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile:{currency:'CZK', dollar:'USD', income:50000, costs:20000, hours:160, trips:0, minutes:0, workdays:20},
    fx:{rows:[], retryAfter:Date.now()+3600000},
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const url = 'https://www.sreality.cz/';
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body:`<!doctype html>
    <style>p {display:-webkit-box; -webkit-line-clamp:1; -webkit-box-orient:vertical; overflow:hidden}</style>
    <main aria-hidden="true"><a href="#listing"><div><p>5&nbsp;490&nbsp;000&nbsp;Kč</p></div></a></main>
    <span>50 Kč</span>` }));
  await page.goto(url);
  await page.locator('body > span [data-me-time]').waitFor();
  const listing = page.locator('main [data-me-time]');
  assert.equal(await listing.count(), 0);
  await page.locator('main').evaluate(el => el.removeAttribute('aria-hidden'));
  await listing.waitFor();
  assert.equal(await page.locator('p + [data-me-time]').count(), 1);
  await page.locator('main').evaluate(el => el.setAttribute('aria-hidden', 'false'));
  await listing.click();
  assert.equal(page.url(), url + '#listing');
});
