import { t, rateLabel } from './i18n.js';
import { estimate, duration, effort, money, monthlyShare } from './model.js';
import { profiles } from './vault.js';
import { setSiteEnabled, siteEnabled, siteKeys } from './sites.js';
import { fillCurrency, initLanguage } from './ui.js';

const get = id => document.getElementById(id);
get('open').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });

async function setup() {
  await initLanguage();
  const { enabled, plan } = await profiles().load();
  if (!plan) {
    get('examplePrice').textContent = money(45, 'EUR');
    get('exampleTime').textContent = duration(270);
    get('exampleRate').textContent = t('exampleRate', { amount: money(10, 'EUR') });
    get('intro').hidden = false;
    return;
  }
  get('open').textContent = t('edit');
  get('controls').hidden = false;
  get('enabled').checked = enabled;
  get('site').disabled = !enabled;
  get('enabled').onchange = async () => {
    get('site').disabled = !get('enabled').checked;
    await chrome.storage.local.set({ enabled: get('enabled').checked });
  };
  showSite();
  fillCurrency(get('currency'), plan.currency);
  let snapshot;
  function convert() {
    const price = { amount: get('amount').valueAsNumber, currency: get('currency').value };
    const value = estimate(price, plan, snapshot);
    get('time').textContent = value ? effort(value.minutes, plan) : '—';
    const exact = value && value.minutes >= plan.total / plan.workdays ? duration(value.minutes) + ' · ' : '';
    get('details').textContent = value
      ? exact + money(value.amount, plan.currency) + ' · ' + t('shareValue', { share: monthlyShare(value.minutes, plan) })
      : price.amount > 0 ? t('noRate') : t('positive');
  }
  get('amount').oninput = get('currency').onchange = convert;
  convert();
  get('rates').textContent = t('checking');
  snapshot = (await chrome.runtime.sendMessage('configuration').catch(() => null))?.snapshot;
  get('rates').textContent = snapshot ? rateLabel(snapshot.date) : t('noRates');
  convert();
}

async function showSite() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const host = await chrome.tabs.sendMessage(tab.id, 'hostname').catch(() => null);
  if (!host) return;
  const sites = await chrome.storage.local.get(siteKeys);
  get('host').textContent = host;
  const site = get('site');
  site.parentElement.hidden = false;
  site.checked = siteEnabled(sites, host);
  site.onchange = async () => {
    try { await setSiteEnabled(host, site.checked); }
    catch { site.checked = !site.checked; }
  };
}
setup().catch(() => {
  get('intro').hidden = false;
  get('intro').textContent = t('popupError');
  get('open').textContent = t('openSettings');
});
