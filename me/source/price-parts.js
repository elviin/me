import { priceIn } from './prices.js';

// A rotating digit is a clipped stack of 0–9. Read its target offset, never
// the concatenation of all ten digits. An empty string means it's unsettled.
export function rollingText(root) {
  if (root.childElementCount < 2 || root.childElementCount > 24 ||
      root.firstElementChild.getAttribute('aria-hidden') !== 'true') return null;
  let text = '';
  let rolling = false;
  let settled = true;
  for (const column of root.children) {
    if (column.getAttribute('aria-hidden') !== 'true' || column.childElementCount !== 1) return null;
    const strip = column.firstElementChild;
    if (!strip.childElementCount) {
      const symbol = strip.textContent.trim();
      if (!symbol || symbol.length > 4) return null;
      text += symbol;
      continue;
    }
    if (strip.childElementCount !== 10 || !['hidden', 'clip'].includes(getComputedStyle(column).overflowY)) return null;
    for (let i = 0; i < 10; i++) {
      if (strip.children[i].textContent.trim() !== String(i)) return null;
    }
    rolling = true;
    const offset = strip.style.transform.match(/^translateY\((-?\d+(?:\.\d+)?)%\)$/);
    const digit = offset && -Number(offset[1]) / 100;
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) settled = false;
    else text += digit;
  }
  // Timers and percentage counters use the same animation.
  if (!rolling || !/[\p{Sc}\p{L}]/u.test(text)) return null;
  return settled ? text : '';
}

// Only combine a small run of formatting elements. Never walk across links,
// table cells, form controls or product cards looking for a currency symbol.
const inline = 'span,b,strong,em,i,small,sup,bdi,wbr';

function* containers(root) {
  for (let i = 0; i < 3 && root && root !== document.body; i++, root = root.parentElement) {
    yield root;
    if (!root.matches(inline)) break;
  }
}

function readParts(root) {
  if (root.childNodes.length < 2 || root.childNodes.length > 12) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let prefix;
  let text = '';
  let parts = 0;
  let visited = 0;
  while (walker.nextNode()) {
    if (++visited > 16) return null;
    const node = walker.currentNode;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.hasAttribute('data-me-time')) continue;
      // A guarantee logo can precede a price, but never join digits across it.
      if (!parts && node.parentElement === root && node.matches('img')) {
        prefix = node;
        continue;
      }
      if (!node.matches(inline) || node.matches('[hidden],[aria-hidden="true"],[contenteditable],[role="link"],[role="button"]')) return null;
      continue;
    }
    if (node.length > 64) return null;
    const part = node.data.trim();
    if (!part) continue;
    // Keep a separate price caption in the page, including in replacement mode.
    if (!parts && /^(?:cena|price|preis|prix|precio|价格|السعر)\s*[:：]?$/iu.test(part)) {
      const caption = node.parentElement === root ? node : node.parentElement;
      if (caption.parentElement === root && caption.textContent.trim() === part) {
        prefix = caption;
        continue;
      }
    }
    // Two adjacent numbers could be a quantity and a price. Require an
    // explicit separator or two superscript cents before combining them.
    if (/[\d٠-٩۰-۹]$/.test(text) && /^[\d٠-٩۰-۹]/.test(part)) {
      if (!node.parentElement.matches('sup') || !/^[\d٠-٩۰-۹]{2}$/.test(part)) return null;
      text += text.includes(',') ? '.' : ',';
    }
    if (/^(ab|from)$/i.test(text)) text += ' ';
    text += part;
    parts++;
  }
  return parts > 1 ? { text, prefix } : null;
}

export function splitPrice(node, dollar, hint, defaultCurrency, language) {
  if (node.length > 64 || !/[\d٠-٩۰-۹]/.test(node.data)) return null;
  for (const root of containers(node.parentElement)) {
    const parts = readParts(root);
    if (!parts) continue;
    const price = priceIn(parts.text, dollar, hint, { standalone: true, defaultCurrency, language });
    if (price) return { source: root, price, prefix: parts.prefix };
  }
  return null;
}

// A change to just the currency or cents can invalidate the entire price.
export function priceScope(element, labels) {
  let scope;
  for (const root of containers(element)) {
    if (labels.has(root)) return root;
    if (readParts(root)) scope = root;
  }
  return scope;
}

// An existing whole-price label may now be part of a larger price, e.g.
// when a shop appends superscript cents after rendering the whole amount.
export function insideScope(source, scopes) {
  if (!scopes.size) return false;
  for (const root of containers(source.parentElement)) {
    if (scopes.has(root)) return true;
  }
  return false;
}
