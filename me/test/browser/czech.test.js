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
