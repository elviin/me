import { currencies } from './model.js';
import { direction, languages, locale, setLanguage, t } from './i18n.js';
import './toolbar.js';

export function localize(choice) {
  setLanguage(choice);
  document.documentElement.lang = locale;
  document.documentElement.dir = direction;
  document.title = 'ME · ' + t('time');
  for (const el of document.querySelectorAll('[data-i18n]')) {
    // Labels can contain a form control before or after their caption.
    const caption = [...el.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.data.trim());
    caption.data = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria));
}

export async function initLanguage() {
  const { language } = await chrome.storage.local.get('language');
  const select = document.getElementById('language');
  if (select) {
    for (const [code, name] of Object.entries(languages)) select.add(new Option(name, code));
    select.value = Object.hasOwn(languages, language) ? language : 'auto';
  }
  localize(language);
}

export function fillCurrency(select, current, list = currencies) {
  const names = new Intl.DisplayNames(locale, { type: 'currency' });
  select.replaceChildren();
  for (const code of list) {
    const label = select.id === 'currency' ? code : code === 'skip' ? t('skip') : code + ' · ' + names.of(code);
    select.add(new Option(label, code));
  }
  select.value = current;
}
