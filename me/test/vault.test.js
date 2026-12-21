import test from 'node:test';
import assert from 'node:assert/strict';
import { appleKeychain, profileStore } from '../source/vault.js';

const profile = { income: 3000, costs: 2000, currency: 'EUR', dollar: 'USD', hours: 160, trips: 5, minutes: 45 };

test('native calls use the stored language without initializing a UI', async () => {
  const { storage, local } = fixture();
  const calls = [];
  const driver = appleKeychain(async ({ action, language }) => {
    calls.push([action, language]);
    return { ok:true, hourly:10, income:3000, costs:2000 };
  }, true);
  local.profile = { ...profile, vault:{ driver:'private', id:'sample' } };
  local.language = 'de';
  const store = profileStore(storage, { private:driver });
  await store.load('shop.example.com');
  local.language = 'cs';
  await store.unlock();
  assert.deepEqual(calls, [['privateRate', 'de'], ['privateRead', 'cs']]);
});

function fixture() {
  const local = { profile, settings: [profile], paused: ['shop.example'] };
  const storage = {
    get: async () => structuredClone(local),
    set: async items => { Object.assign(local, structuredClone(items)); },
  };
  const items = new Map();
  const driver = appleKeychain(async ({ action, id, amounts }) => {
    if (action === 'write') items.set(id, amounts);
    if (action === 'remove') items.delete(id);
    return { ok: true, ...items.get(id) };
  });
  const store = profileStore(storage, { keychain: driver });
  return { local, storage, items, store, driver };
}

test('migration clears both local copies and passes only amounts to the driver', async () => {
  const { local, items, store } = fixture();
  const { revision } = await store.save(profile, {}, 'keychain');
  assert.deepEqual([...items.values()], [{ income: 3000, costs: 2000 }]);
  assert.ok(!('income' in local.profile) && !('costs' in local.profile));
  assert.deepEqual(local.settings, []);
  assert.equal((await store.load('shop.example')), null);
  assert.deepEqual((await store.load()).profile, profile);
  await assert.rejects(store.save(profile, {}, 'local'), /Stale/);
  const updated = { ...profile, income: 3010 };
  const next = await store.save(updated, {}, 'keychain', revision);
  assert.equal(items.size, 1);
  assert.deepEqual((await store.load()).profile, updated);
  await store.save(updated, {}, 'local', next.revision);
  assert.equal(items.size, 0);
  assert.deepEqual(local.profile, updated);
});

test('failed local commit rolls back the new record and preserves the previous one', async () => {
  const { items, storage, store } = fixture();
  const { revision } = await store.save(profile, {}, 'keychain');
  storage.set = async () => { throw Error('Storage unavailable'); };
  await assert.rejects(store.save({ ...profile, income: 3500 }, {}, 'keychain', revision));
  assert.equal(items.size, 1);
  assert.deepEqual((await store.load()).profile, profile);
});

test('verification failure never commits and missing vault data fails closed', async () => {
  const { store, driver, items, local } = fixture();
  const read = driver.read;
  driver.read = async () => ({ income: 1, costs: 0 });
  await assert.rejects(store.save(profile, {}, 'keychain'), /verification/);
  assert.equal(items.size, 0);
  assert.deepEqual(local.profile, profile);
  driver.read = read;
  await store.save(profile, {}, 'keychain');
  items.clear();
  await assert.rejects(store.load());
  assert.equal(await store.load('shop.example'), null);
  assert.equal(local.profile.income, undefined);
});

test('invalid host replies and permission errors are rejected', async () => {
  for (const response of [null, { ok: false }, { ok: true, income: '10', costs: 2 }]) {
    const driver = appleKeychain(async () => response);
    await assert.rejects(driver.read('id'));
  }
});

function privateFixture() {
  const { local, storage, driver } = fixture();
  const calls = [];
  const records = new Map();
  const denied = new Set();
  const privateDriver = appleKeychain(async ({ action, id, amounts, minutes }) => {
    calls.push(action);
    if (denied.has(action)) return { ok: false };
    if (action === 'privateWrite') {
      records.set(id, { amounts, hourly: (amounts.income - amounts.costs) * 60 / minutes });
      return { ok: true, verified: true };
    }
    const item = records.get(id);
    if (!item) return { ok: false };
    if (action === 'privateRead') return { ok: true, ...item.amounts };
    if (action === 'privateRate') return { ok: true, hourly: item.hourly };
    if (action === 'privateRemove') return { ok: records.delete(id) };
    throw Error('Unexpected request');
  }, true);
  const store = profileStore(storage, { private: privateDriver, keychain: driver });
  return { local, storage, store, calls, records, denied };
}

test('Private loads only the rate, including for settings and the popup', async () => {
  const { store, local, calls, records } = privateFixture();
  const { revision } = await store.save(profile, {}, 'private');
  assert.deepEqual(calls, ['privateWrite', 'privateRate']);
  assert.deepEqual(local.settings, []);
  for (const key of ['income', 'costs', 'hourly']) assert.ok(!(key in local.profile));
  calls.length = 0;
  assert.equal(await store.load('shop.example'), null);
  const prefs = await store.load('open.example');
  assert.equal(prefs.plan.hourly, 1000 / 163.75);
  assert.equal(prefs.profile.income, undefined);
  assert.equal(prefs.profile.costs, undefined);
  assert.equal((await store.load()).profile.income, undefined);
  const next = await store.saveAppearance({ mode: 'share' }, revision);
  assert.equal(records.size, 1);
  assert.deepEqual(calls, ['privateRate', 'privateRate']);
  await assert.rejects(store.unlock(revision), /Stale/);
  assert.deepEqual(await store.unlock(next.revision), { income: 3000, costs: 2000 });
  assert.equal(calls.at(-1), 'privateRead');
});

test('Private never falls back to plaintext on cancellation, missing rate or failed verification', async () => {
  const { store, local, records, denied } = privateFixture();
  denied.add('privateWrite');
  await assert.rejects(store.save(profile, {}, 'private'));
  assert.deepEqual(local.profile, profile);
  denied.clear();
  denied.add('privateRate');
  await assert.rejects(store.save(profile, {}, 'private'));
  assert.equal(records.size, 0);
  denied.clear();
  const { revision } = await store.save(profile, {}, 'private');
  const snapshot = structuredClone(local);
  denied.add('privateRead');
  await assert.rejects(store.unlock(revision));
  for (const driver of ['keychain', 'local']) {
    await assert.rejects(store.save(profile, {}, driver, revision));
  }
  denied.add('privateWrite');
  await assert.rejects(store.save({ ...profile, income: 4000 }, {}, 'private', revision));
  denied.add('privateRate');
  await assert.rejects(store.load());
  assert.deepEqual(local, snapshot);
  assert.equal(records.size, 1);
});

test('Private changes replace both entries and a verified downgrade retires them', async () => {
  const { store, local, records, calls } = privateFixture();
  const first = await store.save(profile, {}, 'private');
  const changed = { ...profile, costs: 1500 };
  const second = await store.save(changed, {}, 'private', first.revision);
  assert.equal(records.size, 1);
  assert.ok(!records.has(first.revision));
  assert.equal((await store.load()).plan.hourly, 1500 / 163.75);
  await store.save(changed, {}, 'local', second.revision);
  assert.deepEqual(calls.slice(-2), ['privateRead', 'privateRemove']);
  assert.deepEqual(local.profile, changed);
  assert.equal(records.size, 0);
});
