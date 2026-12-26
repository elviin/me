import { badge } from './badge.js';
import { setLanguage } from './i18n.js';
import { createEstimator } from './model.js';
import { sameRates } from './rates.js';
import { priceIn, parseAmount } from './prices.js';
import { insideScope, priceScope, rollingText, splitPrice } from './price-parts.js';
import { ignoredMarkup, labelledButton, pageCurrency, shopMarkup, structured, watchStrikethrough } from './shop-markup.js';
import { compact, conceal, fitLabels, resetLayout, setCompact } from './placement.js';

const excluded = 'script,style,noscript,textarea,input,select,template,code,pre,svg,canvas,[hidden],[contenteditable]:not([contenteditable="false"]),[role="textbox"],[data-me-time],' + ignoredMarkup;
const labels = new Map();
const shadowRoots = new Set();
const rollingRoots = new Set();
let configuration;
let defaultCurrency;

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
  const text = visual.textContent.replace(/\s+/g, ' ').replace(/ ?([.,]) ?/g, '$1');
  const copy = priceIn(text, configuration.plan.dollar, price.currency, { standalone: true, language: priceLanguage(visual) });
  if (copy?.amount === price.amount) return visual;
}

// Some stores exclude the visible amount from the accessibility tree.
// A crossed-out amount can share a price wrapper with a discount percentage.
// Parse only the amount and anchor outside the hidden wrapper.
const priceMarker = '[itemprop="price"],[class*="price" i],[data-testid*="price" i]';
function visiblePrice(el, wrapper) {
  // A promotion can group a standalone price with coupon instructions.
  // Never treat an entire hidden page or carousel as a price wrapper.
  const promotion = wrapper.matches('[class*="discount" i]') && el.matches(priceMarker) &&
    (el.parentElement === wrapper || el.parentElement?.parentElement === wrapper);
  if (!promotion && (!wrapper.matches(priceMarker) || (el !== wrapper && !el.matches('del,s,strike')))) return false;
  if (el.childElementCount || !el.getClientRects().length) return false;
  const css = getComputedStyle(el);
  if (css.visibility !== 'visible' || css.opacity === '0') return false;
  if (wrapper !== el && getComputedStyle(wrapper).opacity === '0') return false;
  const text = el.textContent.trim();
  if (!priceIn(text, configuration.plan.dollar, undefined, { standalone: true, language: priceLanguage(el) })) return false;
  // Prefer a matching accessible sibling that the regular scan will annotate.
  return ![wrapper.previousElementSibling, wrapper.nextElementSibling].some(sibling =>
    sibling && !sibling.matches('[aria-hidden="true"],[hidden]') && sibling.textContent.trim() === text);
}

// Element.closest stops at a shadow boundary. A price can still be inside a
// link or an excluded control in the component's enclosing document.
function within(element, selector) {
  for (let el = element; el; el = el.getRootNode().host) {
    if (el.closest(selector)) return true;
  }
  return false;
}

function priceLanguage(element) {
  for (let el = element; el; el = el.getRootNode().host) {
    const owner = el.closest('[lang]');
    if (owner) return owner.getAttribute('lang');
  }
}

// A clipped variant button can own two passive badges. Keep the button as
// their stable anchor even when the shop replaces either price independently.
function insertionPoint(anchor, swatchSlot) {
  const next = anchor.nextSibling;
  return swatchSlot === 'former' && next?.dataset?.meSwatch === 'current' ? next : anchor;
}

// Start one lookup on the first foreign price, including dynamically added
// prices. A settings change or a newer broadcast supersedes the pending reply.
function waitForRates(node) {
  const current = configuration;
  if (!current.waiting) {
    current.waiting = new Set();
    current.requestRates().catch(() => null).then(snapshot => {
      if (current === configuration && current.waiting) updateRates(snapshot);
    });
  }
  current.waiting.add(node);
}

