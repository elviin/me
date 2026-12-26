import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { messages } from '../../source/i18n.js';
import { openPackage, policy, sample, shop, zip } from './fixture.js';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const store = 'release/chrome/';

test('Chrome MV3 access is limited to the required sites and storage', () => {
  const dev = json('distribution/manifest.json');
  assert.deepEqual(dev.optional_permissions, ['nativeMessaging']);
  assert.match(readFileSync('distribution/background.js', 'utf8'), /sendNativeMessage/);
  assert.doesNotMatch(readFileSync(store + 'options.html','utf8'), /Keychain|value="private"/);
  const production = json(store + 'manifest.json');
  delete dev.optional_permissions;
  assert.deepEqual(production, { ...dev, minimum_chrome_version:'120' });
  assert.equal(production.manifest_version, 3);
  assert.deepEqual(production.permissions, ['storage']);
  assert.deepEqual(production.host_permissions, ['https://api.frankfurter.dev/*']);
  assert.deepEqual(production.content_scripts, [
    { matches:['https://*/*','http://*/*'], exclude_matches:['https://embed.profin.at/kreditvergleich/*'],
      js:['content_script.js'], run_at:'document_idle' },
    { matches:['https://embed.profin.at/kreditvergleich/*'], all_frames:true,
      js:['content_script.js'], run_at:'document_idle' },
  ]);
  for (const file of ['popup.js','options.js','background.js','content_script.js']) {
    assert.doesNotMatch(readFileSync(store + file, 'utf8'), /sendNativeMessage|nativeMessaging|install:keychain|privateWrite|sourceMappingURL|\beval\(|importScripts\(|\bdebugger\b/);
  }
  for (const [size, file] of Object.entries(production.icons)) {
    const png = readFileSync(store + file);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [+size,+size]);
  }
});

test('ZIP is reproducible with root manifest, attribution and no build artifacts', () => {
  const before = readFileSync(zip);
  const checksum = createHash('sha256').update(before).digest('hex');
  assert.equal(readFileSync(zip + '.sha256','utf8'), checksum + '  ' + basename(zip) + '\n');
  const files = execFileSync('unzip',['-Z1',zip],{encoding:'utf8'}).trim().split('\n');
  assert.equal(files.length, 29);
  assert.ok(files.includes('manifest.json'));
  assert.ok(files.every(f => !/node_modules|\.map$|test|^\.|playground|native|^source\//.test(f)));
  assert.deepEqual(execFileSync('unzip',['-p',zip,'LICENSE']), readFileSync('source/LICENSE'));
  execFileSync(process.execPath,['scripts/build.js','--chrome']);
  execFileSync('python3',['scripts/package.py']);
  assert.deepEqual(readFileSync(zip),before);
});

test('Chrome screenshots, promotional artwork and localized listing match the upload', () => {
  const root = '../store/chrome/';
  const listing = readFileSync(root + 'listing.md','utf8');
  const descriptions = [...listing.matchAll(/```text\n([\s\S]+?)\n```/g)];
  assert.equal(descriptions.length, 7);
  for (const [,copy] of descriptions) assert.ok(copy.trim().length > 0 && copy.length <= 16000);
  for (const lang of Object.keys(messages)) {
    const data = json(store + '_locales/' + (lang === 'zh' ? 'zh_CN' : lang) + '/messages.json');
    assert.ok(listing.includes(data.name.message),lang);
    assert.ok(listing.includes(data.description.message),lang);
    assert.ok(data.description.message.length <= 132 && data.name.message.length <= 75);
  }
  const shots = readdirSync(root + 'screenshots').filter(s => s.endsWith('.png'));
  assert.equal(shots.length,5);
  for (const [file, width, height] of [
    ...shots.map(s => ['screenshots/' + s,1280,800]),
    ['promotional-assets/small.png',440,280],['promotional-assets/marquee.png',1400,560],
  ]) {
    const bytes = readFileSync(root + file);
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20),bytes[24],bytes[25]],[width,height,8,2]);
  }
});

