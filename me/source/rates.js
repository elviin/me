import { currencies } from './model.js';

const day = 86400000;
export const endpoint = 'https://api.frankfurter.dev/v2/rates?providers=ecb';

export function sameRates(a, b) {
  return a === b || (!!a && !!b && a.date === b.date &&
    currencies.every(code => a.rates[code] === b.rates[code]));
}

export function rateUpdate(change, now = Date.now()) {
  const before = parseRates(change.oldValue?.rows, now);
  const snapshot = parseRates(change.newValue?.rows, now);
  return sameRates(before, snapshot) ? null : { type:'ratesChanged', snapshot };
}

export function parseRates(rows, now) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const date = rows[0]?.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const time = Date.parse(date);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date ||
      time > now || now - time > 7 * day) return null;
  const rates = {};
  for (const row of rows) {
    if (!row || row.base !== 'EUR' || row.date !== date || !Number.isFinite(row.rate) || row.rate <= 0) return null;
    if (!currencies.includes(row.quote)) continue;
    if (rates[row.quote] || (row.quote === 'EUR' && row.rate !== 1)) return null;
    rates[row.quote] = row.rate;
  }
  rates.EUR = 1;
  return Object.keys(rates).length > 1 ? { date, rates } : null;
}

export async function latestRates(storage, request, now = Date.now(), onCached) {
  const { fx } = await storage.get('fx');
  const cached = parseRates(fx?.rows, now);
  if (now >= fx?.retryAfter || !fx || !Number.isFinite(fx.retryAfter) || fx.retryAfter > now + day) {
    if (cached) onCached?.(cached);
    try {
      const response = await request(endpoint, {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000),
      });
      if (response.ok) {
        const rows = await response.json();
        const valid = parseRates(rows, now);
        if (valid) {
          await storage.set({ fx: { rows, retryAfter: now + day / 4 } });
          return valid;
        }
      }
    } catch {
      // Keep the last published rates during temporary outages.
    }
    await storage.set({ fx: { rows: fx?.rows ?? [], retryAfter: now + day / 24 } });
  }
  return cached;
}
