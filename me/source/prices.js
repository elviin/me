import { currencies, dollars } from './model.js';

const symbols = {
  '€': 'EUR', '£': 'GBP', 'US$': 'USD', 'CA$': 'CAD', 'C$': 'CAD', 'AU$': 'AUD',
  'A$': 'AUD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD', 'R$': 'BRL', 'MX$': 'MXN',
  'JP¥': 'JPY', 'CN¥': 'CNY', '₹': 'INR', '₩': 'KRW', 'KČ': 'CZK', 'ZŁ': 'PLN',
  '₺': 'TRY', '฿': 'THB', '₪': 'ILS', '₱': 'PHP',
};
const codes = [...currencies, ...Object.keys(symbols), '$', '人民币', '¥', '￥'].join('|').replaceAll('$', '\\$');
// Currency names used after a number. Keep words like "Euro" out of the
// prefix pattern so that titles such as Euro 2024 are not prices.
const names = {
  EURO:'EUR', EUROS:'EUR', 'DE EUROS':'EUR', 'D’EUROS':'EUR', "D'EUROS":'EUR', 'يورو':'EUR', '欧元':'EUR',
  KORUN:'CZK', KORUNY:'CZK', KORUNA:'CZK', '元':'CNY', '人民币':'CNY', '美元':'USD',
  'US DOLLARS':'USD', 'US-DOLLAR':'USD', 'DE DOLLARS AMÉRICAINS':'USD', 'DE DÓLARES ESTADOUNIDENSES':'USD',
  'دولار أمريكي':'USD', 'دولار':'$', DOLLAR:'$', DOLLARS:'$', DÓLARES:'$', DOLARŮ:'$', DOLARY:'$',
  'DE DOLLARS':'$', 'DE DÓLARES':'$', 'DE USD':'USD', 'DE EUR':'EUR',
};
const suffixes = codes + '|' + Object.keys(names).join('|').replaceAll(' ', '\\s+');
const number = "[0-9]+(?:[., '\\u00a0\\u202f’][0-9]+)*";
const trailingCode = new RegExp('^(' + currencies.join('|') + ')\\b');
// A scale belongs to the number, so it travels with the price through
// range parsing, currency conversion and replacement of the original text.
const scales = new Map();
for (const [factor, labels] of [
  [1e3, 'thousand k tis. tis tisíc tisíce tisíců tausend tsd. tsd mille mil ألف آلاف 千'],
  [1e4, '万 萬'],
  [1e5, '十万 十萬'],
  [1e6, 'million millions millionen millón millones m mil. milion miliony milionů milionu milión milióny miliónů miliónu mio. mio مليون ملايين 百万 百萬'],
  [1e7, '千万 千萬'],
  [1e8, '亿 億'],
  [1e9, 'billion billions bn b milliard milliards md mds milliarde milliarden mrd. mrd mld. mld miliarda miliardy miliard مليار مليارات 十亿 十億'],
  [1e12, 'trillion billionen billón billones bilion biliony bilionů تريليون 万亿 萬億'],
]) {
  for (const label of labels.split(' ')) scales.set(label, factor);
}
scales.set('mil millones', 1e9);
const scale = [...scales.keys()].sort((a, b) => b.length - a.length).join('|').replaceAll('.', '\\.').replaceAll(' ', '\\s+');
const scaledNumber = '(' + number + ')(?:\\s*(' + scale + '))?';
// Require a currency on at least one side. Guard against partial prices and identifiers.
const pricePattern = '(?:(' + codes + ')\\s*' + scaledNumber + '|' + scaledNumber + '\\s*(' + suffixes + '))';
const pattern = new RegExp('(?<![\\p{L}\\d.,+−-])' + pricePattern + '(?![\\p{L}\\d%]|[.,]\\d)', 'giu');
// Chinese prose can touch the amount on either side without a space.
const chinesePattern = new RegExp('(?:(?<![\\p{L}\\d.,+−-])|(?<=\\p{Script=Han}))' + pricePattern +
  '(?:(?![\\p{L}\\d%]|[.,]\\d)|(?=\\p{Script=Han}))', 'giu');

function scaleFactor(label, lang, currency) {
  // Lowercase m and b can refer to metres and bits.
  if (label === 'm' || label === 'b') return null;
  const key = label.toLowerCase().replace(/\s+/g, ' ');
  if (key === 'billion' || key === 'billions') return lang === 'de' || lang === 'fr' ? 1e12 : 1e9;
  if (key === 'trillion' && (lang === 'de' || lang === 'fr')) return null;
  if (key === 'mil' || key === 'mil.') {
    if (lang === 'es') return 1e3;
    if (lang === 'cs' || currency === 'CZK') return 1e6;
  }
  return scales.get(key);
}

// Keep offsets intact so replacement mode preserves surrounding Arabic text.
function normalizeDigits(text) {
  return text.replace(/[٠-٩۰-۹٫٬]/g, c => {
    if (c === '٫') return '.';
    if (c === '٬') return ',';
    return String(c.charCodeAt(0) & 15);
  });
}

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

export function priceIn(text, dollar, hint, { standalone = false, context, defaultCurrency, language } = {}) {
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
  const lang = language?.toLowerCase().split('-')[0];
  let matches = [...normalizeDigits(text).matchAll(lang === 'zh' ? chinesePattern : pattern)];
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
    const lower = priceIn(text.slice(0, end), dollar, hint, { standalone: true, language });
    const upper = priceIn(text.slice(last.index), dollar, hint, { standalone: true, language });
    if (!lower || !upper || lower.currency !== upper.currency || lower.amount >= upper.amount) return null;
    return { ...lower, upper };
  }
  if (matches.length !== 1) return null;
  const [whole, prefix, first, firstScale, last, lastScale, suffix] = matches[0];
  const mark = (prefix || suffix).toUpperCase().replace(/\s+/g, ' ');
  if (mark === 'TRY' && (prefix || suffix) !== 'TRY') return null;
  const after = text.slice(matches[0].index + whole.length).trim();
  const before = text.slice(0, matches[0].index).trim();
  if (standalone && (!/^(?:ab|from)?$/i.test(before) || after)) return null;
  if (/^[-–—]\s*\d/.test(after) || /\d[.,]?\s*[-–—]$/.test(before)) return null;
  const explicit = after.match(trailingCode)?.[1];
  let currency = symbols[mark] || names[mark] || mark;
  if (mark === '¥' || mark === '￥') {
    currency = hint || (lang === 'zh' ? 'CNY' : undefined);
    if (currency !== 'CNY' && currency !== 'JPY') return null;
  }
  if (currency === '$') {
    currency = explicit || hint || dollar;
    if (!dollars.includes(currency)) return null;
  }
  if ((hint && hint !== currency) || (explicit && explicit !== currency)) return null;
  const magnitude = firstScale || lastScale;
  let amount = parseAmount(first || last, currency);
  if (!amount || !currencies.includes(currency)) return null;
  if (magnitude) {
    // All accepted scales turn the two supported decimal places into whole units.
    const factor = scaleFactor(magnitude, lang, currency);
    if (!factor) return null;
    amount = Math.round(amount * factor);
    if (!Number.isSafeInteger(amount)) return null;
  }
  if (context) {
    context.before = text.slice(0, matches[0].index);
    context.after = text.slice(matches[0].index + whole.length);
  }
  const interval = after.replace(trailingCode, '').trim();
  return { amount, currency, monthly: /^(?:\/\s*(?:mo|month|monat)|per month|a month|monthly|pro monat)\b/i.test(interval) };
}
