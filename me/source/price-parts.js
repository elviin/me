import { priceIn } from './prices.js';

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
  let text = '';
  let parts = 0;
  let visited = 0;
  while (walker.nextNode()) {
    if (++visited > 16) return null;
    const node = walker.currentNode;
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.hasAttribute('data-me-time')) continue;
      if (!node.matches(inline) || node.matches('[hidden],[aria-hidden="true"],[contenteditable],[role="link"],[role="button"]')) return null;
      continue;
    }
    if (node.length > 64) return null;
    const part = node.data.trim();
    if (!part) continue;
    // Two adjacent numbers could be a quantity and a price. Require an
    // explicit separator or two superscript cents before combining them.
    if (/\d$/.test(text) && /^\d/.test(part)) {
      if (!node.parentElement.matches('sup') || !/^\d{2}$/.test(part)) return null;
      text += text.includes(',') ? '.' : ',';
    }
    if (/^(ab|from)$/i.test(text)) text += ' ';
    text += part;
    parts++;
  }
  return parts > 1 ? text : null;
}

export function splitPrice(node, dollar, hint, defaultCurrency) {
  if (node.length > 64 || !/\d/.test(node.data)) return null;
  for (const root of containers(node.parentElement)) {
    const price = priceIn(readParts(root), dollar, hint, { standalone: true, defaultCurrency });
    if (price) return { source: root, price };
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
