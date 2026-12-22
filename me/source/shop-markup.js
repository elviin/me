import { compact } from './placement.js';

export const ignoredMarkup = '.aok-offscreen';
const storePrice = 'span[class*="Price__price__"]';
export const structured = '[itemprop="price"],.a-price,' + storePrice;

// Some stores draw the line with a pseudo-element instead of text-decoration.
const formerPrice = 'del,s,strike,[data-a-strike="true"],.a-text-strike,' +
  storePrice + '[class*="Price__strikethrough__"]';

// Text decorations propagate from wrappers even though textDecorationLine
// itself isn't inherited. Follow the price even if its badge sits elsewhere.
export function watchStrikethrough(price, setFormer) {
  const path = [];
  let former = false;
  function update() {
    const struck = path.some(el => el.matches(formerPrice) ||
      getComputedStyle(el).textDecorationLine.includes('line-through'));
    if (struck === former) return;
    former = struck;
    setFormer(former);
  }
  const observer = new MutationObserver(update);
  for (let el = price; el && el !== document.body; el = el.parentElement || el.getRootNode().host) {
    path.push(el);
    observer.observe(el, { attributeFilter:['class', 'style', 'data-a-strike'] });
  }
  update();
  return () => observer.disconnect();
}

// A visible payment option can be aria-hidden while supplying the adjacent
// input's accessible name. Keep the badge outside both the name and hit area.
export function labelledButton(label, parent) {
  if (!label.id) return;
  const input = label.previousElementSibling;
  if (!input?.matches('input[type="submit"],input[type="button"]') ||
      !input.getAttribute('aria-labelledby')?.split(/\s+/).includes(label.id)) return;
  if (!parent.getClientRects().length) return;
  return label.closest('.a-button') || label.closest('.a-button-inner') || label;
}

export function pageCurrency() {
  return document.querySelector('meta[property="product:price:currency"],meta[property="og:price:currency"]')
    ?.content.trim().toUpperCase() || (location.hostname.endsWith('.cz') ? 'CZK' : undefined);
}

// Return null for intentionally skipped fragments. Otherwise describe only
// the differences from the ordinary price, visibility and placement rules.
export function shopMarkup(parent, group) {
  if (group?.matches('.a-price')) {
    const swatch = group.closest('.image-swatch-button-with-slots');
    let swatchSlot;
    if (swatch) {
      if (group.matches('.apex-pricetopay-value')) swatchSlot = 'current';
      else if (group.matches('.apex-basisprice-value[data-a-strike="true"]')) swatchSlot = 'former';
      else return null;
    }
    const basis = group.closest('.basisPrice');
    const wrapper = swatch || basis?.closest('.apex-basisprice-feature') || basis;
    const visible = group.querySelector('[aria-hidden="true"]');
    return {
      wrapper,
      swatchSlot,
      visible,
      visibilityRoot:wrapper ? wrapper.parentElement : group,
      text:group.querySelector('.a-offscreen')?.textContent.trim() ||
        visible?.textContent || group.textContent,
      passive:!!swatch,
      mode:swatch ? compact.swatch : undefined,
    };
  }
  if (group?.matches(storePrice + '[class*="Price__strikethrough__"]')) return { mode:compact.reference };
  if (parent.matches('.box24SavingInfo .slogan .price')) return { mode:compact.saving };
  if (parent.matches('.box24Bar > .box24Label')) return { mode:compact.bar };
  if (parent.matches('.data-monatsrate')) return { monthly:true, mode:compact.row };
  return {};
}
