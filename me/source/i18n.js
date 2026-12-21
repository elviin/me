import en from './locales/en.json' with { type: 'json' };
import cs from './locales/cs.json' with { type: 'json' };
import de from './locales/de.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };
import zh from './locales/zh.json' with { type: 'json' };
import es from './locales/es.json' with { type: 'json' };
import ar from './locales/ar.json' with { type: 'json' };

export const messages = { en, cs, de, fr, zh, es, ar };
export const languages = {
  en: 'English', cs: 'Čeština', de: 'Deutsch', fr: 'Français', zh: '简体中文', es: 'Español', ar: 'العربية',
};

// Each extension view or isolated content script has its own language state.
export let language;
export let locale;
export let direction;
let plurals, integer, percent, date;

export function resolveLanguage(choice, browser = globalThis.chrome?.i18n?.getUILanguage?.() || globalThis.navigator?.language) {
  const preferred = typeof choice === 'string' && Object.hasOwn(messages, choice) ? choice : browser;
  const code = preferred?.split(/[-_]/)[0].toLowerCase();
  const language = Object.hasOwn(messages, code) ? code : 'en';
  const regional = choice !== language && language === code && /^[a-z]{2}-[a-z]{2}$/i.test(preferred);
  return { language, locale: regional ? preferred : language === 'zh' ? 'zh-CN' : language };
}

export function setLanguage(choice, browser) {
  ({ language, locale } = resolveLanguage(choice, browser));
  direction = language === 'ar' ? 'rtl' : 'ltr';
  plurals = new Intl.PluralRules(locale);
  integer = new Intl.NumberFormat(locale, { useGrouping: false });
  percent = new Intl.NumberFormat(locale, { style:'percent', maximumFractionDigits:1 });
  date = new Intl.DateTimeFormat(locale, { year:'numeric', month:'short', day:'numeric', timeZone:'UTC' });
}

setLanguage('en');

export function t(key, values = {}) {
  const message = messages[language][key] ?? en[key];
  return message.replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

export function unit(count, key, compact = true) {
  if (compact) {
    const gap = language === 'zh' || language === 'en' ? '' : '\u202f';
    return integer.format(count) + gap + t(key + 'Unit');
  }
  const forms = messages[language][key];
  return (forms[plurals.select(count)] ?? forms.other).replace('{n}', integer.format(count));
}

export function percentage(value) {
  return (value < 0.1 ? '<' : '') + percent.format(Math.max(0.1, value) / 100);
}

export function rateLabel(iso) {
  return t('ecb') + ' · ' + date.format(new Date(iso));
}