test('fresh ZIP installation, local budget, reviewer page, site controls and persistence', async t => {
  const { context, base, worker, close } = await openPackage();
  t.after(close);
  const settings = await context.newPage();
  await settings.goto(base + '/popup.html');
  await settings.locator('#intro').waitFor();
  const next = context.waitForEvent('page');
  await settings.locator('#open').click();
  const edit = await next;
  await edit.locator('#settings').waitFor();
  assert.equal(await edit.locator('[name=storage]').isVisible(),false);
  assert.equal(await edit.locator('[name=storage] option').count(),1);
  assert.equal(await edit.locator('#policy').getAttribute('href'),policy + '#en');
  const page = await context.newPage();
  await page.goto(shop);
  const badges = page.locator('[data-me-time]');
  assert.equal(await badges.count(),0);
  await edit.bringToFront();
  for (const key of ['income','costs','minutes','trips']) {
    await edit.locator('[name=' + key + ']').fill(String(sample[key]));
  }
  for (const key of ['income','costs']) await edit.locator('[aria-controls=' + key + ']').click();
  assert.equal(await edit.locator('#hourly').textContent(),'€6.25');
  assert.equal(await edit.locator('#balance').textContent(),'€1,000.00');
  const save = () => edit.locator('button[type=submit].primary').click();
  await save();
  await edit.locator('#status').waitFor();
  assert.deepEqual(await worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile),sample);
  await page.bringToFront();
  const ax = await context.newCDPSession(page);
  async function check(selector, value) {
    const badge = page.locator(selector + ' [data-me-time]').first();
    await badge.waitFor();
    await badge.click();
    const { nodes } = await ax.send('Accessibility.getFullAXTree');
    assert.ok(nodes.some(node => node.name?.value === value),value);
    await page.keyboard.press('Escape');
  }
  await check('main','1 workday');
  await check('main','5%');
  await check('#foreign','4h');
  await page.locator('#change').click();
  await check('#dynamic','2 workdays');
  await page.goto(shop + '?view=sale');
  await page.locator('del [data-me-time]').nth(2).waitFor();
  await edit.bringToFront();
  await edit.locator('#mode').selectOption('only');
  await badges.first().waitFor({state:'detached'});
  await edit.locator('#domain').fill('elviin.github.io');
  await edit.locator('#siteForm button').click();
  await badges.first().waitFor();
  await edit.locator('[name=badgeRadius]').fill('2');
  await edit.getByRole('radio',{name:'% of balance'}).check();
  await save();
  await edit.locator('#status').waitFor();
  await edit.reload();
  await edit.locator('#settings').waitFor();
  assert.equal(await edit.locator('#hourly').textContent(),'••••');
  assert.equal(await edit.locator('[name=badgeRadius]').inputValue(),'2');
  assert.equal(await edit.getByRole('radio',{name:'% of balance'}).isChecked(),true);
  assert.equal(await edit.locator('#mode').inputValue(),'only');
});

test('only foreign prices request rates, shared across prices, tabs and the popup', async t => {
  const { context, worker, base, set, close } = await openPackage();
  t.after(close);
  await set({profile:sample});
  await worker.evaluate(async () => {
    await chrome.storage.local.remove('fx');
    const original = self.fetch;
    self.counts = { lookups:0, requests:0 };
    chrome.runtime.onMessage.addListener(message => {
      if (message === 'rates') self.counts.lookups++;
    });
    self.fetch = async (url, options) => {
      if (!String(url).startsWith('https://api.frankfurter.dev/')) return original(url, options);
      self.counts.requests++;
      const rate = await new Promise(resolve => { self.finishRates = resolve; });
      return Response.json([{ date:new Date().toISOString().slice(0,10), base:'EUR', quote:'USD', rate }]);
    };
  });
  const counts = () => worker.evaluate(() => self.counts);
  const page = await context.newPage();
  await context.route('https://prices.example/**', route => route.fulfill({
    contentType:'text/html; charset=utf-8', body:'<main>' + '<p>€50</p>'.repeat(100) + '</main>',
  }));
  await page.goto('https://prices.example/');
  await page.locator('main [data-me-time]').nth(99).waitFor();
  const first = await page.locator('main [data-me-time]').first().elementHandle();
  const popup = await context.newPage();
  await popup.goto(base + '/popup.html');
  await popup.locator('#time').getByText(/workday/).waitFor();
  assert.deepEqual(await counts(), { lookups:0, requests:0 });

  // Hold the response until both tabs have displayed their local prices.
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<p>US$100</p>'.repeat(100)));
  const other = await context.newPage();
  await other.goto('https://prices.example/mixed');
  await other.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<p>US$100</p><div>€25</div>'));
  await other.locator('div [data-me-time]').waitFor();
  await popup.locator('#currency').selectOption('USD');
  for (let i = 0; i < 100 && (await counts()).lookups < 3; i++) await delay(25);
  assert.deepEqual(await counts(), { lookups:3, requests:1 });
  assert.equal(await page.locator('[data-me-time]').count(),100);
  await worker.evaluate(() => self.finishRates(2));
  await page.locator('[data-me-time]').nth(199).waitFor();
  await other.locator('body > p [data-me-time]').waitFor();
  await popup.locator('#rates').getByText(/ECB reference/).waitFor();
  assert.ok(await first.evaluate(el => el.isConnected));
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div>US$50</div>'));
  await page.locator('div [data-me-time]').waitFor();
  assert.deepEqual(await counts(), { lookups:3, requests:1 });

  // A refresh is due but the cached quote is still usable. The popup must
  // show it before the network responds, then adopt the replacement.
  await worker.evaluate(async () => {
    const { fx } = await chrome.storage.local.get('fx');
    await chrome.storage.local.set({ fx:{ ...fx, retryAfter:0 } });
  });
  await popup.reload();
  await popup.locator('#currency').selectOption('USD');
  await popup.locator('#time').getByText('1 workday', {exact:true}).waitFor();
  assert.deepEqual(await counts(), { lookups:4, requests:2 });
  await worker.evaluate(() => self.finishRates(1));
  await popup.locator('#time').getByText('2 workdays', {exact:true}).waitFor();
});

