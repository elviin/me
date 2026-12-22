import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

async function openShop(t, body, currency = 'EUR') {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(currency => chrome.storage.local.set({
    profile: { currency, dollar:'USD', income:3000, costs:2000, hours:160, trips:0, minutes:0, workdays:20 },
    fx: { rows:[], retryAfter:Date.now() + 3600000 },
  }), currency);
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const url = 'https://shop.example/components';
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  return { page, worker, url };
}

test('Infina calculator follows its parent site and updates split monthly payments', async t => {
  const { page, worker } = await openShop(t, '<!doctype html>');
  const calculator = 'https://embed.profin.at/kreditvergleich/infina-immobilienkredit/vergleichen_compact.html';
  const infina = 'https://www.infina.at/immobilienkredit-rechner/';
  const fixture = body => route => route.fulfill({ contentType:'text/html; charset=utf-8', body });
  await page.route(calculator, fixture(`<!doctype html>
    <h4>Ihr Wohnkredit in Höhe von <span class="text-color data-kreditsumme">250.000 €</span> mit 35 Jahren Laufzeit</h4>
    <div><span class="text-center"><span class="data-monatsrate"></span>&nbsp;€</span></div>
    <p>1.106,44</p><p><span>3,625</span>%</p>`));
  await page.route(infina, fixture(`<!doctype html><iframe width="600" height="500" src="${calculator}"></iframe>`));
  await page.goto(infina);
  const frame = page.frame({ url:calculator });
  const total = frame.locator('.data-kreditsumme [data-me-time]');
  const payment = frame.locator('.text-center [data-me-time]');
  await total.waitFor();
  assert.equal(await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    return chrome.tabs.sendMessage(tab.id, 'hostname');
  }), 'www.infina.at');
  const session = await page.context().newCDPSession(frame);
  const checkAmount = async (label, amount, monthly = false) => {
    await label.click();
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const names = nodes.map(n => n.name?.value);
    assert.ok(names.includes(amount), amount);
    assert.equal(names.includes('One year'), monthly);
    await page.keyboard.press('Escape');
  };
  await checkAmount(total, '€250,000.00');
  const rate = frame.locator('.data-monatsrate');
  await rate.evaluate(el => { el.textContent = '1.106,44'; });
  await checkAmount(payment, '€1,106.44', true);
  await rate.evaluate(el => { el.firstChild.data = '999,50'; });
  await checkAmount(payment, '€999.50', true);
  await session.detach();
  assert.equal(await frame.locator('[data-me-time]').count(), 2);
  const update = settings => worker.evaluate(data => chrome.storage.local.set(data), settings);
  for (const host of ['www.infina.at', 'embed.profin.at']) {
    await update({ paused:[host] });
    await payment.waitFor({state:'detached'});
    await update({ paused:[] });
    await payment.waitFor();
  }
  await update({ siteMode:'only', allowed:['embed.profin.at'] });
  await total.waitFor({state:'detached'});
  await update({ allowed:['www.infina.at'], appearance:{replace:true} });
  await frame.locator('.text-center [data-me-replace]').waitFor();
  assert.equal(await rate.isVisible(), false);
  await update({ enabled:false });
  await rate.waitFor();
  assert.equal(await frame.locator('.text-center').innerText(), '999,50\u00a0€');

  // The same calculator embedded on another site must remain untouched.
  await update({ enabled:true, siteMode:'all' });
  await page.route('https://other.example/', fixture(`<!doctype html><iframe src="${calculator}"></iframe><p>€90</p>`));
  await page.goto('https://other.example/');
  await page.locator('p [data-me-time]').waitFor();
  assert.equal(await page.frameLocator('iframe').locator('[data-me-time]').count(), 0);
});

const retail = '<div data-testid="ofc-pricing-item-v1-retail-price" aria-hidden="true" class="ofc-pricing-item-v1-retail-price ofc-pricing-item-v1-retail-price--discounted"><!---->19,99 €</div>';

