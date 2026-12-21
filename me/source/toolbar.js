import { isProjectPage } from './sites.js';

// The service worker has no matchMedia. Report the browser colour scheme
// from extension views and tabs without sending page content.
const theme = matchMedia('(prefers-color-scheme: dark)');
function syncToolbar() {
  if (window !== window.top || !chrome.runtime.id || isProjectPage(location)) return;
  chrome.runtime.sendMessage({ type: 'toolbar', dark: theme.matches }).catch(() => {});
}
theme.addEventListener('change', syncToolbar);
syncToolbar();
