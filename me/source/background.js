import { profiles } from './vault.js';
import { siteKeys } from './sites.js';
import { latestRates, rateUpdate } from './rates.js';

let pending;
function rates() {
  pending ??= latestRates(chrome.storage.local, fetch).finally(() => { pending = null; });
  return pending;
}

async function configuration(host) {
  const prefs = await profiles().load(host);
  if (!prefs) return null;
  const { plan, appearance, language } = prefs;
  if (!plan) return null;
  return { plan, snapshot: await rates(), appearance, language };
}

let toolbarTheme;
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type === 'toolbar' && chrome.action?.setIcon) {
    const theme = message.dark === true ? 'dark' : 'light';
    if (toolbarTheme !== theme) {
      toolbarTheme = theme;
      const path = Object.fromEntries([16, 32, 48, 128].map(size => [size, `toolbar-${theme}-${size}.png`]));
      chrome.action.setIcon({ path }).catch(() => { toolbarTheme = undefined; });
    }
    reply(true);
    return false;
  }
  if (message === 'rates') {
    rates().then(reply, () => reply(null));
    return true;
  }
  if (message !== 'configuration') return false;
  const host = sender.url?.startsWith('http') ? new URL(sender.url).hostname : '';
  configuration(host).then(reply, () => reply(null));
  return true;
});

// Only preference changes require a fresh profile. A public rate update
// can reuse the derived plan in each tab, without contacting the vault.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local') return;
  const watched = ['enabled', 'profile', 'appearance', 'language', ...siteKeys];
  const message = watched.some(key => key in changes) ? 'refresh' : changes.fx && rateUpdate(changes.fx);
  if (!message) return;
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id) chrome.tabs.sendMessage(tab.id, message).catch(() => {});
  }
});
