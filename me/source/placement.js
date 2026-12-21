// Presentation changes are confined to the price and its nearest containers.
// Never change a carousel's width or its scrolling behaviour.
export const compact = { swatch:'', row:'row', reference:'reference', bar:'bar', saving:'saving' };
const style = new CSSStyleSheet();
style.replaceSync(`
  [data-me-original] { display:none !important }
  [data-me-grow] { height:auto !important; max-height:none !important; flex-shrink:0 !important }
  [data-me-wrap] { flex-wrap:wrap !important }
  /* Use the chart's vertical padding while a label is present, leaving
     its data-driven width alone. This also applies inside open roots. */
  .box24Bar:has(> .box24Label > [data-me-compact="${compact.bar}"]) {
    padding-block: 0 !important;
    display: grid !important;
    align-content: center;
  }
`);

function installStyles(node) {
  const root = node.getRootNode();
  if (!root.adoptedStyleSheets.includes(style)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, style];
}

export function setCompact(host, mode, parent) {
  if (mode === undefined) return;
  if (mode === compact.bar) installStyles(parent);
  host.dataset.meCompact = mode;
}

// Keep original text nodes intact so a shop can still update them. Leave
// links, buttons and surrounding content in the page's own DOM.
export function conceal(source, inside, prefix) {
  installStyles(source);
  const undo = [];
  const nodes = inside ? [...source.childNodes] : [source];
  if (prefix) nodes.splice(0, nodes.indexOf(prefix) + 1);
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.data.trim()) continue;
      const span = document.createElement('span');
      span.setAttribute('data-me-original', '');
      node.before(span);
      span.append(node);
      undo.push(() => span.replaceWith(...span.childNodes));
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      node.setAttribute('data-me-original', '');
      undo.push(() => node.removeAttribute('data-me-original'));
    }
  }
  return () => { for (const restore of undo) restore(); };
}

const grown = new Set();
const wrapped = new Set();
const stacked = new Set();
let frame;

export function resetLayout() {
  cancelAnimationFrame(frame);
  frame = null;
  for (const el of grown) el.removeAttribute('data-me-grow');
  for (const el of wrapped) el.removeAttribute('data-me-wrap');
  for (const el of stacked) el.removeAttribute('data-me-compact');
  grown.clear();
  wrapped.clear();
  stacked.clear();
}

function mark(el, attr, set) {
  installStyles(el);
  el.setAttribute(attr, '');
  set.add(el);
}

// Measure after insertion. Only stack labels that exceed a nearby clipping
// edge, then free vertical space from the inside out on subsequent frames.
export function fitLabels(labels) {
  if (frame || !labels.size) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    const changes = [];
    for (const { host } of labels.values()) {
      if (host.hasAttribute('data-me-compact') && host.dataset.meCompact !== compact.row) continue;
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      let flex;
      let box = host.parentElement;
      for (let i = 0; i < 5 && box && box !== document.body; i++, box = box.parentElement) {
        const css = getComputedStyle(box);
        if (css.display.includes('flex') && css.flexDirection.startsWith('row') && css.flexWrap === 'nowrap') flex ??= box;
        const clipX = ['hidden', 'clip'].includes(css.overflowX);
        const clipY = ['hidden', 'clip'].includes(css.overflowY);
        if (!clipX && !clipY) continue;
        const bounds = box.getBoundingClientRect();
        if (bounds.width > 500 || !bounds.width || box.scrollWidth > bounds.width * 2.5) break;
        if (clipX && (rect.right > bounds.right + 1 || rect.left < bounds.left - 1) && !host.hasAttribute('data-me-compact')) {
          changes.push(() => {
            host.dataset.meCompact = compact.row;
            stacked.add(host);
            if (flex) mark(flex, 'data-me-wrap', wrapped);
          });
          break;
        }
        if (clipY && rect.bottom > bounds.bottom + 1 && bounds.height < 500 && !grown.has(box)) {
          const target = box;
          changes.push(() => mark(target, 'data-me-grow', grown));
          break;
        }
      }
    }
    for (const change of changes) change();
    if (changes.length) fitLabels(labels);
  });
}
