import { clearBadges, showBadges } from './scanner.js';
import { isProjectPage } from './sites.js';
import { sameRates } from './rates.js';
import './toolbar.js';

let generation = 0;
let projectPage;
let settings;

async function refresh() {
  const current = ++generation;
  settings = undefined;
  clearBadges();
  projectPage = isProjectPage(location);
  if (projectPage) return;
  const result = await chrome.runtime.sendMessage('configuration').catch(() => null);
  if (current !== generation) return;
  settings = result;
  showBadges(settings);
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message === 'hostname') respond(isProjectPage(location) ? null : location.hostname);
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