test('legacy budgets load and protected settings fail closed without the helper', async t => {
  const { context, base, set, worker, close } = await openPackage();
  t.after(close);
  const edit = await context.newPage();
  await set({settings:[{income:3000,costs:2000,hours_per_month:160,commuting:0}]});
  await edit.goto(base + '/options.html');
  await edit.locator('#settings').waitFor();
  assert.equal(await edit.locator('#income').inputValue(),'3000');
  // A stale local tab cannot overwrite a protected record, even at the same revision.
  await set({profile:{vault:{driver:'keychain', id:'fixture'}}});
  await edit.locator('button[type=submit].primary').click();
  await edit.locator('#issue').waitFor();
  assert.deepEqual(await worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile),
    {vault:{driver:'keychain',id:'fixture'}});
  for (const driver of ['keychain','private']) {
    const profile = { vault:{driver,id:'fixture'}, hours:160, workdays:20, trips:0, minutes:0, currency:'EUR', dollar:'USD' };
    await set({profile});
    await edit.reload();
    await edit.locator('#unavailable').waitFor();
    assert.equal(await edit.locator('#unavailable p').innerText(),messages.en.storeUnavailable);
    assert.equal(await edit.locator('#settings').isVisible(),false);
    assert.equal(await edit.locator('#retry').isVisible(),false);
    const page = await context.newPage();
    await page.goto(shop);
    assert.equal(await worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile.vault.driver),driver);
    assert.equal(await page.locator('[data-me-time]').count(),0);
    await page.close();
  }
});

test('privacy page renders all seven languages without additional requests or annotations', async t => {
  const { context, set, close } = await openPackage();
  t.after(close);
  await set({profile:sample});
  const page = await context.newPage();
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  await page.goto(policy);
  await page.evaluate(() => document.querySelector('main').insertAdjacentHTML('beforeend','<p>€50</p>'));
  for (const colorScheme of ['light','dark']) {
    await page.emulateMedia({colorScheme});
    await page.setViewportSize({width:colorScheme === 'light' ? 320 : 1280,height:800});
    for (const code of Object.keys(messages)) {
      await page.locator('select').selectOption(code);
      assert.equal(await page.locator('html').getAttribute('dir'),code === 'ar' ? 'rtl' : 'ltr');
      assert.equal(await page.locator('article:visible h1').innerText(),messages[code].policy);
      assert.equal(await page.locator('article:visible h2').count(),6);
      assert.match(await page.locator('article:visible').innerText(),/api\.frankfurter\.dev/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await page.locator('[data-me-time]').count(),0);
    }
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(bg,colorScheme === 'dark' ? 'rgb(28, 24, 22)' : 'rgb(255, 251, 246)');
  }
  assert.deepEqual(requests,[policy]);
});
