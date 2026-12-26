import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeText, budget, createEstimator, estimate, duration, effort, monthlyShare, readPreferences } from '../source/model.js';

const profile = { income: 3000, costs: 2000, hours: 160, trips: 20, minutes: 60, currency: 'EUR', dollar: 'USD' };
const plan = budget(profile);
const fx = { date: '2026-03-10', rates: { EUR: 1, USD: 1.25, CZK: 25 } };

test('local prices skip rates and a foreign pair is calculated once per table', () => {
  let reads = 0;
  const rates = { EUR:1, get USD() { reads++; return 1.25; } };
  const convert = createEstimator(plan, { date:fx.date, rates });
  assert.equal(convert({ amount:10, currency:'EUR' }).amount, 10);
  assert.equal(reads, 0);
  for (let amount = 1; amount <= 100; amount++) {
    const upper = { amount:amount + 1, currency:'USD' };
    assert.equal(convert({ amount, currency:'USD', upper }).upper.amount, (amount + 1) * 0.8);
  }
  assert.equal(reads, 1);
  const next = createEstimator(plan, { date:fx.date, rates:{ EUR:1, USD:2 } });
  assert.equal(next({ amount:10, currency:'USD' }).amount, 5);
});

test('only money left after fixed costs pays for a purchase', () => {
  const value = estimate({ amount: 100, currency: 'EUR' }, plan);
  assert.equal(value.minutes, 1080);
  assert.equal(value.minutes * plan.workShare, 960);
  assert.equal(value.date, null);
});

test('badges show one metric and use the same converted share as the breakdown', () => {
  const { minutes } = estimate({ amount: 62.5, currency: 'USD' }, plan, fx);
  assert.equal(badgeText(minutes, plan), '1d');
  assert.equal(badgeText(minutes, plan, 'time', true), '1d / mo');
  assert.equal(badgeText(minutes, plan, 'share', true), '5%');
  assert.equal(badgeText(minutes, plan, 'share'), monthlyShare(minutes, plan));
  assert.equal(badgeText(plan.total * 1.25, plan, 'share'), '125%');
  assert.equal(badgeText(0.01, plan, 'share'), '<' + (0.1).toLocaleString() + '%');
  const price = { amount: 50, currency: 'EUR' };
  const remote = budget({ ...profile, trips: 0 });
  assert.equal(badgeText(estimate(price, remote).minutes, remote, 'share'), '5%');
});

test('fractional work and hybrid travel count independently', () => {
  const hybrid = budget({ ...profile, hours: 152.5, trips: 8, minutes: 37.5 });
  assert.equal(hybrid.total, 157.5 * 60);
  assert.equal(budget({ ...profile, trips: 0, costs: 0 }).hourly, 3000 / 160);
});

test('a EUR-based table supports non-EUR income and prices', () => {
  const czk = budget({ ...profile, currency: 'CZK', income: 27000 });
  const result = estimate({ amount: 125, currency: 'USD' }, czk, fx);
  assert.deepEqual(result, { amount: 2500, minutes: 1080, date: fx.date });
  assert.equal(estimate({ amount: 1, currency: 'CHF' }, czk, fx), null);
  assert.equal(estimate({ amount: 1, currency: 'USD' }, plan), null);
});

test('unusable settings and prices never generate estimates', () => {
  for (const bad of [{ income: 0 }, { costs: 3000 }, { costs: 3001 }, { costs: -1 }, { hours: NaN },
    { trips: 0.5 }, { trips: 32 }, { minutes: -1 }, { hours: 744 }, { currency: 'ABC' }]) {
    assert.equal(budget({ ...profile, ...bad }), null);
  }
  for (const amount of [Infinity, NaN, 0, -42]) assert.equal(estimate({ amount, currency: 'EUR' }, plan), null);
});

test('round minutes once and carry across hour boundaries', () => {
  assert.equal(duration(0.01), '<1 min');
  assert.equal(duration(59.94), '1h');
  assert.equal(duration(61), '1h 1m');
  assert.equal(duration(30), '30m');
});

test('workdays include commute time and scale independently from trips', () => {
  assert.equal(effort(61, plan), '1h 1m');
  assert.equal(effort(9 * 60, plan), '1 workday');
  assert.equal(effort(236 * 60, plan), '1 month 6 workdays');
  assert.equal(effort(236 * 60, plan, true), '1mo 6d');
  assert.equal(effort(12 * plan.total, plan), '1 year');
  assert.equal(effort(25 * plan.total, plan, true), '2y 1mo');
  assert.equal(effort(plan.total - 1, plan), '1 month');
  const hybrid = budget({ ...profile, workdays: 16, trips: 8 });
  assert.equal(effort(11 * 60 + 30, hybrid), '1 workday 1h');
  assert.equal(effort(hybrid.total * 1.5, hybrid), '1 month 8 workdays');
  assert.equal(budget({ ...profile, workdays: 0 }), null);
});

test('existing settings retain their original commute assumption and paused state', () => {
  const old = { settings: [{ income: 3000, costs: 2000, hours_per_month: 160, commuting: 1 }], global: { enabled: false } };
  assert.deepEqual(readPreferences(old), { profile, enabled: false, paused: [] });
  assert.equal(budget(readPreferences({}).profile), null);
  assert.equal(readPreferences({ ...old, enabled: true }).enabled, true);
});
