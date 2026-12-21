import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

async function openShop(t, body) {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile: { currency:'EUR', dollar:'USD', income:3000, costs:2000, hours:160, trips:0, minutes:0, workdays:20 },
    fx: { rows:[], retryAfter:Date.now() + 3600000 },
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const url = 'https://shop.example/components';
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  return { page, worker, url };
}

const retail = '<div data-testid="ofc-pricing-item-v1-retail-price" aria-hidden="true" class="ofc-pricing-item-v1-retail-price ofc-pricing-item-v1-retail-price--discounted"><!---->19,99 €</div>';

test('a crossed-out list price gets a separate badge outside the discount and strike markup', async t => {
  const { page, worker } = await openShop(t, `<!doctype html>
    <price-panel><template shadowrootmode="open">
      <div aria-hidden="true" class="ofc-pricing-item-v1-strikethrough-price-container">
        <oc-tag-v1><template shadowrootmode="open"><span><slot></slot></span></template>-48 %</oc-tag-v1>
        <span class="ofc-pricing-item-v1-strikethrough-price">UVP&nbsp;<!----><del>22,95 €</del></span>
      </div>
      ${retail}
    </template></price-panel>
    <div aria-hidden="true"><del>€999</del></div>`);
  const listBadge = page.locator('.ofc-pricing-item-v1-strikethrough-price-container + [data-me-time]');
  const price = page.locator('price-panel del');
  await listBadge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 2);
  assert.equal(await page.locator('[aria-hidden=true] [data-me-time]').count(), 0);
  const session = await page.context().newCDPSession(page);
  const times = async () => (await session.send('Accessibility.getFullAXTree')).nodes
    .map(n => n.name?.value).filter(name => name?.endsWith(' in work and travel. Show breakdown'));
  assert.deepEqual(await times(), [
    '3h 40m in work and travel. Show breakdown', '3h 12m in work and travel. Show breakdown',
  ]);
  const previous = await listBadge.elementHandle();
  await price.evaluate(el => { el.firstChild.data = '25,00 €'; });
  await previous.waitForElementState('hidden');
  await listBadge.waitFor();
  assert.equal((await times())[0], '4h in work and travel. Show breakdown');
  await session.detach();
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('[data-me-replace]').first().waitFor();
  assert.equal(await price.isVisible(), false);
  assert.equal(await page.locator('oc-tag-v1').innerText(), '-48 %');
  assert.equal(await page.locator('[data-me-replace]').count(), 2);
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await listBadge.waitFor({state:'detached'});
  assert.equal(await price.innerText(), '25,00 €');
});

test('nested price components show one visible badge and follow changes inside open roots', async t => {
  const fee = '<span class="js_pdp_price__consumer-credit-delayed-payment-price">0,70 €</span>';
  const body = `<!doctype html>
    <div id="retail">${retail}</div><div id="fee">${fee}</div>
    <div id="paired">${retail}<span>19,99 €</span></div>
    <div id="skip">
      <div aria-hidden="true">${retail}</div>
      <span class="price" aria-hidden="true" style="display:none">€30</span>
      <span aria-hidden="true">€40</span>
      <div hidden><price-box></price-box></div>
    </div>
    <a id="book" href="#book-details"><book-card></book-card></a>
    <script>
      const card = document.querySelector('book-card').attachShadow({mode:'open'});
      card.innerHTML = '<book-price></book-price>';
      const root = card.querySelector('book-price').attachShadow({mode:'open'});
      root.innerHTML = '<style>.amount{position:relative}.offscreen{position:absolute;top:0;left:0;width:100%;height:100%;opacity:0;white-space:nowrap;overflow:hidden}</style>' +
        '<div class="amount"><div class="price-format-parts-wrapper">' +
        '<span aria-hidden="true">€</span><span aria-hidden="true">59</span>' +
        '<span aria-hidden="true"> . </span><span aria-hidden="true">24</span></div>' +
        '<span class="offscreen"><!--?lit$009632418$-->€59.24</span></div>';
      document.querySelector('price-box').attachShadow({mode:'open'}).innerHTML = '<p>€40</p>';
    </script>`;
  const { page, worker, url } = await openShop(t, body);
  const badges = page.locator('[data-me-time]');
  const book = page.locator('book-price [data-me-time]');
  await book.waitFor();
  assert.equal(await page.locator('.offscreen + [data-me-time]').count(), 1);
  assert.equal(await page.locator('#skip [data-me-time], [aria-hidden=true] [data-me-time]').count(), 0);
  for (const id of ['retail', 'fee', 'paired']) {
    assert.equal(await page.locator('#' + id + ' [data-me-time]').count(), 1, id);
  }
  assert.equal(await badges.count(), 4);
  await book.click();
  assert.equal(page.url(), url + '#book-details');

  // A Lit text update, a newly inserted web component and a root rerender.
  const previous = await book.elementHandle();
  await page.locator('.offscreen').evaluate(el => { el.lastChild.data = '€100'; });
  await previous.waitForElementState('hidden');
  await book.waitFor();
  await page.evaluate(html => {
    const host = document.createElement('price-card');
    host.attachShadow({mode:'open'}).innerHTML = html;
    document.body.append(host);
  }, retail);
  await page.locator('price-card [data-me-time]').waitFor();
  await page.locator('price-card').evaluate((host, html) => { host.shadowRoot.innerHTML = html; }, fee);
  await page.locator('price-card .js_pdp_price__consumer-credit-delayed-payment-price [data-me-time]').waitFor();
  assert.equal(await badges.count(), 5);
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  const names = nodes.map(n => n.name?.value);
  assert.ok(names.includes('3h 12m in work and travel. Show breakdown'));
  assert.ok(names.includes('7m in work and travel. Show breakdown'));
  await session.detach();

  await page.locator('price-card').evaluate(host => host.remove());
  await page.locator('.offscreen').evaluate(el => { el.lastChild.data = '€59.24'; });
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('book-price [data-me-replace]').waitFor();
  assert.equal(await page.locator('.price-format-parts-wrapper').isVisible(), false);
  assert.equal(await badges.count(), 4);
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await book.waitFor({state:'detached'});
  assert.equal(await badges.count(), 0);
  assert.equal(await page.locator('.price-format-parts-wrapper').isVisible(), true);
});

