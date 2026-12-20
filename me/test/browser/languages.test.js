import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { messages } from '../../source/i18n.js';

test('seven languages update settings, popup and open pages while preserving the budget', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel:'chromium', args:['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  context.setDefaultTimeout(5000);
  await mkdir('test-results', {recursive:true});
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const profile = {currency:'EUR',dollar:'USD',income:3000,costs:2000,hours:160,trips:10,minutes:30,workdays:20};
  await worker.evaluate(profile => chrome.storage.local.set({
    profile, fx:{rows:[{date:new Date().toISOString().slice(0,10),base:'EUR',quote:'CZK',rate:25}],retryAfter:Date.now()+3600000},
  }), profile);
  const settings = await context.newPage();
  const popup = await context.newPage();
  const store = await context.newPage();
  const base = worker.url().replace('background.js','');
  await settings.setViewportSize({width:320,height:800});
  await popup.setViewportSize({width:320,height:600});
  await settings.goto(base + 'options.html');
  await settings.locator('#settings').waitFor();
  await settings.locator('#income').fill('3500');
  await store.route('https://shop.example/', route => route.fulfill({ contentType:'text/html; charset=utf-8', body:
    '<p style="margin:40px">€100</p>' }));
  await store.goto('https://shop.example/');
  const session = await context.newCDPSession(store);
  const selector = settings.locator('#language');
  for (const [code, strings] of Object.entries(messages)) {
    const old = await store.locator('[data-me-time]').elementHandle();
    await selector.selectOption(code);
    await old.waitForElementState('hidden');
    assert.equal(await settings.locator('h1').innerText(), strings.heading);
    assert.equal(await settings.locator('#income').inputValue(), '3500');
    assert.equal(await settings.locator('html').getAttribute('dir'), code === 'ar' ? 'rtl' : 'ltr');
    assert.equal(await settings.evaluate(() => document.documentElement.scrollWidth),320,code);
    await popup.goto(base + 'popup.html');
    await popup.locator('#controls').waitFor();
    assert.equal(await popup.locator('#open').innerText(),strings.edit);
    assert.equal(await popup.evaluate(() => document.documentElement.scrollWidth),320,code);
    await popup.locator('main').screenshot({path:'test-results/popup-' + code + '.png'});
    await store.locator('[data-me-time]').click();
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    assert.ok(nodes.some(n => n.name?.value === strings.ofBalance),code);
    await store.screenshot({path:'test-results/badge-' + code + '.png',clip:{x:0,y:0,width:440,height:365}});
    await store.keyboard.press('Escape');
  }
  await session.detach();
  await settings.setViewportSize({width:1040,height:840});
  await settings.reload();
  await settings.locator('#settings').waitFor();
  assert.equal(await selector.inputValue(),'ar');
  await settings.locator('main').screenshot({path:'test-results/settings-ar.png'});
  assert.deepEqual(await worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile),profile);
});
