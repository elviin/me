import { currencies, dollars } from './model.js';

const symbols = {
  '€': 'EUR', '£': 'GBP', 'US$': 'USD', 'CA$': 'CAD', 'C$': 'CAD', 'AU$': 'AUD',
  'A$': 'AUD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD', 'R$': 'BRL', 'MX$': 'MXN',
  'JP¥': 'JPY', 'CN¥': 'CNY', '₹': 'INR', '₩': 'KRW', 'KČ': 'CZK', 'ZŁ': 'PLN',
  '₺': 'TRY', '฿': 'THB', '₪': 'ILS', '₱': 'PHP',
};
const codes = [...currencies, ...Object.keys(symbols), '$'].join('|').replaceAll('$', '\\$');
const number = "[0-9]+(?:[., '\\u00a0\\u202f’][0-9]+)*";
const trailingCode = new RegExp('^(' + currencies.join('|') + ')\\b');
// Require a currency on at least one side. Guard against partial prices and identifiers.
const pattern = new RegExp(
  '(?<![\\p{L}\\d.,+−-])(?:(' + codes + ')\\s*(' + number + ')|(' + number + ')\\s*(' + codes + '))(?![\\p{L}\\d%]|[.,]\\d)', 'giu',
);

export function parseAmount(text, currency) {
  if (currency === 'INR' && /^[1-9]\d?(?:,\d{2})+,\d{3}(?:\.\d{1,2})?$/.test(text)) {
    text = text.replaceAll(',', '');
  }
  // A single separator before three digits is a grouping separator for these currencies.
  const parts = text.trim().match(/^(\d+|[1-9]\d{0,2}([., '\u00a0\u202f’])\d{3}(?:\2\d{3})*)(?:([.,])(\d{1,2}))?$/u);
  if (!parts || (parts[2] && parts[2] === parts[3])) return null;
  const value = Number(parts[1].replace(/\D/g, '') + '.' + (parts[4] || '0'));
  return value > 0 && value <= Number.MAX_SAFE_INTEGER ? value : null;
}

export function priceIn(text, dollar, hint, { standalone = false, context, defaultCurrency } = {}) {
  if (!text || text.length > 240) return null;
  // Soft hyphens, zero-width breaks and bidi marks are formatting, not digits.
  text = text.replace(/[\u00ad\u200b\u200e\u200f\u2060\u2066-\u2069]/g, '');
  // Czech shops often omit Kč entirely. Only infer it for a single
  // whole-koruna price ending in a comma and dash, never for bare numbers.
  const implicitCZK = (hint || defaultCurrency) === 'CZK' &&
    /^(?:[\p{L}\p{M}\s:]+[\s:])?\d+(?:[. \u00a0\u202f]\d{3})*,[–—-]$/u.test(text.trim());
  text = text.replace(/(?<=\d[.,])[–—-](?=\s*(?:€|CHF|EUR|Kč|CZK|$))/gi, '00');
  // Shipping surcharges in shopping results often start with a plus sign.
  text = text.replace(/^\s*\+\s*(?=\d)/, '');
  // An explicit currency (including a prefix such as EUR) takes precedence.
  let matches = [...text.matchAll(pattern)];
  if (!matches.length && implicitCZK) {
    text = text.trimEnd() + ' Kč';
    matches = [...text.matchAll(pattern)];
  }
  // Only an explicit range with two complete prices can share one badge.
  // Two adjacent sale and list prices still count as ambiguous.
  if (matches.length === 2) {
    const [first, last] = matches;
    const end = first.index + first[0].length;
    if (!/^(?:bis|to|à|a|až|إلى|至)$/iu.test(text.slice(end, last.index).trim())) return null;
    const lower = priceIn(text.slice(0, end), dollar, hint, { standalone: true });
    const upper = priceIn(text.slice(last.index), dollar, hint, { standalone: true });
    if (!lower || !upper || lower.currency !== upper.currency || lower.amount >= upper.amount) return null;
    return { ...lower, upper };
  }
  if (matches.length !== 1) return null;
  const [whole, prefix, first, last, suffix] = matches[0];
  const mark = (prefix || suffix).toUpperCase();
  if (mark === 'TRY' && (prefix || suffix) !== 'TRY') return null;
  const after = text.slice(matches[0].index + whole.length).trim();
  const before = text.slice(0, matches[0].index).trim();
  if (standalone && (!/^(?:ab|from)?$/i.test(before) || after)) return null;
  if (/^[-–—]\s*\d/.test(after) || /\d[.,]?\s*[-–—]$/.test(before)) return null;
  const explicit = after.match(trailingCode)?.[1];
  let currency = symbols[mark] || mark;
  if (mark === '$') {
    currency = explicit || hint || dollar;
    if (!dollars.includes(currency)) return null;
  }
  if ((hint && hint !== currency) || (explicit && explicit !== currency)) return null;
  const amount = parseAmount(first || last, currency);
  if (!amount || !currencies.includes(currency)) return null;
  if (context) {
    context.before = text.slice(0, matches[0].index);
    context.after = text.slice(matches[0].index + whole.length);
  }
  const interval = after.replace(trailingCode, '').trim();
  return { amount, currency, monthly: /^(?:\/\s*(?:mo|month|monat)|per month|a month|monthly|pro monat)\b/i.test(interval) };
}