test('rolling price columns follow the selected digits and ignore non-price counters', async t => {
  function column(symbol) {
    const rows = [...'0123456789'].map(digit => '<div>' + digit + '</div>').join('');
    const content = /\d/.test(symbol)
      ? `<div style="transform:translateY(-${symbol * 100}%)">${rows}</div>`
      : `<div>${symbol}</div>`;
    return '<div aria-hidden="true" style="overflow:hidden">' + content + '</div>';
  }
  const digits = text => [...text].map(column).join('');
  const { page, worker } = await openShop(t, `<!doctype html>
    <style>div {height:18px;line-height:18px} span > div {display:inline-block}</style>
    <section><span id="amount">${digits('20,14€')}</span></section>
    <section><span>${digits('20%')}</span></section>
    <section><span>${digits('12:45')}</span></section>
    <section><span>${digits('123')}</span></section>`);
  const badge = page.locator('#amount + [data-me-time]');
  const first = page.locator('#amount > div > div').first();
  const session = await page.context().newCDPSession(page);
  const select = offset => first.evaluate((el, y) => { el.style.transform = 'translateY(' + y + '%)'; }, offset);
  const check = async time => {
    await badge.waitFor();
    assert.equal(await page.locator('[data-me-time]').count(), 1);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    assert.ok(nodes.some(n => n.name?.value === time + ' in work and travel. Show breakdown'));
  };
  await check('3h 13m');
  await select(-250);
  await badge.waitFor({state:'detached'});
  await select(-300);
  await check('4h 49m');
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('[data-me-replace]').waitFor();
  assert.equal(await page.locator('#amount').isVisible(), false);
  await select(-200);
  await check('3h 13m');
  await session.detach();
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badge.waitFor({state:'detached'});
  assert.equal(await page.locator('#amount').isVisible(), true);
});

test('one range badge covers both endpoints in time and balance modes', async t => {
  const { page, worker, url } = await openShop(t, `<!doctype html>
    <span class="su-styled-text primary bold medium su-item-card__price">EUR 949,99 bis EUR 1.389,99</span>
    <a href="#listing">€25 to €50</a>`);
  const badge = page.locator('.su-item-card__price [data-me-time]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 2);
  const session = await page.context().newCDPSession(page);
  const names = async () => (await session.send('Accessibility.getFullAXTree')).nodes.map(n => n.name?.value);
  assert.ok((await names()).includes('19 workdays – 1 month 8 workdays in work and travel. Show breakdown'));
  await badge.click();
  const details = await names();
  assert.ok(details.includes('€949.99 – €1,389.99'));
  assert.ok(details.includes('95% – 139%'));
  await page.keyboard.press('Escape');
  await page.locator('a [data-me-time]').click();
  assert.equal(page.url(), url + '#listing');
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ mode:'share', replace:true } }));
  await page.locator('.su-item-card__price [data-me-replace]').waitFor();
  assert.ok((await names()).includes('95% – 139% of monthly balance. Show breakdown'));
  await session.detach();
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badge.waitFor({state:'detached'});
  assert.equal(await page.locator('.su-item-card__price').innerText(), 'EUR 949,99 bis EUR 1.389,99');
});