function annotate(node, rolled) {
  const parent = rolled ? node : node.parentElement;
  if (!parent || !node.isConnected || parent.closest(excluded)) return;
  const group = rolled ? node : parent.closest(structured);
  if (labels.has(group || node)) return;
  const markup = shopMarkup(parent, group);
  if (!markup) return;
  let { wrapper } = markup;
  const hidden = (markup.visibilityRoot ?? parent).closest('[aria-hidden="true"]');
  let payment;
  if (hidden) {
    payment = labelledButton(hidden, parent);
    if (payment) wrapper = payment;
    else if (visiblePrice(parent, hidden)) wrapper = hidden;
    else return;
    if (wrapper.parentElement?.closest('[aria-hidden="true"]')) return;
  }
  const hint = parent.closest('[itemprop="offers"]')?.querySelector('[itemprop="priceCurrency"]')?.content;
  const language = priceLanguage(parent);
  const split = !group && splitPrice(node, configuration.plan.dollar, hint, defaultCurrency, language);
  const source = split?.source || group || node;
  if (labels.has(source)) return;
  const text = markup.text ?? rolled ?? source.textContent;
  const replace = configuration.appearance?.replace === true;
  const context = replace && !group && !split ? {} : null;
  let price = split?.price || priceIn(text, configuration.plan.dollar, hint, { context, defaultCurrency, language, standalone: !!rolled });
  if (!price && hint && group?.matches('[itemprop="price"]')) {
    price = { currency: hint, amount: parseAmount(text, hint) };
  }
  if (!price) return;
  if (markup.monthly) price.monthly = true;
  // priceIn only accepts ranges whose endpoints share one currency.
  if (configuration.requestRates && price.currency !== configuration.plan.currency) {
    waitForRates(node);
    return;
  }
  const value = configuration.estimate(price);
  if (!value) return;
  const row = !wrapper && clippedPriceRow(source);
  // Keep the badge inside the same card or link, after all price fragments.
  let anchor = wrapper || row || (split ? source.lastChild : source);
  const next = insertionPoint(anchor, markup.swatchSlot).nextSibling;
  if (anchor !== source && next?.hasAttribute?.('data-me-time') &&
      !(markup.swatchSlot === 'current' && next.dataset.meSwatch === 'former')) return;
  const interactive = !markup.passive && !payment && !within(parent, 'button,a,[role="button"],[role="radio"],label,summary');
  const { host, setFormer } = badge(price, value, configuration.plan, interactive, configuration.appearance, context);
  if (markup.swatchSlot) host.dataset.meSwatch = markup.swatchSlot;
  if (split && !row) host.setAttribute('data-me-split', '');
  setCompact(host, row || payment ? compact.row : markup.mode, parent);
  const visual = visualCopy(row, price);
  const stopWatching = watchStrikethrough(markup.visible || visual || parent, setFormer);
  let restore = stopWatching;
  if (replace) {
    const inside = split || group?.matches('a,button,[role="button"]');
    const showCopy = visual && conceal(visual, false);
    const showPrice = conceal(source, inside, split?.prefix);
    restore = () => { stopWatching(); showPrice(); showCopy?.(); };
    if (!wrapper && !row) {
      if (inside) anchor = source.lastChild;
      else if (source.nodeType === Node.TEXT_NODE) anchor = source.parentElement;
    }
  }
  labels.set(source, { host, anchor, restore });
  insertionPoint(anchor, markup.swatchSlot).after(host);
}

function scan(root) {
  if (root.nodeType === Node.TEXT_NODE) return annotate(root);
  if (!(root instanceof ShadowRoot) && (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded))) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  do {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) {
      if (/[\d٠-٩۰-۹]/.test(node.data)) annotate(node);
    } else if (node.shadowRoot && !within(node, excluded + ',[aria-hidden="true"]')) {
      shadowRoots.add(node.shadowRoot);
      scan(node.shadowRoot);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const rolled = rollingText(node);
      if (rolled !== null) {
        rollingRoots.add(node);
        if (rolled) annotate(node, rolled);
      }
    }
  } while (walker.nextNode());
}

function observe() {
  const options = {
    childList: true, subtree: true, characterData: true, attributeFilter: ['aria-hidden', 'hidden', 'data-a-strike'],
  };
  observer.observe(document.body, options);
  // Subtree observation doesn't cross shadow boundaries.
  for (const root of shadowRoots) {
    if (root.isConnected) observer.observe(root, options);
    else shadowRoots.delete(root);
  }
  // Only watch inline styles inside known digit stacks.
  for (const root of rollingRoots) {
    if (root.isConnected) observer.observe(root, { subtree: true, attributeFilter: ['style'] });
    else rollingRoots.delete(root);
  }
}

const observer = new MutationObserver(records => {
  const changed = new Set();
  const scopes = new Set();
  for (const record of records) {
    if (record.type === 'childList' &&
        [...record.addedNodes, ...record.removedNodes].every(node => node.hasAttribute?.('data-me-time'))) continue;
    if (record.target instanceof ShadowRoot) {
      for (const added of record.addedNodes) changed.add(added);
      continue;
    }
    const element = record.type === 'characterData' ? record.target.parentElement : record.target;
    if (!element) continue;
    if (rollingRoots.size) {
      const column = element.closest('[aria-hidden="true"]');
      const root = column?.parentElement;
      if (rollingRoots.has(root)) {
        changed.add(root);
        continue;
      }
    }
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
    const misplaced = host.previousSibling !== insertionPoint(anchor, host.dataset.meSwatch);
    if (changed.has(source) || !source.isConnected || misplaced || insideScope(source, scopes)) {
      host.remove();
      restore();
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

export function clearBadges() {
  observer.disconnect();
  shadowRoots.clear();
  rollingRoots.clear();
  resetLayout();
  for (const { host, restore } of labels.values()) {
    host.remove();
    restore();
  }
  labels.clear();
  configuration = undefined;
}

export function updateRates(snapshot) {
  if (!configuration) return;
  const { waiting, requestRates, plan } = configuration;
  // Pages that haven't encountered a foreign price need no rate updates.
  if (requestRates && !waiting) return;
  if (!waiting) {
    if (sameRates(configuration.snapshot, snapshot)) return;
    const updated = { ...configuration, snapshot };
    clearBadges();
    showBadges(updated);
    return;
  }
  configuration.waiting = null;
  configuration.requestRates = null;
  configuration.snapshot = snapshot;
  if (!snapshot) return;
  configuration.estimate = createEstimator(plan, snapshot);
  // Re-read only deferred nodes. Prices may have changed during the request.
  observer.disconnect();
  for (const node of waiting) if (node.isConnected) scan(node);
  fitLabels(labels);
  observe();
}

export function showBadges(result, requestRates) {
  if (!result?.plan || !document.body) return;
  configuration = { ...result, requestRates, estimate:createEstimator(result.plan, result.snapshot) };
  setLanguage(result.language);
  defaultCurrency = pageCurrency();
  scan(document.body);
  fitLabels(labels);
  observe();
}

window.addEventListener('resize', () => { resetLayout(); fitLabels(labels); });