// Inspect the rendered values inside the closed badge roots, including passive
// link badges. Only the text should carry a line, never the chip or its icon.
async function strikeStates(session) {
  const { documents, strings } = await session.send('DOMSnapshot.captureSnapshot', {
    computedStyles:['text-decoration-line'],
  });
  const { layout, nodes } = documents[0];
  const chips = new Set();
  const states = [];
  for (const [i, node] of layout.nodeIndex.entries()) {
    const line = strings[layout.styles[i][0]];
    if (nodes.attributes[node].some(index => strings[index] === 'chip')) {
      chips.add(node);
      assert.equal(line, 'none');
    } else if (chips.has(nodes.parentIndex[node]) && strings[nodes.nodeName[node]] === 'SPAN') {
      states.push(line === 'line-through');
    }
  }
  return states;
}

test('only former price values are struck, even after a style or badge mode change', async t => {
  const { page, worker } = await openShop(t, `<!doctype html>
    <style>.was { text-decoration:underline line-through }</style>
    <p><s>€120</s> <strong>€90</strong></p>
    <p><a href="#item" class="was"><span>79,</span><sup>99</sup><span> €</span></a></p>
    <p><span class="a-price" data-a-strike="true"><span class="a-offscreen">€80</span><span aria-hidden="true">€80</span></span></p>
    <p><span class="Price__price__abc Price__strikethrough__xyz">€70</span></p>
    <p><span style="text-decoration:underline">€60</span></p>`);
  const session = await page.context().newCDPSession(page);
  await page.locator('[data-me-time]').nth(5).waitFor();
  assert.deepEqual(await strikeStates(session), [true, false, true, true, true, false]);
  await page.locator('a').evaluate(el => el.classList.remove('was'));
  await page.locator('strong').evaluate(el => { el.style.textDecoration = 'line-through'; });
  await page.locator('.a-price').evaluate(el => el.setAttribute('data-a-strike', 'false'));
  const expected = [true, true, false, false, true, false];
  assert.deepEqual(await strikeStates(session), expected);
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true, mode:'share' } }));
  await page.locator('[data-me-replace]').nth(5).waitFor();
  assert.deepEqual(await strikeStates(session), expected);
  await session.detach();
});

test('Amazon variant buttons keep current and former badges outside the clipped control', async t => {
  const { page, worker } = await openShop(t, `<!doctype html>
    <style>.image-swatch-button-with-slots { display:block; width:75px; height:115px; overflow:hidden }
      .a-offscreen,.aok-offscreen { position:absolute; clip-path:inset(100%) }</style>
    <div style="width:80px">
      <button class="image-swatch-button-with-slots">
        <span class="a-button-inner"><span class="a-button-text" aria-hidden="true">
          <span class="swatch-text"><span class="dimension-slot-info show-image-slots">
            <span class="aok-offscreen">€70.28 with 65 percent savings</span>
            <span class="a-price a-text-price apex-pricetopay-value">
              <span class="a-offscreen"></span><span aria-hidden="true">€70.28</span>
            </span>
            <span class="apex-basisprice-feature">
              <span class="a-price a-text-price apex-basisprice-value" data-a-strike="true">
                <span class="a-offscreen">€199.00</span><span aria-hidden="true">€199.00</span>
              </span>
            </span>
            <span class="a-price">€10</span>
          </span></span>
        </span></span>
      </button>
    </div>`);
  const session = await page.context().newCDPSession(page);
  const control = page.locator('button');
  const current = page.locator('button + [data-me-swatch="current"]');
  const former = page.locator('[data-me-swatch="current"] + [data-me-swatch="former"]');
  const basis = page.locator('.apex-basisprice-value');
  async function checkPair() {
    await former.waitFor();
    assert.equal(await page.locator('[data-me-time]').count(), 2);
    assert.equal(await control.locator('[data-me-time]').count(), 0);
    assert.deepEqual(await strikeStates(session), [false, true]);
    const box = await control.boundingBox();
    const first = await current.boundingBox();
    assert.ok(first.y >= box.y + box.height);
    assert.ok((await former.boundingBox()).y >= first.y + first.height);
  }
  await checkPair();
  await control.evaluate(el => el.addEventListener('click', () => el.dataset.selected = 'yes'));
  await control.click();
  assert.equal(await control.getAttribute('data-selected'), 'yes');
  await page.locator('.apex-pricetopay-value [aria-hidden]').evaluate(el => { el.textContent = '€80'; });
  await checkPair();
  await basis.evaluate(el => el.setAttribute('data-a-strike', 'false'));
  await former.waitFor({state:'detached'});
  assert.equal(await page.locator('[data-me-time]').count(), 1);
  await basis.evaluate(el => el.setAttribute('data-a-strike', 'true'));
  await checkPair();
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true, mode:'share' } }));
  await page.locator('[data-me-replace]').nth(1).waitFor();
  await checkPair();
  await session.detach();
});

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
  assert.deepEqual(await strikeStates(session), [true, false]);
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

