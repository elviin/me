import { clearBadges, showBadges } from './scanner.js';
import { isProjectPage } from './sites.js';
import { sameRates } from './rates.js';
import './toolbar.js';

const embedded = window !== window.top;
let generation = 0;
let projectPage;
let settings;

async function refresh() {
  const current = ++generation;
  settings = undefined;
  clearBadges();
  projectPage = isProjectPage(location);
  if (projectPage) return;
  // Only a direct child can inherit the top site's rules. Use the browser's
  // origin list so a missing referrer or a nested embed cannot supply a host.
  if (embedded && location.ancestorOrigins?.length !== 1) return;
  const result = await chrome.runtime.sendMessage({
    type: 'configuration', parentOrigin: embedded ? location.ancestorOrigins[0] : null,
  }).catch(() => null);
  if (current !== generation) return;
  settings = result;
  showBadges(settings);
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!embedded && message === 'hostname') respond(isProjectPage(location) ? null : location.hostname);
  if (message === 'refresh') refresh();
  // The requesting tab receives the same rates with its configuration.
  if (message?.type === 'ratesChanged' && settings && !sameRates(settings.snapshot, message.snapshot)) {
    settings.snapshot = message.snapshot;
    clearBadges();
    showBadges(settings);
  }
});

// GitHub can change repositories without loading a new document. Keep the
// navigation listener alive on excluded pages so leaving one restores ME.
function checkRepository() {
  if (isProjectPage(location) !== projectPage) refresh();
}
if (window.navigation) {
  window.navigation.addEventListener('currententrychange', checkRepository);
} else {
  window.addEventListener('popstate', checkRepository);
  document.addEventListener('turbo:load', checkRepository);
}
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
refresh();
