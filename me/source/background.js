import { profiles } from './vault.js';
import { siteKeys } from './sites.js';
import { latestRates, rateUpdate } from './rates.js';

let pending;
function rates() {
  // Serve a usable table immediately, but share the refresh until it finishes.
  // Changes to the saved table reach open shops via storage.onChanged below.
  pending ??= new Promise((resolve, reject) => {
    latestRates(chrome.storage.local, fetch, Date.now(), resolve)
      .then(resolve, reject).finally(() => { pending = null; });
  });
  return pending;
}

async function configuration(sender, parentOrigin) {
  if (!sender.url || !/^https?:\/\//.test(sender.url)) return null;
  const url = new URL(sender.url);
  let host = url.hostname;
  let embeddedHost;
  if (sender.frameId || parentOrigin !== null) {
    if (url.origin !== 'https://embed.profin.at' || !url.pathname.startsWith('/kreditvergleich/') ||
        !['https://www.infina.at', 'https://infina.at'].includes(parentOrigin)) return null;
    embeddedHost = host;
    host = new URL(parentOrigin).hostname;
  }
  const prefs = await profiles().load(host, embeddedHost);
  if (!prefs) return null;
  const { plan, appearance, language } = prefs;
  if (!plan) return null;
  return { plan, appearance, language };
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
  if (message?.type !== 'configuration') return false;
  configuration(sender, message.parentOrigin).then(reply, () => reply(null));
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
