import { language as activeLanguage, locale, percentage, t, unit } from './i18n.js';
import { dollars, budget, validate, duration, badgeText, money, estimate, workdaysFor } from './model.js';
import { fillCurrency, initLanguage, localize } from './ui.js';
import { badgeStyle, setupBadgeControls, styleBadge } from './appearance.js';
import { profiles } from './vault.js';
import { hostname, setSiteEnabled, siteKeys } from './sites.js';

const form = document.getElementById('settings');
const fields = form.elements;
const get = id => document.getElementById(id);
const revealButtons = form.querySelectorAll('.private-field button');
const safari = location.protocol === 'safari-web-extension:';
const store = profiles();
const submit = form.querySelector('[type=submit]');
let saved;
let locked = false;
let timer;
let generation = 0;
let expires = 0;

async function requestKeychain() {
  if (!import.meta.localOnly && !safari && !await chrome.permissions.request({ permissions: ['nativeMessaging'] })) {
    throw Error('Native messaging permission declined');
  }
}

function setVisibility(button, visible) {
  const field = get(button.getAttribute('aria-controls'));
  button.title = field.id === 'income'
    ? t(visible ? 'hideIncome' : 'showIncome') : t(visible ? 'hideCosts' : 'showCosts');
  button.setAttribute('aria-label', button.title);
  button.parentElement.classList.toggle('revealed', visible);
}

function hideAmounts() {
  clearTimeout(timer);
  generation++;
  expires = 0;
  for (const button of revealButtons) setVisibility(button, false);
  if (saved?.driver === 'private') {
    locked = true;
    fields.income.value = fields.costs.value = '';
    for (const [key, value] of Object.entries(saved.profile)) fields[key].value = value;
    fields.storage.value = 'private';
  }
  render();
}

function startTimer() {
  clearTimeout(timer);
  expires = Date.now() + 30000;
  timer = setTimeout(hideAmounts, 30000);
}

async function unlock(button) {
  const attempt = ++generation;
  const revision = saved.revision;
  get('unlock').disabled = submit.disabled = true;
  for (const eye of revealButtons) eye.disabled = true;
  get('status').textContent = '';
  try {
    await requestKeychain();
    const amounts = await store.unlock(revision);
    if (document.hidden || generation !== attempt || revision !== saved.revision) return;
    locked = false;
    fields.income.value = amounts.income;
    fields.costs.value = amounts.costs;
    if (button) setVisibility(button, true);
    startTimer();
    render();
  } catch {
    get('issue').textContent = t('unlockError');
  } finally {
    get('unlock').disabled = submit.disabled = false;
    for (const eye of revealButtons) eye.disabled = false;
  }
}

function read() {
  const profile = { currency: fields.currency.value, dollar: fields.dollar.value };
  for (const key of ['income', 'costs', 'hours', 'workdays', 'trips', 'minutes']) profile[key] = fields[key].valueAsNumber;
  return profile;
}

function readAppearance() {
  const color = fields.badgeColor.value;
  return {
    mode: fields.badgeMode.value,
    replace: fields.replacePrice.checked,
    showIcon: fields.showIcon.checked,
    color: color === 'custom' ? fields.customColor.value : color,
    textColor: fields.badgeTextColor.value === 'custom' ? fields.customTextColor.value : 'auto',
    opacity: fields.badgeOpacity.valueAsNumber,
    padding: fields.badgePadding.valueAsNumber,
    radius: fields.badgeRadius.valueAsNumber,
    font: fields.badgeFont.value,
    size: fields.badgeSize.value,
  };
}

function showSlider(slider, output, unit) {
  const label = unit === 'px' ? slider.valueAsNumber.toLocaleString(locale) + ' px'
    : (slider.valueAsNumber / 100).toLocaleString(locale, { style: 'percent' });
  output.textContent = label;
  slider.setAttribute('aria-valuetext', label);
}

