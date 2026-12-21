import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

test('ME leaves its own repository untouched across GitHub navigation and settings changes', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile: { currency:'EUR', dollar:'USD', income:3000, costs:2000, hours:160, trips:0, minutes:0, workdays:20 },
    appearance: { replace:true }, siteMode:'only', allowed:['github.com'],
    fx: { rows:[], retryAfter:Date.now() + 3600000 },
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.route('https://github.com/**', route => route.fulfill({
    contentType:'text/html; charset=utf-8', body:'<!doctype html><article><p>€60</p></article>',
  }));
  const siteSwitchHost = () => worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    return chrome.tabs.sendMessage(tab.id, 'hostname').catch(() => null);
  });
  const badge = page.locator('[data-me-time]');
  await page.goto('https://github.com/elviin/me?tab=readme-ov-file#readme');
  assert.equal(await siteSwitchHost(), null);
  assert.equal(await badge.count(), 0);

  await page.evaluate(() => history.pushState({}, '', '/elviin/me-tools'));
  await page.locator('[data-me-replace]').waitFor();
  assert.equal(await siteSwitchHost(), 'github.com');
  await page.evaluate(() => history.pushState({}, '', '/elviin/me/pull/4'));
  await badge.waitFor({state:'detached'});
  assert.equal(await page.locator('article').innerHTML(), '<p>€60</p>');
  await worker.evaluate(() => chrome.storage.local.set({ appearance:{ replace:false } }));
  await page.evaluate(() => document.querySelector('article').insertAdjacentHTML('beforeend', '<p>€35</p>'));
  assert.equal(await siteSwitchHost(), null);
  assert.equal(await badge.count(), 0);

  await page.goBack();
  await badge.nth(1).waitFor();
  assert.equal(await page.locator('[data-me-original]').count(), 0);
  await page.evaluate(() => history.replaceState({}, '', '/Elviin/ME/releases'));
  await badge.waitFor({state:'detached'});
  assert.equal(await siteSwitchHost(), null);
});
