import { profiles } from './vault.js';
import { siteKeys } from './sites.js';
import { latestRates } from './rates.js';

let pending;
async function configuration(host) {
  const prefs = await profiles().load(host);
  if (!prefs) return null;
  const { plan, appearance, language } = prefs;
  if (!plan) return null;
  pending ??= latestRates(chrome.storage.local, fetch).finally(() => { pending = null; });
  return { plan, snapshot: await pending, appearance, language };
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
  if (message !== 'configuration') return false;
  const host = sender.url?.startsWith('http') ? new URL(sender.url).hostname : '';
  configuration(host).then(reply, () => reply(null));
  return true;
});

// Keep stored amounts out of content scripts. Send only an invalidation
// signal so open tabs can request a fresh, derived estimate.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.storage.onChanged.addListener(async (changes, area) => {
  const watched = ['enabled', 'profile', 'fx', 'appearance', 'language', ...siteKeys];
  if (area !== 'local' || !watched.some(key => key in changes)) return;
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id) chrome.tabs.sendMessage(tab.id, 'refresh').catch(() => {});
  }
});