function render() {
  const isPrivate = saved.driver === 'private';
  get('lockPanel').hidden = !isPrivate;
  get('lockNote').textContent = locked ? t('locked')
    : t('unlocked');
  get('unlock').textContent = locked ? t('unlock') : t('lock');
  for (const field of form.querySelectorAll('.fields input, .fields select')) field.disabled = locked;
  for (const field of [fields.income, fields.costs]) field.placeholder = locked ? '••••••' : '';
  submit.textContent = locked ? t('saveBadge') : t('save');
  if (import.meta.localOnly) {
    get('storageNote').textContent = t('localNote');
  } else {
    const storage = fields.storage.value;
    const helper = !safari && storage !== 'local';
    const notes = {
      local: t('localNote'),
      keychain: t('keychainNote'),
      private: t('privateNote'),
    };
    get('storageNote').textContent = notes[storage] + (helper && !isPrivate
      ? ' ' + t('helper') : '');
    get('install').hidden = !helper || isPrivate;
  }
  fields.customColor.hidden = fields.badgeColor.value !== 'custom';
  fields.customTextColor.hidden = fields.badgeTextColor.value !== 'custom';
  const appearance = readAppearance();
  showSlider(fields.badgeOpacity, get('opacityValue'), '%');
  showSlider(fields.badgePadding, get('paddingValue'), '%');
  showSlider(fields.badgeRadius, get('radiusValue'), 'px');
  get('price').hidden = appearance.replace;
  get('demo').textContent = appearance.mode === 'share' ? percentage(5) : duration(270);
  get('modeNote').hidden = appearance.mode !== 'share';
  styleBadge(get('demo'), appearance);
  styleBadge(get('badge'), appearance);
  const profile = read();
  const plan = locked ? saved.plan : budget(profile);
  const showPreview = !locked && !form.querySelector('.private-field:not(.revealed)');
  get('privacy').hidden = showPreview;
  get('issue').textContent = !locked && form.matches(':valid') ? validate(profile) : '';
  get('balance').textContent = !showPreview ? '••••' : plan ? money(profile.income - profile.costs, plan.currency) : '—';
  get('hourly').textContent = !showPreview ? '••••' : plan ? money(plan.hourly, plan.currency) : '—';
  get('workTime').textContent = plan ? duration(profile.hours * 60) : '—';
  get('dayTime').textContent = plan ? duration(plan.total / plan.workdays) : '—';
  const travel = profile.trips * profile.minutes;
  get('commuteTime').textContent = !plan ? '—' : travel ? duration(travel) : unit(0, 'hour');
  get('work').style.width = plan ? 100 * plan.workShare + '%' : '0';
  get('travel').style.width = plan ? 100 * (1 - plan.workShare) + '%' : '0';
  get('example').hidden = !showPreview;
  if (!showPreview) {
    get('price').textContent = get('badge').textContent = '—';
    return;
  }
  const amount = Math.max(1, Math.round(profile.income / 50));
  get('price').textContent = plan ? money(amount, plan.currency) : '—';
  const sample = estimate({ amount, currency: profile.currency }, plan);
  get('badge').textContent = sample ? badgeText(sample.minutes, plan, appearance.mode) : '—';
}