test('scale words count toward the time estimate and stay with the replaced price', async t => {
  const { page, worker } = await openShop(t, `<!doctype html>
    <ol><li><a href="#store">amazon.de</a> — US$64.6 billion; general marketplace across all categories</li></ol>
    <div><span>$2</span><span>K</span></div>`, 'USD');
  const badge = page.locator('li [data-me-time]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-me-time]').count(), 2);
  const session = await page.context().newCDPSession(page);
  const names = async () => (await session.send('Accessibility.getFullAXTree')).nodes.map(n => n.name?.value || '');
  await badge.click();
  const details = await names();
  assert.ok(details.includes('$64,600,000,000.00'));
  assert.ok(details.includes('5383333 years 4 months in work and travel. Show breakdown'));
  assert.ok(details.includes('2 months in work and travel. Show breakdown'));
  await page.keyboard.press('Escape');
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
  await page.locator('li [data-me-replace]').waitFor();
  const replaced = (await names()).join(' ');
  assert.match(replaced, /; general marketplace across all categories/);
  assert.doesNotMatch(replaced, /billion/);
  await session.detach();
});

test('prices follow the surrounding language independently of the ME language', async t => {
  const { page, worker } = await openShop(t, `<!doctype html><html lang="en">
    <p>€1 billion</p>
    <div lang="de-DE"><p><span>1</span><span>Billion</span><span>€</span></p></div>
    <p lang="cs">2 tis. €</p><p lang="fr">2 mille euros</p>
    <p lang="es">2 mil euros</p><p lang="zh">售价2千欧元起</p><p lang="ar">٢ ألف يورو</p>`);
  const session = await page.context().newCDPSession(page);
  const badges = page.locator('p [data-me-time]');
  for (const lang of ['en', 'de']) {
    if (lang === 'de') {
      const old = await badges.first().elementHandle();
      await worker.evaluate(() => chrome.storage.local.set({ language:'de' }));
      await old.waitForElementState('hidden');
    }
    await badges.nth(6).waitFor();
    assert.equal(await badges.count(), 7);
    const format = new Intl.NumberFormat(lang, { style:'currency', currency:'EUR' });
    for (const [i, amount] of [1e9, 1e12, 2000, 2000, 2000, 2000, 2000].entries()) {
      await badges.nth(i).click();
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      assert.ok(nodes.some(n => n.name?.value === format.format(amount)), lang + ' price ' + i);
      await page.keyboard.press('Escape');
    }
  }
  await session.detach();
});

test('compact charts inside shadow roots keep their dimensions and restore padding', async t => {
  const { page, worker } = await openShop(t, `<!doctype html>
    <price-chart><template shadowrootmode="open">
      <style>.box24Bar {box-sizing:border-box; width:90px; height:45px; padding:12px 0; overflow:hidden; line-height:20px}</style>
      <div class="box24Bar"><span class="box24Label">390 €</span></div>
    </template></price-chart>`);
  const bar = page.locator('.box24Bar');
  const badge = bar.locator('[data-me-compact="bar"]');
  for (const replace of [false, true]) {
    if (replace) await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:true } }));
    await bar.locator(replace ? '[data-me-replace]' : '[data-me-time]').waitFor();
    await page.setViewportSize({ width:replace ? 390 : 760, height:600 });
    const bounds = await bar.boundingBox();
    const label = await badge.boundingBox();
    assert.equal(bounds.width, 90);
    assert.equal(bounds.height, 45);
    assert.ok(label.y + label.height <= bounds.y + bounds.height);
    assert.equal(await bar.evaluate(el => getComputedStyle(el).paddingTop), '0px');
  }
  await worker.evaluate(() => chrome.storage.local.set({ enabled:false }));
  await badge.waitFor({state:'detached'});
  assert.equal(await bar.evaluate(el => getComputedStyle(el).paddingTop), '12px');
  assert.equal(await bar.innerText(), '390 €');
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
