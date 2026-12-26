import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { messages } from '../../source/i18n.js';

test('Private settings request amounts only after unlock, then clear the form on timeout or tab change', async t => {
  const path = resolve('distribution');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: ['--disable-extensions-except=' + path, '--load-extension=' + path],
  });
  t.after(() => context.close());
  await mkdir('test-results', { recursive: true });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await worker.evaluate(() => chrome.storage.local.set({
    profile: { currency: 'EUR', dollar: 'USD', hours: 160, trips: 0, minutes: 0, workdays: 20,
      vault: { driver: 'private', id: crypto.randomUUID() } },
    revision: crypto.randomUUID(),
    fx: { rows: [], retryAfter: Date.now() + 3600000 },
  }));
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  await page.clock.install();
  await page.addInitScript(() => {
    window.calls = [];
    chrome.runtime.getPlatformInfo = async () => ({ os: 'mac' });
    chrome.permissions.request = async () => true;
    chrome.runtime.sendNativeMessage = async (_, { action }) => {
      window.calls.push(action);
      if (action === 'privateRate') return { ok: true, hourly: 10 };
      if (action === 'privateRead' && window.allow) return { ok: true, income: 3000, costs: 1400 };
      if (action === 'privateWrite' && window.allow) return { ok: true, verified: true };
      if (action === 'privateRemove') return { ok: true };
      return { ok: false };
    };
  });
  await worker.evaluate(() => {
    self.popupCalls = [];
    chrome.runtime.sendNativeMessage = async (_, { action }) => {
      self.popupCalls.push(action);
      return { ok:true, hourly:10 };
    };
  });
  await page.goto(worker.url().replace('background.js', 'popup.html'));
  await page.locator('#controls').waitFor();
  await page.locator('#currency').selectOption('USD');
  await page.getByText(messages.en.noRates, { exact:true }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.calls), ['privateRate']);
  assert.deepEqual(await worker.evaluate(() => self.popupCalls), []);
  await page.goto(worker.url().replace('background.js', 'options.html'));
  await page.locator('#lockPanel').waitFor();
  const income = page.locator('#income');
  const costs = page.locator('#costs');
  async function checkLocked() {
    assert.equal(await income.inputValue(), '');
    assert.equal(await costs.inputValue(), '');
    assert.ok(await income.isDisabled());
    assert.ok(await page.locator('[name=storage]').isDisabled());
    assert.equal(await page.locator('#price').textContent(), '—');
    assert.equal(await page.locator('#balance').textContent(), '••••');
  }
  await checkLocked();
  await page.locator('main').screenshot({ path: 'test-results/locked.png' });
  await page.getByRole('radio', { name: '% of balance' }).check();
  await page.getByRole('button', { name: 'Save badge settings' }).click();
  await page.locator('#status').waitFor();
  assert.deepEqual(await page.evaluate(() => window.calls), ['privateRate']);
  await page.locator('#unlock').click();
  await page.locator('#issue').waitFor();
  await checkLocked();
  await page.evaluate(() => { window.allow = true; });
  await page.getByRole('button', { name: 'Show take-home pay' }).click();
  await page.waitForFunction(() => document.querySelector('#income').value === '3000');
  assert.equal(await costs.evaluate(el => el.parentElement.classList.contains('revealed')), false);
  await page.getByRole('button', { name: 'Show fixed costs' }).click();
  assert.equal(await page.locator('#example').isVisible(), true);
  await income.fill('4200');
  await page.clock.fastForward(30001);
  await checkLocked();
  await page.locator('#unlock').click();
  await page.waitForFunction(() => document.querySelector('#income').value === '3000');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await checkLocked();
  assert.deepEqual(await page.evaluate(() => window.calls), ['privateRate','privateRead','privateRead','privateRead']);
  await page.locator('#unlock').click();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.locator('#status').waitFor();
  await checkLocked();
  assert.deepEqual(await page.evaluate(() => window.calls.slice(-3)), ['privateWrite','privateRate','privateRemove']);
  const profile = await worker.evaluate(async () => (await chrome.storage.local.get('profile')).profile);
  assert.ok(!('income' in profile) && !('costs' in profile));
  assert.equal(profile.vault.driver, 'private');
  await page.locator('#unlock').click();
  await page.waitForFunction(() => document.querySelector('#income').value === '3000');
  // Another settings tab replaces the private budget.
  await worker.evaluate(async () => {
    const { profile } = await chrome.storage.local.get('profile');
    profile.vault.id = crypto.randomUUID();
    profile.hours = 150;
    await chrome.storage.local.set({ profile, revision: profile.vault.id });
  });
  await page.waitForFunction(() => document.querySelector('[name=hours]').value === '150');
  await checkLocked();
});
