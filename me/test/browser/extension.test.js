import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

// The full multi-tab scenario shares one timeout across all its subtests.
test('unpacked extension from first run through a dynamic checkout', { timeout: process.env.CI ? 240000 : 60000 }, async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const base = worker.url().split('/background.js')[0];
  await mkdir('test-results', { recursive: true });
  // Chrome sizes a toolbar action from its contents, unlike a normal tab.
  const inspector = await context.newPage();
  await inspector.goto(base + '/options.html');
  await worker.evaluate(() => chrome.action.openPopup());
  await inspector.waitForFunction(() => {
    const view = chrome.extension.getViews({ type: 'popup' })[0];
    return view?.document.querySelector('#intro')?.hidden === false &&
      view.innerWidth >= 320 && view.document.body.scrollWidth <= view.innerWidth &&
      view.document.querySelector('header').offsetHeight <= 40;
  });
  await inspector.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0].close());
  await inspector.close();
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 320, height: 600 });
  await popup.emulateMedia({ colorScheme: 'dark' });
  await popup.goto(base + '/popup.html');
  await popup.locator('#intro').waitFor();
  assert.equal(await popup.locator('main').evaluate(el => getComputedStyle(el).borderRadius), '16px');
  await popup.locator('main').screenshot({ path: 'test-results/intro.png' });
  const next = context.waitForEvent('page');
  await popup.locator('#open').click();
  const settings = await next;
  await settings.waitForLoadState();
  const store = await context.newPage();
  await store.route('https://shop.example/**', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><style>body{font:18px system-ui;margin:40px}p{margin:18px 0}</style>
      <h2>Weekend essentials</h2>
      <p id="price">€50.00</p><p>14 reviews</p><p>50%</p>
      <p id="monthly">US$12/month</p>
      <p contenteditable>€45</p><textarea>€90</textarea>
      <div itemprop="offers"><meta itemprop="priceCurrency" content="EUR">
        <span itemprop="price"><span>79</span><sup>.99</sup></span>
      </div>
      <p hidden>€50</p><input value="keep me">`,
  }));
  await store.goto('https://shop.example/');
  const count = total => store.waitForFunction(n => document.querySelectorAll('[data-me-time]').length === n, total);
  await count(0);
  // Avoid Chromium throttling the settings controls in a background tab.
  await settings.bringToFront();
  await settings.locator('[name=income]').fill('3000');
  await settings.locator('[name=costs]').fill('3000');
  await settings.locator('#issue').waitFor();
  await settings.locator('[name=costs]').fill('2000');
  await settings.locator('[name=minutes]').fill('30');
  await settings.locator('[name=trips]').fill('10');
  const masked = name => settings.locator('#' + name).evaluate(el => getComputedStyle(el).filter !== 'none');
  const toggle = name => settings.getByRole('button', { name }).click();
  assert.equal(await masked('income'), true);
  assert.equal(await masked('costs'), true);
  const background = settings.locator('[name=badgeColor]');
  const font = settings.locator('[name=badgeFont]');
  const size = settings.locator('[name=badgeSize]');
  const showIcon = settings.getByRole('switch', { name: 'Show app icon' });
  assert.equal(await showIcon.isChecked(), true);
  assert.equal(await size.inputValue(), 'auto');
  await size.selectOption('16');
  assert.equal(await settings.locator('#demo').evaluate(el => getComputedStyle(el).fontSize), '16px');
  const workTime = settings.getByRole('radio', { name: 'Work time' });
  const share = settings.getByRole('radio', { name: '% of balance' });
  assert.equal(await workTime.isChecked(), true);
  await background.selectOption('custom');
  await settings.locator('[name=customColor]').fill('#112233');
  assert.equal(await settings.locator('#demo').evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
  await background.selectOption('#e2d4ff');
  await font.selectOption('georgia');
  const preview = await settings.locator('#demo').evaluate(el => [el.style.backgroundColor, el.style.fontFamily]);
  assert.deepEqual(preview, ['rgb(226, 212, 255)', 'Georgia, serif']);
  assert.equal(await masked('income'), true);
  await settings.locator('h1').click();
  await settings.locator('main').screenshot({ path: 'test-results/private.png' });
  await t.test('dropdowns reserve space for an inset arrow in both themes', async () => {
    for (const colorScheme of ['dark', 'light']) {
      await settings.emulateMedia({ colorScheme });
      const selects = settings.locator('select');
      assert.ok(await selects.evaluateAll(fields => fields.length > 0 && fields.every(field => {
        const style = getComputedStyle(field);
        return style.appearance === 'none' && style.backgroundImage !== 'none' &&
          parseFloat(style.paddingRight) >= parseFloat(style.paddingLeft) + 16;
      })));
      await settings.locator('.appearance').screenshot({ path: 'test-results/dropdowns-' + colorScheme + '.png' });
    }
    await settings.emulateMedia({ forcedColors: 'active' });
    assert.equal(await font.evaluate(el => getComputedStyle(el).appearance), 'auto');
    await settings.emulateMedia({ forcedColors: 'none' });
  });
  await toggle('Show take-home pay');
  assert.equal(await masked('income'), false);
  assert.equal(await masked('costs'), true);
  assert.equal(await settings.locator('#balance').innerText(), '••••');
  assert.equal(await settings.locator('#example').isVisible(), false);
  await toggle('Show fixed costs');
  assert.equal(await masked('costs'), false);
  assert.equal(await settings.locator('#badge').innerText(), '1d 2h');
  await share.check();
  assert.equal(await settings.locator('#badge').innerText(), '6%');
  const replacePrice = settings.getByRole('switch', { name: 'Replace original price' });
  await replacePrice.check();
  assert.equal(await settings.locator('#price').isVisible(), false);
  await replacePrice.uncheck();
  assert.equal(await settings.locator('#price').isVisible(), true);
  await workTime.check();
  assert.equal(await settings.locator('#dayTime').innerText(), '8h 15m');
  await settings.locator('h1').click();
  await settings.locator('main').screenshot({ path: 'test-results/settings.png' });
  await settings.setViewportSize({ width: 320, height: 750 });
  assert.equal(await settings.evaluate(() => document.documentElement.scrollWidth), 320);
  await toggle('Hide take-home pay');
  assert.equal(await masked('income'), true);
  assert.equal(await masked('costs'), false);
  assert.equal(await settings.locator('#hourly').innerText(), '••••');
  await settings.screenshot({ path: 'test-results/phone.png', fullPage: true });
  await worker.evaluate(async () => {
    const rows = [{ date: new Date().toISOString().slice(0, 10), base: 'EUR', quote: 'USD', rate: 1.2 }];
    await chrome.storage.local.set({ fx: { rows, retryAfter: Date.now() + 3600000 } });
  });
  await settings.locator('#settings [type=submit]').click();
  await settings.locator('#status').waitFor();
  assert.equal(await masked('costs'), true);
  await toggle('Show fixed costs');
  await settings.reload();
  await settings.waitForFunction(() => document.querySelector('#costs').value === '2000');
  assert.equal(await background.inputValue(), '#e2d4ff');
  assert.equal(await font.inputValue(), 'georgia');
  assert.equal(await size.inputValue(), '16');
  assert.equal(await masked('income'), true);
  assert.equal(await masked('costs'), true);
  assert.equal(await settings.locator('#income').inputValue(), '3000');
  await toggle('Show take-home pay');
  // Headless tabs stay visible, so simulate the browser's hidden-tab notification.
  await settings.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await settings.getByRole('button', { name: 'Show take-home pay' }).waitFor();
  assert.equal(await masked('income'), true);
  await count(3);
  assert.equal(await store.locator('#price').textContent(), '€50.00');
  const monthly = store.locator('#monthly [data-me-time]');
  const original = await monthly.boundingBox();
  await t.test('changing badge font size resizes badges in open tabs', async () => {
    await size.selectOption('auto');
    await saveMode(workTime);
    await count(3);
    assert.ok((await monthly.boundingBox()).width < original.width);
  });
  const resized = await monthly.boundingBox();
  await t.test('the icon switch updates both previews and open time and percentage badges', async () => {
    const hasIcon = id => settings.locator(id).evaluate(el => getComputedStyle(el, '::before').content !== 'none');
    assert.ok(await hasIcon('#demo'));
    await showIcon.uncheck();
    assert.equal(await hasIcon('#demo'), false);
    assert.equal(await hasIcon('#badge'), false);
    await saveMode(workTime);
    assert.equal(resized.width - (await monthly.boundingBox()).width, 18);
    await settings.reload();
    await showIcon.waitFor();
    assert.equal(await showIcon.isChecked(), false);
    await saveMode(share);
    const textOnly = await monthly.boundingBox();
    await showIcon.check();
    assert.ok(await hasIcon('#demo'));
    await saveMode(share);
    assert.equal((await monthly.boundingBox()).width - textOnly.width, 18);
    await saveMode(workTime);
  });
  await monthly.click();
  assert.deepEqual(await monthly.boundingBox(), resized);
  assert.equal(await monthly.evaluate(node => node === document.activeElement), true);
  await store.screenshot({ path: 'test-results/shop.png' });
  await store.keyboard.press('Escape');
  async function saveMode(radio) {
    const previous = await store.locator('[data-me-time]').first().elementHandle();
    await radio.check();
    await settings.locator('#settings [type=submit]').click();
    await settings.locator('#status').waitFor();
    await previous.waitForElementState('hidden');
  }
  await t.test('padding resizes the preview while dragging and applies to open shops on save', async () => {
    const slider = settings.getByRole('slider', { name: 'Badge padding' });
    const demo = settings.locator('#demo');
    const before = await demo.boundingBox();
    assert.equal(await slider.inputValue(), '100');
    await slider.scrollIntoViewIfNeeded();
    const track = await slider.boundingBox();
    const y = track.y + track.height / 2;
    await settings.mouse.move(track.x + track.width / 2, y);
    await settings.mouse.down();
    await settings.mouse.move(track.x + track.width, y, { steps: 5 });
    const after = await demo.boundingBox();
    assert.equal(after.width - before.width, 16);
    assert.equal(after.height - before.height, 6);
    assert.equal(await settings.locator('#paddingValue').innerText(), '200%');
    await settings.mouse.up();
    assert.equal((await monthly.boundingBox()).width, resized.width);
    await saveMode(workTime);
    assert.equal((await monthly.boundingBox()).width, resized.width + 16);
    await slider.fill('0');
    await saveMode(share);
    await settings.reload();
    await slider.waitFor();
    assert.equal(await slider.inputValue(), '0');
    assert.equal(await demo.evaluate(el => getComputedStyle(el).padding), '0px');
    await slider.fill('100');
    await saveMode(workTime);
  });
  await t.test('corner radius previews immediately and persists on shop badges in both modes', async t => {
    const slider = settings.getByRole('slider', { name: 'Corner radius' });
    const demo = settings.locator('#demo');
    const preview = () => demo.evaluate(el => getComputedStyle(el).borderRadius);
    const session = await context.newCDPSession(store);
    t.after(() => session.detach());
    async function shopRadius() {
      await count(3);
      const { documents, strings } = await session.send('DOMSnapshot.captureSnapshot', {
        computedStyles: ['border-top-left-radius'],
      });
      const { layout, nodes } = documents[0];
      const chip = nodes.attributes.findIndex(attrs => attrs.some(index => strings[index] === 'chip'));
      return strings[layout.styles[layout.nodeIndex.indexOf(chip)][0]];
    }
    assert.equal(await slider.inputValue(), '9');
    assert.equal(await shopRadius(), '9px');
    const before = await demo.boundingBox();
    await slider.fill('0');
    assert.equal(await preview(), '0px');
    assert.equal((await demo.boundingBox()).width, before.width);
    assert.equal(await shopRadius(), '9px');
    await saveMode(workTime);
    assert.equal(await shopRadius(), '0px');
    await settings.reload();
    await slider.waitFor();
    assert.equal(await slider.inputValue(), '0');
    await slider.press('End');
    assert.equal(await slider.getAttribute('aria-valuetext'), '20 px');
    assert.equal(await preview(), '20px');
    await saveMode(share);
    assert.equal(await shopRadius(), '20px');
    await slider.fill('9');
    await saveMode(workTime);
  });
  await t.test('background opacity and text color persist independently in both badge modes', async t => {
    const opacity = settings.getByRole('slider', { name: 'Background opacity' });
    const text = settings.getByRole('combobox', { name: 'Text color' });
    const swatch = settings.getByLabel('Custom text color');
    const session = await context.newCDPSession(store);
    t.after(() => session.detach());
    async function checkColors(alpha) {
      const preview = await settings.locator('#demo').evaluate(el => {
        const style = getComputedStyle(el);
        return [style.backgroundColor, style.color, style.opacity];
      });
      assert.ok(preview[0].endsWith(' / ' + alpha + ')'), preview[0]);
      assert.deepEqual(preview.slice(1), ['rgb(83, 39, 13)', '1']);
      await count(3);
      const { documents, strings } = await session.send('DOMSnapshot.captureSnapshot', {
        computedStyles: ['background-color', 'color', 'opacity'],
      });
      const { layout, nodes } = documents[0];
      const chip = nodes.attributes.findIndex(attrs => attrs.some(index => strings[index] === 'chip'));
      assert.deepEqual(layout.styles[layout.nodeIndex.indexOf(chip)].map(i => strings[i]), preview);
    }
    assert.equal(await opacity.inputValue(), '100');
    assert.equal(await text.inputValue(), 'auto');
    assert.equal(await swatch.isHidden(), true);
    await text.selectOption('custom');
    await swatch.fill('#53270d');
    await opacity.fill('40');
    assert.equal(await settings.locator('#opacityValue').innerText(), '40%');
    await settings.locator('.appearance').screenshot({ path: 'test-results/badge-custom.png' });
    await saveMode(workTime);
    await checkColors(0.4);
    await background.selectOption('auto');
    await opacity.fill('0');
    await saveMode(share);
    await settings.reload();
    await opacity.waitFor();
    assert.equal(await opacity.inputValue(), '0');
    assert.equal(await swatch.inputValue(), '#53270d');
    await checkColors(0);
    await text.selectOption('auto');
    await opacity.fill('100');
    await background.selectOption('#e2d4ff');
    await saveMode(workTime);
    assert.equal(await settings.locator('#demo').evaluate(el => getComputedStyle(el).color), 'rgb(0, 0, 0)');
  });
  await t.test('percentage mode persists, updates open shops and still opens the time breakdown', async t => {
    await saveMode(share);
    await count(3);
    t.after(async () => {
      await saveMode(workTime);
      await count(3);
    });
    assert.equal(await settings.locator('#demo').innerText(), '5%');
    assert.equal(await settings.locator('#example').isVisible(), false);
    await settings.reload();
    await share.waitFor();
    assert.equal(await share.isChecked(), true);
    assert.equal(await masked('income'), true);
    await settings.locator('.appearance').screenshot({ path: 'test-results/balance-settings.png' });
    const session = await context.newCDPSession(store);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const names = nodes.map(n => n.name?.value);
    assert.ok(names.includes('5% of monthly balance. Show breakdown'));
    assert.ok(names.includes('1% of monthly balance per month. Show breakdown'));
    await store.locator('#price [data-me-time]').click();
    const expanded = await session.send('Accessibility.getFullAXTree');
    assert.ok(expanded.nodes.some(n => n.name?.value === '1 workday'));
    assert.ok(expanded.nodes.some(n => n.name?.value === '5%'));
    await store.keyboard.press('Escape');
    await session.detach();
  });
  await t.test('the breakdown scales work and travel using the same workday as the headline', async () => {
    const session = await context.newCDPSession(store);
    const price = store.locator('#price');
    // The test profile has 160 hours of work and 5 hours of travel over 20 days.
    for (const [amount, total, work, travel] of [
      [1377, '1 month 8 workdays', '1 month 7 workdays', '6h 53m'],
      [13000, '1 year 1 month', '1 year 1 month', '7 workdays 7h'],
    ]) {
      await price.evaluate((el, amount) => { el.textContent = '€' + amount; }, amount);
      await price.locator('[data-me-time]').click();
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      const text = nodes.filter(n => n.role.value === 'StaticText').map(n => n.name.value);
      const start = text.indexOf(total);
      assert.deepEqual(text.slice(start, start + 4), [total, '20 workdays per month', work, travel]);
      await store.keyboard.press('Escape');
    }
    await session.detach();
  });
  await t.test('monthly balance divider scales to the price and caps at a full bar in both themes', async () => {
    const session = await context.newCDPSession(store);
    const price = store.locator('#price');
    const badge = price.locator('[data-me-time]');
    for (const [amount, percent] of [[95, 9.5], [1250, 125]]) {
      await price.evaluate((el, amount) => { el.textContent = '€' + amount; }, amount);
      await badge.click();
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      assert.ok(nodes.some(n => n.name?.value === percent + '%'));
      const colors = new Set();
      for (const theme of ['light', 'dark']) {
        await store.emulateMedia({ colorScheme: theme });
        // Inspect the painted geometry inside the closed badge shadow root.
        const { documents, strings } = await session.send('DOMSnapshot.captureSnapshot', {
          computedStyles: ['background-color'],
        });
        const { layout, nodes } = documents[0];
        const bar = nodes.attributes.findIndex(attrs => attrs.some(index => strings[index] === 'balance-bar'));
        const track = layout.nodeIndex.indexOf(bar);
        const fill = layout.nodeIndex.findIndex(index => nodes.parentIndex[index] === bar);
        assert.ok(track >= 0 && fill >= 0);
        const width = layout.bounds[track][2];
        assert.ok(width > 0 && Math.abs(layout.bounds[fill][2] - width * Math.min(percent / 100, 1)) < 1);
        const color = strings[layout.styles[fill][0]];
        assert.notEqual(color, strings[layout.styles[track][0]]);
        colors.add(color);
        if (amount === 95) {
          const [x, y, w, h] = layout.bounds[layout.nodeIndex.indexOf(nodes.parentIndex[bar])];
          await store.screenshot({path:'test-results/ratio-' + theme + '.png', clip:{x:x-10, y:y-10, width:w+20, height:h+20}});
        }
      }
      assert.equal(colors.size, 2);
      await store.keyboard.press('Escape');
    }
    await store.emulateMedia({ colorScheme: 'light' });
    await session.detach();
  });
  await store.evaluate(() => { document.querySelector('#price').firstChild.data = 'Not for sale'; });
  await count(2);
  await store.evaluate(() => { document.querySelector('#price').textContent = '€10'; });
  await count(3);
  await store.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<p>€32</p>'); });
  await count(4);
  await store.bringToFront();
  await popup.reload();
  await popup.locator('#rates').getByText(/ECB reference/).waitFor();
  await popup.locator('#currency').selectOption('USD');
  await popup.locator('#amount').fill('12');
  assert.equal(await popup.locator('#time').innerText(), '1h 39m');
  await popup.locator('#amount').fill('1200');
  assert.equal(await popup.locator('#time').innerText(), '1 month');
  assert.match(await popup.locator('#details').innerText(), /165h/);
  await popup.locator('#amount').fill('100');
  await popup.locator('#currency').selectOption('EUR');
  await popup.locator('header').click();
  await popup.locator('main').screenshot({ path: 'test-results/popup.png' });
  await popup.emulateMedia({ colorScheme: 'light' });
  await popup.locator('main').screenshot({ path: 'test-results/popup-light.png' });
  await store.locator('input').fill('checkout in progress');
  await popup.locator('#enabled').uncheck();
  await count(0);
  assert.equal(await store.locator('input').inputValue(), 'checkout in progress');
  await popup.locator('#enabled').check();
  await count(4);
  await popup.locator('#site').uncheck();
  await count(0);
  await popup.locator('#site').check();
  await count(4);
  await t.test('allowlist and blocklist changes update the open shop and toolbar', async () => {
    await settings.locator('#mode').selectOption('only');
    await count(0);
    await settings.locator('#domain').fill('https://SHOP.example/cart');
    await settings.locator('#siteForm button').click();
    await count(4);
    await settings.getByRole('button', { name: 'Remove shop.example' }).click();
    await count(0);
    await store.bringToFront();
    await popup.reload();
    await popup.locator('#site').waitFor();
    assert.equal(await popup.locator('#site').isChecked(), false);
    await popup.locator('#site').check();
    await count(4);
    await settings.getByRole('button', { name: 'Remove shop.example' }).waitFor();
    await settings.locator('#mode').selectOption('all');
    await settings.locator('#domain').fill('shop.example');
    await settings.locator('#siteForm button').click();
    await count(0);
    await settings.getByRole('button', { name: 'Remove shop.example' }).click();
    await count(4);
  });
  const rateBadge = await monthly.elementHandle();
  await worker.evaluate(async () => {
    const { fx } = await chrome.storage.local.get('fx');
    await chrome.storage.local.set({ fx: { ...fx, retryAfter: Date.now() + 7200000 } });
  });
  await store.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await rateBadge.evaluate(el => el.isConnected));
  await worker.evaluate(() => chrome.storage.local.set({ fx: { rows: [], retryAfter: Date.now() + 3600000 } }));
  await count(3);
  assert.equal(await monthly.count(), 0);

  await t.test('Amazon places one badge beside each visible price and outside clipped option buttons', async () => {
    const body = `
      <span class="aok-offscreen">€1,019.00 with 7 percent savings</span>
      <span class="a-price priceToPay"><span class="a-offscreen"> </span><span aria-hidden="true"><span>€</span><span id="whole">1,019.</span><span>00</span></span></span>
      <span class="apex-basisprice-feature">
        <span class="aok-offscreen">RRP: €1,099.00</span>
        <span aria-hidden="true" class="basisPrice"><span class="a-price">
          <span class="a-offscreen">€1,099.00</span><span aria-hidden="true">€1,099.00</span>
        </span></span>
      </span>
      <span class="image-swatch-button-with-slots">
        <span aria-hidden="true"><span class="a-price apex-pricetopay-value"><span class="a-offscreen"></span><span aria-hidden="true">€1,019.00</span></span></span>
      </span>
      <span aria-hidden="true"><span class="a-price">€45</span></span>
    `;
    const product = 'https://shop.example/amazon';
    await store.route(product, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await store.goto(product);
    await count(3);
    for (const selector of ['.priceToPay', '.apex-basisprice-feature', '.image-swatch-button-with-slots']) {
      assert.equal(await store.locator(selector + ' + [data-me-time]').isVisible(), true);
    }
    assert.equal(await store.locator('.aok-offscreen [data-me-time]').count(), 0);
    await store.locator('#whole').evaluate(el => { el.textContent = 'Unavailable'; });
    await count(2);
    await store.locator('#whole').evaluate(el => { el.textContent = '1,029.'; });
    await count(3);
  });

  await t.test('a visible payment label referenced by a submit button gets one badge outside the control', async () => {
    const url = 'https://shop.example/payment';
    const body = `<!doctype html>
      <style>
        .a-button { display:inline-block; border:2px solid #1766a8; border-radius:8px; overflow:hidden }
        .a-button-inner { display:block; position:relative; padding:8px; font:14px/20px system-ui }
        .a-button-inner input { position:absolute; inset:0; width:100%; height:100%; opacity:0 }
      </style>
      <span class="a-button"><span class="a-button-inner">
        <input type="submit" aria-labelledby="ipt-cx-swatch-pay-in-full-0-announce">
        <span class="a-button-text" id="ipt-cx-swatch-pay-in-full-0-announce" aria-hidden="true">
          <div class="ipt-cx-swatch-container">
            <div class="ipt-cx-swatch-price-container"><span class="ipt-cx-swatch-price">€1,534.63</span></div>
            <div class="ipt-cx-swatch-label-container"><span>Pay in full</span></div>
          </div>
        </span>
      </span></span>
      <div><input type="submit" aria-labelledby="elsewhere"><span id="copy" aria-hidden="true">€1,534.63</span></div>`;
    await store.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
    await store.goto(url);
    const badge = store.locator('.a-button + [data-me-time]');
    await badge.waitFor();
    assert.equal(await store.locator('[data-me-time]').count(), 1);
    const button = store.getByRole('button', { name: '€1,534.63 Pay in full', exact: true });
    await button.click({ trial:true });
    assert.ok((await badge.boundingBox()).y >= await button.evaluate(el => el.getBoundingClientRect().bottom));
    const previous = await badge.elementHandle();
    await store.locator('.ipt-cx-swatch-price').evaluate(el => { el.firstChild.data = '€50'; });
    await previous.waitForElementState('hidden');
    await badge.waitFor();
    assert.equal(await store.locator('[data-me-time]').count(), 1);
    assert.equal(await store.getByRole('button', { name:'€50 Pay in full', exact:true }).count(), 1);
    await store.screenshot({path:'test-results/payment.png',clip:{x:0,y:0,width:240,height:130}});
  });

  await t.test('Amazon Stores keeps split cents and updates the badge when a variant changes', async () => {
    const url = 'https://shop.example/store';
    const body = `<!doctype html>
      <span class="Price__price__abc ProductGridItem__buyPrice__xyz">
        <span><span>€</span><span>23</span><span style="display:none">.</span><span id="cents">95</span></span>
      </span>
      <div style="display:flex;height:16px">
        <span class="Price__price__abc Price__strikethrough__xyz"><span>Strike through - RRP:</span><span>60</span><span>,</span><span>00</span><span> €</span></span>
      </div>`;
    await store.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await store.goto(url);
    await count(2);
    assert.equal(await store.locator('.Price__price__abc + [data-me-time]').count(), 2);
    assert.ok((await store.locator('[data-me-compact="reference"]').boundingBox()).height <= 16);
    // The accessible name includes the computed time inside the closed shadow root.
    const session = await context.newCDPSession(store);
    async function checkTime(time) {
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      assert.ok(nodes.some(node => node.name?.value === time + ' in work and travel. Show breakdown'));
    }
    await checkTime('3h 57m');
    await store.locator('#cents').evaluate(el => { el.firstChild.data = '00'; });
    await count(2);
    await checkTime('3h 48m');
    await session.detach();
  });

  await t.test('unfamiliar price markup keeps cents, ignores ratings and follows individual edits', async () => {
    const url = 'https://shop.example/fragments';
    const body = `<!doctype html>
      <style>
        body { font:16px/1.5 system-ui }
        .offer { display:flex; align-items:center; gap:8px }
        .offer strong { font-size:32px; color:#d22521 }
        .sr { position:absolute; width:1px; height:1px; overflow:hidden; white-space:nowrap; clip-path:inset(50%) }
        .card { display:block; width:198px; padding:12px; color:#333; text-decoration:none }
        .card b { color:#e65c00; font-size:20px }
      </style>
      <div class="offer"><strong>198,00<span id="symbol"> €</span></strong>
        <div>UVP: <span id="rrp"><span>249</span><span>,</span><span id="fraction">00</span><span> €</span></span></div>
        <span>20 % Rabatt</span></div>
      <a class="card" href="#item">AirPods Pro 3<div>Note Ø 1,4 · ★★★★ 10</div>
        <div>ab <b>198,00&nbsp;€</b></div></a>
      <div id="comparison">
        <a href="#seller">\n             199,00&nbsp;€</a>
        <div></div><div><a href="#seller"><div>199,00&nbsp;€ inkl. Versand</div></a></div>
      </div>
      <div id="branded"><div><span aria-hidden="true">199,</span><div><span aria-hidden="true">–</span></div>
        <span aria-hidden="true">&nbsp;€</span></div><span class="sr">199,00€</span></div>
      <div id="sup">€19</div>
      <div id="delayed"><b>89,95</b></div>
      <section id="unrelated">
        <div><span>4.5</span><span>108</span><span>€</span></div>
        <div><a href="#">198</a><a href="#">€</a></div>
        <div><span>SKU</span><span>99</span><span>€</span></div>
        <div><span>10</span><span>–</span><span>20</span><span>€</span></div>
        <div><span>55</span><span hidden>€</span></div>
      </section>`;
    await store.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await store.goto(url);
    await count(7);
    assert.equal(await store.locator('.offer [data-me-time]').count(), 2);
    assert.equal(await store.locator('#comparison a [data-me-time]').count(), 2);
    assert.equal(await store.locator('#unrelated [data-me-time]').count(), 0);
    assert.equal(await store.locator('.sr + [data-me-time]').isVisible(), true);
    assert.equal(await store.locator('.card [data-me-time]').count(), 1);
    const session = await context.newCDPSession(store);
    async function shows(time) {
      const { nodes } = await session.send('Accessibility.getFullAXTree');
      return nodes.some(n => n.name?.value === time + ' in work and travel. Show breakdown');
    }
    assert.ok(await shows('3h 8m'));
    await store.locator('#sup').evaluate(el => el.insertAdjacentHTML('beforeend', '<sup>95</sup>'));
    await count(7);
    assert.ok(await shows('3h 18m')); // €19.95, including raised cents
    assert.equal(await shows('3h 8m'), false);
    for (const attr of ['hidden', 'aria-hidden']) {
      const cents = store.locator('#sup sup');
      await cents.evaluate((el, name) => el.setAttribute(name, 'true'), attr);
      assert.ok(await shows('3h 8m'));
      assert.equal(await shows('3h 18m'), false);
      await cents.evaluate((el, name) => el.removeAttribute(name), attr);
      assert.ok(await shows('3h 18m'));
      assert.equal(await shows('3h 8m'), false);
      await count(7);
    }
    await store.locator('#fraction').evaluate(el => { el.textContent = '95'; });
    await count(7);
    await store.locator('#symbol').evaluate(el => { el.firstChild.data = ' XYZ'; });
    await count(6);
    await store.locator('#symbol').evaluate(el => { el.firstChild.data = ' €'; });
    await count(7);
    await store.locator('#delayed').evaluate(el => el.insertAdjacentHTML('beforeend', '<span>€</span>'));
    await count(8);
    await store.locator('#sup sup').evaluate(el => { el.firstChild.data = '00'; });
    await count(8);
    assert.ok(await shows('3h 8m'));
    assert.equal(await shows('3h 18m'), false);
    await session.detach();
    await store.locator('.card [data-me-time]').click();
    assert.equal(store.url(), url + '#item');
  });

  await t.test('CHECK24 bars keep labels inside the chart and restore the original padding', async () => {
    const url = 'https://shop.example/insurance';
    const body = `<!doctype html>
      <style>
        .box24Bar {box-sizing:border-box; width:82px; height:45px; padding:12px 0 12px 10px; overflow:hidden; line-height:20px}
        .box24Label {display:block; width:100px}
      </style>
      <div class="box24Bar"><span class="box24Label">390 €</span></div>
      <div class="box24Bar" style="width:228px"><span class="box24Label">1079 €</span></div>`;
    await store.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await store.goto(url);
    await count(2);
    const bars = store.locator('.box24Bar');
    assert.ok(await bars.evaluateAll(items => items.every(bar => {
      const bounds = bar.getBoundingClientRect();
      const label = bar.querySelector('[data-me-time]').getBoundingClientRect();
      return label.top >= bounds.top && label.bottom <= bounds.bottom;
    })));
    await popup.locator('#enabled').uncheck();
    await count(0);
    assert.equal(await bars.first().evaluate(el => getComputedStyle(el).paddingTop), '12px');
    await popup.locator('#enabled').check();
    await count(2);
  });

  await t.test('narrow shopping cards keep the price, badge and seller visible', async () => {
    const url = 'https://shop.example/search';
    const body = `<!doctype html>
      <style>
        body { display:flex; gap:8px; background:#202124; color:#e8eaed; font:14px/20px Arial }
        a { display:block; width:112px; padding:8px; overflow:hidden; color:inherit;
            border:1px solid #444; border-radius:8px; text-decoration:none }
        .price { overflow:hidden; font-weight:bold }
        .single { white-space:nowrap; text-overflow:ellipsis }
        .clamp { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:1 }
      </style>
      <a href="#first">iPhone 17<div class="price single">858,00 €</div><div>Back Market</div></a>
      <a href="#second">iPhone 17<div class="price clamp"><b>1.019,00&nbsp;€</b></div><div>Amazon.de</div></a>
      <a href="#third">iPhone 17<div class="price single"><span>797</span><span>,99</span><span> €</span></div><div>refurbed.de</div></a>
      <a href="#fourth">iPhone 17<div class="price single">945,90 €</div><div>Geizhals</div></a>`;
    await store.route(url, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    await store.goto(url);
    await count(4);
    await store.screenshot({ path: 'test-results/shopping-cards.png', clip: { x: 0, y: 0, width: 564, height: 150 } });
    const visible = await store.locator('a').evaluateAll(cards => cards.every(card => {
      const price = card.querySelector('.price');
      const label = card.querySelector('[data-me-time]').getBoundingClientRect();
      const bounds = card.getBoundingClientRect();
      return price.scrollWidth <= price.clientWidth && label.width > 0 && label.height > 0 &&
        label.left >= bounds.left && label.right <= bounds.right &&
        label.top >= price.getBoundingClientRect().bottom && label.bottom <= card.lastElementChild.getBoundingClientRect().top;
    }));
    assert.ok(visible, 'each label fits between the complete price and the seller');
    await saveMode(share);
    await count(4);
    await store.screenshot({ path: 'test-results/balance-cards.png', clip: { x: 0, y: 0, width: 560, height: 122 } });
    assert.ok(await store.locator('a').evaluateAll(cards => cards.every(card =>
      card.scrollWidth <= card.clientWidth && card.querySelector('[data-me-time]').clientHeight < 28)));
    await store.locator('.price').first().evaluate(el => { el.textContent = '899,00 €'; });
    await count(4);
    await store.locator('a').first().locator('[data-me-time]').click();
    assert.equal(store.url(), url + '#first');
    await popup.locator('#enabled').uncheck();
    await count(0);
    assert.equal(await store.locator('.price').first().textContent(), '899,00 €');
  });
});
