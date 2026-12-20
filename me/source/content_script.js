import { badge } from './badge.js';
import { setLanguage } from './i18n.js';
import './toolbar.js';
import { estimate } from './model.js';
import { priceIn, parseAmount } from './prices.js';
import { insideScope, priceScope, splitPrice } from './price-parts.js';
import { conceal, fitLabels, resetLayout } from './placement.js';

const excluded = 'script,style,noscript,textarea,input,select,template,code,pre,svg,canvas,[hidden],[contenteditable]:not([contenteditable="false"]),[role="textbox"],[data-me-time],.aok-offscreen';
// Amazon Stores splits currency, whole number, separator and cents across
// spans. Read their common price element, including the hidden separator.
const storePrice = 'span[class*="Price__price__"]';
const structured = '[itemprop="price"],.a-price,' + storePrice;
const labels = new Map();
let configuration;
let generation = 0;
let chartStyle;
let defaultCurrency;

function fitChart(host, parent) {
  if (parent.matches('.box24SavingInfo .slogan .price')) host.setAttribute('data-me-compact', 'saving');
  if (!parent.matches('.box24Bar > .box24Label')) return;
  host.setAttribute('data-me-compact', 'bar');
  if (chartStyle) return;
  // CHECK24 reserves 24 of each bar's 45 pixels for padding. Reclaim it
  // only while the badge is present, leaving the data-driven width alone.
  chartStyle = new CSSStyleSheet();
  chartStyle.replaceSync(`
    .box24Bar:has(> .box24Label > [data-me-compact="bar"]) {
      padding-block: 0 !important;
      display: grid !important;
      align-content: center;
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, chartStyle];
}

// A one-line price can clip the entire badge. Leave the shop's overflow rules
// alone and place the time just below the outermost clipped price-only wrapper.
function clippedPriceRow(source) {
  const text = source.textContent.trim();
  let row;
  const start = source.nodeType === Node.ELEMENT_NODE ? source : source.parentElement;
  for (let el = start; el && el !== document.body; el = el.parentElement) {
    if (el.childElementCount > 4 || el.textContent.trim() !== text) break;
    const style = getComputedStyle(el);
    if (style.webkitLineClamp === '1' ||
        (['hidden', 'clip'].includes(style.overflowX) && (style.whiteSpace === 'nowrap' || style.textOverflow === 'ellipsis'))) {
      row = el;
    }
  }
  return row;
}

// Some shops put a single accessible price next to the same amount drawn
// in several aria-hidden fragments. Hide both only when the values agree.
function visualCopy(row, price) {
  const visual = row?.previousElementSibling;
  if (!visual || visual.matches('a,button') || visual.querySelector('a,button,input')) return;
  if (!visual.matches('[aria-hidden="true"]') && !visual.querySelector('[aria-hidden="true"]')) return;
  const copy = priceIn(visual.textContent, configuration.plan.dollar, price.currency, { standalone: true });
  if (copy?.amount === price.amount) return visual;
}

function annotate(node) {
  const parent = node.parentElement;
  if (!parent || !node.isConnected || parent.closest(excluded)) return;
  const group = parent.closest(structured);
  if (labels.has(group || node)) return;
  // Amazon hides visual price fragments from screen readers. Use the complete
  // price as a unit and keep our label outside hidden or clipped wrappers.
  const amazon = group?.matches('.a-price');
  const swatch = amazon && group.closest('.image-swatch-button-with-slots');
  if (swatch && !group.matches('.apex-pricetopay-value')) return;
  const basis = amazon && group.closest('.basisPrice');
  const wrapper = swatch || (basis && (basis.closest('.apex-basisprice-feature') || basis));
  const container = wrapper ? wrapper.parentElement : amazon ? group : parent;
  if (container.closest('[aria-hidden="true"]')) return;
  const hint = parent.closest('[itemprop="offers"]')?.querySelector('[itemprop="priceCurrency"]')?.content;
  const split = !group && splitPrice(node, configuration.plan.dollar, hint, defaultCurrency);
  const source = split?.source || group || node;
  if (labels.has(source)) return;
  const text = amazon
    ? group.querySelector('.a-offscreen')?.textContent.trim() || group.querySelector('[aria-hidden="true"]')?.textContent || group.textContent
    : source.textContent;
  const replace = configuration.appearance?.replace === true;
  const context = replace && !group && !split ? {} : null;
  let price = split?.price || priceIn(text, configuration.plan.dollar, hint, { context, defaultCurrency });
  if (!price && hint && group?.matches('[itemprop="price"]')) {
    price = { currency: hint, amount: parseAmount(text, hint) };
  }
  if (!price) return;
  const value = estimate(price, configuration.plan, configuration.snapshot);
  if (!value) return;
  const row = !wrapper && clippedPriceRow(source);
  // Keep the badge inside the same card or link, after all price fragments.
  let anchor = wrapper || row || (split ? source.lastChild : source);
  if (anchor !== source && anchor.nextSibling?.hasAttribute?.('data-me-time')) return;
  const interactive = !swatch && !parent.closest('button,a,[role="button"],[role="radio"],label,summary');
  const host = badge(price, value, configuration.plan, interactive, configuration.appearance, context);
  if (split && !row) host.setAttribute('data-me-split', '');
  if (swatch) host.setAttribute('data-me-compact', '');
  if (group?.matches(storePrice + '[class*="Price__strikethrough__"]')) host.setAttribute('data-me-compact', 'reference');
  if (row) host.setAttribute('data-me-compact', 'row');
  fitChart(host, parent);
  let restore;
  if (replace) {
    const inside = split || group?.matches('a,button,[role="button"]');
    const visual = visualCopy(row, price);
    const showCopy = visual && conceal(visual, false);
    const showPrice = conceal(source, inside);
    restore = () => { showPrice(); showCopy?.(); };
    if (!wrapper && !row) {
      if (inside) anchor = source.lastChild;
      else if (source.nodeType === Node.TEXT_NODE) anchor = source.parentElement;
    }
  }
  labels.set(source, { host, anchor, restore });
  anchor.after(host);
}

function scan(root) {
  if (root.nodeType === Node.TEXT_NODE) return annotate(root);
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (/\d/.test(walker.currentNode.data)) annotate(walker.currentNode);
  }
}

function observe() {
  observer.observe(document.body, {
    childList: true, subtree: true, characterData: true, attributeFilter: ['aria-hidden', 'hidden'],
  });
}

const observer = new MutationObserver(records => {
  const changed = new Set();
  const scopes = new Set();
  for (const record of records) {
    if (record.type === 'childList' &&
        [...record.addedNodes, ...record.removedNodes].every(node => node.hasAttribute?.('data-me-time'))) continue;
    const element = record.type === 'characterData' ? record.target.parentElement : record.target;
    if (!element) continue;
    const group = element.closest(structured);
    const scope = group || priceScope(element, labels);
    if (scope) {
      changed.add(scope);
      if (!group) scopes.add(scope);
    } else if (record.type === 'attributes') {
      // Outside a split price, rescan only when a dialog reveals a subtree.
      if (!element.matches('[hidden],[aria-hidden="true"]')) changed.add(element);
    } else if (record.type === 'characterData') changed.add(record.target);
    else for (const added of record.addedNodes) changed.add(added);
  }
  if (!changed.size && !records.some(record => record.removedNodes.length)) return;
  // Wrapping a text node in replacement mode must not trigger our own scan.
  observer.disconnect();
  let resized = false;
  for (const [source, { host, anchor, restore }] of labels) {
    if (changed.has(source) || !source.isConnected || host.previousSibling !== anchor || insideScope(source, scopes)) {
      host.remove();
      restore?.();
      resized = true;
      labels.delete(source);
      if (source.isConnected) changed.add(source);
    }
  }
  const previous = labels.size;
  for (const node of changed) scan(node);
  if (resized) resetLayout();
  if (resized || labels.size !== previous) fitLabels(labels);
  observe();
});

async function refresh() {
  const current = ++generation;
  observer.disconnect();
  resetLayout();
  for (const { host, restore } of labels.values()) {
    host.remove();
    restore?.();
  }
  labels.clear();
  const result = await chrome.runtime.sendMessage('configuration').catch(() => null);
  if (!result || current !== generation || !document.body) return;
  configuration = result;
  setLanguage(result.language);
  defaultCurrency = document.querySelector('meta[property="product:price:currency"],meta[property="og:price:currency"]')
    ?.content.trim().toUpperCase() || (location.hostname.endsWith('.cz') ? 'CZK' : undefined);
  scan(document.body);
  fitLabels(labels);
  observe();
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message === 'hostname') respond(location.hostname);
  if (message === 'refresh') refresh();
});
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
window.addEventListener('resize', () => { resetLayout(); fitLabels(labels); });
refresh();
