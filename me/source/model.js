import { locale, percentage, t, unit } from './i18n.js';

export const currencies = 'EUR AUD BRL CAD CHF CNY CZK DKK GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'.split(' ');
export const dollars = ['USD', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'MXN', 'skip'];

export function workdaysFor(profile) {
  // Profiles created before the workday setting may have over 20 commutes.
  return profile?.workdays ?? Math.max(20, profile?.trips ?? 0);
}

export function validate(profile) {
  if (!profile) return t('needsBudget');
  const { income, costs } = profile;
  if (!Number.isFinite(income) || income <= 0 || income > Number.MAX_SAFE_INTEGER || !Number.isFinite(costs) || costs < 0)
    return t('badAmounts');
  if (income <= costs) return t('noBalance');
  return validateSchedule(profile);
}

function validateSchedule({ currency, dollar, hours, trips, minutes, workdays }) {
  if (!currencies.includes(currency) || !dollars.includes(dollar)) return t('badCurrency');
  if (!Number.isFinite(hours) || hours < 0.01 || hours > 744) return t('badHours');
  if (!Number.isInteger(trips) || trips < 0 || trips > 31) return t('badTrips');
  const days = workdaysFor({ workdays, trips });
  if (!Number.isInteger(days) || days < 1 || days > 31) return t('badDays');
  if (trips > days) return t('tooManyTrips');
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440 || hours + trips * minutes / 60 > 744)
    return t('badTravel');
  return '';
}

export function budget(profile) {
  if (validate(profile)) return null;
  const { income, costs, hours, trips, minutes } = profile;
  return planFromRate(profile, (income - costs) * 60 / (hours * 60 + trips * minutes));
}

export function planFromRate(profile, hourly) {
  if (!Number.isFinite(hourly) || hourly <= 0 || validateSchedule(profile)) return null;
  const { currency, dollar, hours, trips, minutes } = profile;
  const total = hours * 60 + trips * minutes;
  return { currency, dollar, total, workdays: workdaysFor(profile), hourly, workShare: hours * 60 / total };
}

// The original extension stored a single EUR profile in a replacement-rule array.
export function readPreferences(data) {
  const legacy = data.settings?.[0];
  const profile = data.profile ?? (legacy && {
    income: legacy.income, costs: legacy.costs, hours: legacy.hours_per_month,
    trips: 20, minutes: legacy.commuting * 60, currency: 'EUR', dollar: 'USD',
  });
  return { profile, enabled: data.enabled ?? data.global?.enabled ?? true, paused: data.paused ?? [] };
}

// A page or calculator keeps one estimator until its budget or quotes change.
export function createEstimator(plan, snapshot) {
  const factors = new Map();
  return price => estimate(price, plan, snapshot, factors);
}

export function estimate(price, plan, snapshot, factors) {
  if (!plan || !Number.isFinite(price.amount) || price.amount <= 0) return null;
  const foreign = price.currency !== plan.currency;
  let amount = price.amount;
  if (foreign) {
    if (!snapshot) return null;
    let rate = factors?.get(price.currency);
    if (rate === undefined) {
      rate = snapshot.rates[plan.currency] / snapshot.rates[price.currency];
      factors?.set(price.currency, rate);
    }
    amount *= rate;
  }
  const minutes = amount * 60 / plan.hourly;
  if (!Number.isFinite(minutes) || minutes <= 0 || minutes > Number.MAX_SAFE_INTEGER) return null;
  const value = { amount, minutes, date: foreign ? snapshot.date : null };
  if (price.upper) {
    value.upper = estimate(price.upper, plan, snapshot, factors);
    if (!value.upper) return null;
  }
  return value;
}

export function duration(minutes) {
  const rounded = Math.round(minutes);
  if (!rounded) return t('lessMinute');
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return [h && unit(h, 'hour'), m && unit(m, 'minute')].filter(Boolean).join(' ');
}

// Keep the full estimate until formatting. The fraction of the working
// month is also the fraction of the available income after conversion.
export function monthlyPercent(minutes, plan) {
  return 100 * minutes / plan.total;
}

export function monthlyShare(minutes, plan) {
  return percentage(monthlyPercent(minutes, plan));
}

export function badgeText(minutes, plan, mode, monthly = false) {
  if (mode === 'share') return monthlyShare(minutes, plan);
  return effort(minutes, plan, true) + (monthly ? t('monthSuffix') : '');
}

// Use at most two units. Calculate from the original minutes so rounding a
// short remainder never changes the estimate or the annual subscription cost.
export function effort(minutes, plan, compact = false) {
  const month = plan.total;
  const day = month / plan.workdays;
  if (minutes < day) return duration(minutes);

  function part(count, key) {
    return count ? unit(count, key, compact) : '';
  }
  const pair = (first, second) => [first, second].filter(Boolean).join(' ');
  const days = Math.round(minutes / day);
  if (days >= plan.workdays * 12) {
    const months = Math.round(minutes / month);
    return pair(part(Math.floor(months / 12), 'year'), part(months % 12, 'month'));
  }
  if (minutes >= month) {
    return pair(part(Math.floor(days / plan.workdays), 'month'), part(days % plan.workdays, 'day'));
  }
  let whole = Math.floor(minutes / day);
  let hours = Math.round((minutes - whole * day) / 60);
  if (hours * 60 >= day) {
    whole++;
    hours = 0;
  }
  if (whole === plan.workdays) return part(1, 'month');
  return pair(part(whole, 'day'), hours ? unit(hours, 'hour') : '');
}

export function money(amount, currency, currencyDisplay = 'symbol') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay }).format(amount);
}
