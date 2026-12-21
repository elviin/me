import test from 'node:test';
import assert from 'node:assert/strict';
import { endpoint, latestRates, parseRates, rateUpdate } from '../source/rates.js';

const now = Date.parse('2026-03-16T12:00Z');
const usd = { base: 'EUR', quote: 'USD', date: '2026-03-13', rate: 1.2 };
const snapshot = { date: usd.date, rates: { USD: 1.2, EUR: 1 } };
const hour = 3600000;

test('only changed public quotes or dates trigger tab updates, independent of retry times', () => {
  const czk = { ...usd, quote:'CZK', rate:25 };
  const oldValue = { rows:[usd, czk], retryAfter:now };
  const update = rows => rateUpdate({ oldValue, newValue:{ rows, retryAfter:now + hour } }, now);
  assert.equal(update(oldValue.rows), null);
  assert.equal(update([czk, usd]), null);
  assert.equal(rateUpdate({ newValue:{ rows:[], retryAfter:now + hour } }, now), null);
  assert.deepEqual(update([usd]), { type:'ratesChanged', snapshot });
  assert.equal(update([czk, { ...usd, rate:1.1 }]).snapshot.rates.USD, 1.1);
  assert.equal(update(oldValue.rows.map(row => ({ ...row, date:'2026-03-16' }))).snapshot.date, '2026-03-16');
  assert.deepEqual(update([]), { type:'ratesChanged', snapshot:null });
});

test('rejects invalid, mixed-date, future, stale and nonpositive quotes', () => {
  for (const bad of [null, [], [usd, usd], [{ ...usd, rate: 0 }], [{ ...usd, rate: '1' }],
    [{ ...usd, base: 'GBP' }], [{ ...usd, date: '2026-03-17' }], [{ ...usd, date: '2026-03-01' }],
    [usd, { ...usd, quote: 'CZK', date: '2026-03-12' }]]) assert.equal(parseRates(bad, now), null);
  assert.deepEqual(parseRates([usd], now), snapshot);
});

test('caches a public table, backs off after failure and expires offline rates', async () => {
  const data = {};
  const storage = { get: async () => data, set: async values => Object.assign(data, values) };
  const requests = [];
  const request = async (url, options) => {
    requests.push({ url, options });
    if (requests.length > 1) throw Error('offline');
    return Response.json([usd]);
  };
  assert.deepEqual(await latestRates(storage, request, now), snapshot);
  assert.equal(requests[0].url, endpoint);
  assert.equal(requests[0].options.credentials, 'omit');
  assert.deepEqual(await latestRates(storage, request, now + hour), snapshot);
  assert.equal(requests.length, 1);
  assert.deepEqual(await latestRates(storage, request, now + 6 * hour), snapshot);
  assert.deepEqual(await latestRates(storage, request, now + 6.5 * hour), snapshot);
  assert.equal(requests.length, 2);
  assert.equal(await latestRates(storage, request, now + 120 * hour), null);
});