async function setup() {
  setupBadgeControls(fields.badgeFont, fields.badgeSize, fields.badgeOpacity, fields.badgePadding, fields.badgeRadius);
  await initLanguage();
  get('policy').hash = activeLanguage;
  showSites();
  get('language').onchange = async event => {
    const language = event.target.value;
    localize(language);
    get('policy').hash = activeLanguage;
    get('status').textContent = get('siteIssue').textContent = '';
    if (!form.hidden) {
      fillCurrency(fields.currency, fields.currency.value);
      fillCurrency(fields.dollar, fields.dollar.value, dollars);
      for (const button of revealButtons) setVisibility(button, button.parentElement.classList.contains('revealed'));
      render();
    }
    showSites();
    try { await chrome.storage.local.set({ language }); }
    catch { get('siteIssue').textContent = t('saveError'); }
  };
  saved = await store.load();
  const { profile, appearance, driver } = saved;
  if (import.meta.localOnly) fields.storage.closest('label').hidden = true;
  fields.storage.value = driver;
  if (!import.meta.localOnly && !safari) {
    const { os } = await chrome.runtime.getPlatformInfo();
    for (const option of fields.storage.options) option.disabled = option.value !== 'local' && os !== 'mac';
    get('install').textContent = 'npm run install:keychain -- ' + chrome.runtime.id + ' ' + (/Edg\//.test(navigator.userAgent) ? 'edge' : 'chrome');
  }
  if (appearance) {
    fields.badgeMode.value = appearance.mode === 'share' ? 'share' : 'time';
    fields.replacePrice.checked = appearance.replace === true;
    fields.showIcon.checked = appearance.showIcon !== false;
    fields.badgeFont.value = appearance.font;
    if (!fields.badgeFont.value) fields.badgeFont.value = 'system';
    fields.badgeSize.value = appearance.size;
    if (!fields.badgeSize.value) fields.badgeSize.value = 'auto';
    const { color, textColor, opacity, padding, radius } = badgeStyle(appearance);
    fields.badgeOpacity.value = opacity;
    fields.badgePadding.value = padding;
    fields.badgeRadius.value = radius;
    if (textColor) {
      fields.customTextColor.value = textColor;
      fields.badgeTextColor.value = 'custom';
    }
    if (color) {
      fields.customColor.value = color;
      fields.badgeColor.value = color;
      if (!fields.badgeColor.value) fields.badgeColor.value = 'custom';
    }
  }
  fillCurrency(fields.currency, profile?.currency || 'EUR');
  fillCurrency(fields.dollar, profile?.dollar || 'USD', dollars);
  for (const [key, value] of Object.entries({ hours: 160, workdays: workdaysFor(profile), trips: 20, minutes: 60, ...profile })) {
    if (fields[key]) fields[key].value = value;
  }
  for (const button of revealButtons) {
    button.append(get('eye').content.cloneNode(true));
    button.addEventListener('click', () => {
      if (!import.meta.localOnly && locked) return unlock(button);
      if (expires && Date.now() >= expires) return hideAmounts();
      setVisibility(button, !button.parentElement.classList.contains('revealed'));
      if (!expires) startTimer();
      render();
    });
  }
  if (!import.meta.localOnly) get('unlock').onclick = () => locked ? unlock() : hideAmounts();
  hideAmounts();
  form.hidden = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hideAmounts();
  });
  window.addEventListener('pagehide', hideAmounts);
  // A second settings tab can move the budget into Private storage.
  // Wait for our own save to finish before checking the revision.
  chrome.storage.onChanged.addListener((changes, area) => {
    const vault = changes.profile?.newValue?.vault;
    if (area !== 'local' || vault?.driver !== 'private') return;
    navigator.locks.request('me-profile', () => {
      if (saved.revision === vault.id) return;
      fields.income.value = fields.costs.value = '';
      form.hidden = true;
      location.reload();
    });
  });
  form.addEventListener('input', () => {
    get('status').textContent = '';
    render();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (expires && Date.now() >= expires) return hideAmounts();
    const appearanceOnly = locked;
    const profile = appearanceOnly ? null : read();
    if (profile && validate(profile)) return render();
    const driver = fields.storage.value;
    const revision = saved.revision;
    const appearance = readAppearance();
    submit.disabled = true;
    get('unlock').disabled = true;
    for (const eye of revealButtons) eye.disabled = true;
    get('status').textContent = '';
    try {
      if (!import.meta.localOnly && !appearanceOnly && (driver !== 'local' || saved.driver === 'private')) await requestKeychain();
      const result = await navigator.locks.request('me-profile', async () => {
        const result = appearanceOnly
          ? await store.saveAppearance(appearance, revision)
          : await store.save(profile, appearance, driver, revision);
        saved.revision = result.revision;
        return result;
      });
      if (!appearanceOnly) {
        const { income, costs, ...schedule } = profile;
        saved.profile = driver === 'private' ? schedule : profile;
        saved.plan = budget(profile);
        fields.storage.value = driver;
        locked = driver === 'private';
        if (!locked) {
          fields.income.value = income;
          fields.costs.value = costs;
        }
      }
      saved.driver = driver;
      hideAmounts();
      get('status').textContent = result.cleanupFailed
        ? t('cleanupFailed')
        : t('saved');
    } catch {
      if (saved.driver === 'private') hideAmounts();
      get('issue').textContent = driver !== 'local' || saved.driver === 'private'
        ? t('keychainError')
        : t('saveError');
    } finally {
      get('unlock').disabled = submit.disabled = false;
      for (const eye of revealButtons) eye.disabled = false;
    }
  });
}
setup().catch(() => {
  get('unavailable').hidden = false;
  if (import.meta.localOnly) {
    get('retry').hidden = true;
    return;
  }
  get('retry').onclick = async () => {
    try { await requestKeychain(); location.reload(); }
    catch { get('retry').textContent = t('denied'); }
  };
});

async function showSites() {
  const sites = await chrome.storage.local.get(siteKeys);
  const only = sites.siteMode === 'only';
  get('mode').value = only ? 'only' : 'all';
  get('listTitle').textContent = only ? t('allowed') : t('blocked');
  const list = get('siteList');
  list.replaceChildren();
  for (const host of (only ? sites.allowed : sites.paused) ?? []) {
    const item = document.createElement('li');
    const remove = document.createElement('button');
    remove.textContent = t('remove');
    remove.setAttribute('aria-label', t('remove') + ' ' + host);
    remove.onclick = () => setSiteEnabled(host, !only).catch(siteError);
    item.append(host, remove);
    list.append(item);
  }
}

function siteError() {
  get('siteIssue').textContent = t('siteError');
  showSites();
}

get('mode').onchange = () => chrome.storage.local.set({ siteMode: get('mode').value }).catch(siteError);
get('siteForm').onsubmit = async event => {
  event.preventDefault();
  const name = hostname(get('domain').value);
  get('siteIssue').textContent = name ? '' : t('badHost');
  if (!name) return;
  try {
    await setSiteEnabled(name, get('mode').value === 'only');
    get('domain').value = '';
  } catch { siteError(); }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && siteKeys.some(key => key in changes)) showSites();
});
