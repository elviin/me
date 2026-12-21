import { compact } from './placement.js';

export const ignoredMarkup = '.aok-offscreen';
const storePrice = 'span[class*="Price__price__"]';
export const structured = '[itemprop="price"],.a-price,' + storePrice;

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
    if (swatch && !group.matches('.apex-pricetopay-value')) return null;
    const basis = group.closest('.basisPrice');
    const wrapper = swatch || basis?.closest('.apex-basisprice-feature') || basis;
    return {
      wrapper,
      visibilityRoot:wrapper ? wrapper.parentElement : group,
      text:group.querySelector('.a-offscreen')?.textContent.trim() ||
        group.querySelector('[aria-hidden="true"]')?.textContent || group.textContent,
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
