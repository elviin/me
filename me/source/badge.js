import { badgeText, effort, money, monthlyPercent, monthlyShare } from './model.js';
import { direction, locale, rateLabel, t, unit } from './i18n.js';
import wordmark from './wordmark.svg';

const sheet = new CSSStyleSheet();
sheet.replaceSync(`
  :host { all:initial; display:inline; margin-inline-start:6px; }
  :host([data-me-split]) { display:inline-flex; vertical-align:middle; align-self:center; }
  :host([data-me-replace]) { margin-inline-start:0; color:inherit; font:inherit; }
  button, .chip, [popover] { font:600 12px/1.45 system-ui,sans-serif; font-variant-numeric:tabular-nums;
    text-align:start; color:#13594c; border:0; }
  button { cursor:pointer; }
  button:focus-visible { outline:2px solid #14846c; outline-offset:2px; }
  .chip { display:inline-flex; align-items:center; gap:4px; vertical-align:middle; white-space:nowrap;
    background:#def6eb; padding:3px 8px; border-radius:9px; }
  button.chip:hover,button.chip:focus-visible { background:#c7efdf; }
  .chip::before { content:''; width:14px; height:14px; flex:none;
    background:currentColor; mask:url(${JSON.stringify(wordmark)}) center / contain no-repeat; }
  .chip[data-hide-icon]::before { content:none; }
  :host([data-me-compact]) { display:block; margin:3px 0; text-align:center; }
  :host([data-me-compact]) .chip { font-size:11px; padding:2px 4px; white-space:normal; overflow-wrap:anywhere; max-width:100%; box-sizing:border-box; }
  :host([data-me-compact]:not([data-me-compact="row"])) .chip::before { display:none; }
  /* Paint after absolutely positioned, transparent copies of the price. */
  :host([data-me-compact="row"]) { position:relative; width:fit-content; max-width:100%; text-align:start; }
  :host([data-me-compact="bar"]) { text-align:start; margin:0; line-height:17px }
  :host([data-me-compact="saving"]) { display:inline; margin-inline:3px }
  :host([data-me-compact="reference"]) { display:inline-flex; margin:0 4px; align-self:center }
  :host([data-me-compact="reference"]) .chip { font-size:10px; line-height:14px; padding:0 4px; min-height:0; white-space:nowrap }
  :host([data-me-compact="bar"]) .chip, :host([data-me-compact="saving"]) .chip {
    line-height:14px; padding:1px 5px; min-height:0; white-space:nowrap;
  }
  [popover] { background:#ffecdc; color:#271c16; border-radius:18px; padding:18px 20px;
    box-shadow:0 12px 40px #29191238; width:min(272px, 85vw); box-sizing:border-box;
    overflow-wrap:anywhere; max-height:90vh; font-size:14px; font-weight:400; }
  [popover] button { position:absolute; top:6px; inset-inline-end:6px; background:none; color:inherit;
    font-size:22px; width:38px; height:38px; text-align:center; }
  small { display:block; font-size:12px; color:#934211; padding-inline-end:20px; }
  strong { display:block; font-size:30px; letter-spacing:-1px; margin:4px 0 10px; text-wrap:balance; }
  .range { width:min(360px, 100vw - 24px); }
  .range strong { font-size:22px; line-height:1.25; letter-spacing:-.5px; }
  [dir=rtl] strong { letter-spacing:normal; }
  div { display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px; margin:7px 0; }
  b { font-weight:650; margin-inline-start:auto; text-align:end; }
  .balance-bar { display:grid; height:5px; background:#e9ceb9; margin:12px 0 10px; border-radius:5px; overflow:hidden; }
  .balance-bar > span { grid-area:1 / 1; min-width:1px; max-width:100%; border-radius:inherit; background:#a34a10; }
  .balance-bar > span + span { opacity:.45; }
  @media(prefers-color-scheme:dark) {
    [popover] { background:#3b2a20; color:#fff8f2; }
    small { color:#f1b689; }
    .balance-bar { background:#695040; }
    .balance-bar > span { background:#f1ad79; }
    .chip { background:#173f39;color:#b8f5de; }
    button.chip:hover,button.chip:focus-visible { background:#21574e; } }
  @media(pointer:coarse) { button.chip { min-height:32px; } }
`);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function range(item, format) {
  const lower = format(item);
  if (!item.upper) return lower;
  const upper = format(item.upper);
  return lower === upper ? lower : lower + ' – ' + upper;
}

function details(price, value, plan) {
  const panel = document.createElement('section');
  if (value.upper) panel.className = 'range';
  panel.popover = 'auto';
  panel.lang = locale;
  panel.dir = direction;
  panel.setAttribute('aria-label', t('breakdown'));
  const close = element('button', '×');
  close.type = 'button';
  close.setAttribute('aria-label', t('close'));
  close.onclick = () => panel.hidePopover();
  const original = range(price, p => money(p.amount, p.currency, value.date ? 'code' : 'symbol'));
  const title = value.date ? original + ' ≈ ' + range(value, v => money(v.amount, plan.currency)) : original;
  const total = range(value, v => effort(v.minutes, plan));
  panel.append(close, element('small', title), element('strong', total + (price.monthly ? t('monthSuffix') : '')));
  if ((value.upper ?? value).minutes >= plan.total / plan.workdays) {
    panel.append(element('small', t('perMonth', { value: unit(plan.workdays, 'day', false) })));
  }
  function row(label, text) {
    const line = element('div', label);
    line.append(element('b', text));
    panel.append(line);
  }
  const work = v => Math.round(v.minutes * plan.workShare);
  const commute = v => Math.round(v.minutes) - work(v);
  const hasCommute = commute(value) || (value.upper && commute(value.upper));
  if (!value.upper || hasCommute) row(t('work'), range(value, v => effort(work(v), plan)));
  if (hasCommute) row(t('commuting'), range(value, v => effort(commute(v), plan)));
  if (price.monthly) row(t('annual'), effort(12 * value.minutes, plan));
  const bar = document.createElement('span');
  bar.className = 'balance-bar';
  bar.setAttribute('aria-hidden', 'true');
  for (const endpoint of value.upper ? [value, value.upper] : [value]) {
    const fill = document.createElement('span');
    fill.style.width = monthlyPercent(endpoint.minutes, plan) + '%';
    bar.append(fill);
  }
  panel.append(bar);
  row(t('ofBalance'), range(value, v => monthlyShare(v.minutes, plan)));
  if (value.date) panel.append(element('small', rateLabel(value.date)));
  return panel;
}

const fonts = {
  system: 'system-ui, sans-serif',
  arial: 'Arial, sans-serif',
  verdana: 'Verdana, sans-serif',
  georgia: 'Georgia, serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};

function foreground(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
}

export function styleBadge(chip, appearance) {
  const { color, font, size } = appearance ?? {};
  chip.toggleAttribute('data-hide-icon', appearance?.showIcon === false);
  if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) {
    chip.style.backgroundColor = color;
    chip.style.color = foreground(color);
  } else {
    chip.style.backgroundColor = '';
    chip.style.color = '';
  }
  chip.style.fontFamily = Object.hasOwn(fonts, font) ? fonts[font] : '';
  chip.style.fontSize = ['10', '12', '14', '16', '18'].includes(size) ? size + 'px' : '';
}

export function badge(price, value, plan, interactive, appearance, context) {
  const host = document.createElement('span');
  host.setAttribute('data-me-time', '');
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.adoptedStyleSheets = [sheet];
  const summary = range(value, v => badgeText(v.minutes, plan, appearance?.mode, price.monthly && !context?.after));
  const share = appearance?.mode === 'share';
  const canExpand = interactive && Boolean(host.showPopover);
  const chip = element(canExpand ? 'button' : 'span', summary);
  chip.lang = locale;
  chip.dir = direction;
  chip.className = 'chip';
  styleBadge(chip, appearance);
  shadow.append(chip);
  if (appearance?.replace) {
    host.setAttribute('data-me-replace', '');
    if (context?.before) shadow.prepend(context.before);
    if (context?.after) shadow.append(context.after);
  }
  const shareText = share && t('shareValue', { share: range(value, v => monthlyShare(v.minutes, plan)) });
  const time = range(value, v => effort(v.minutes, plan));
  const interval = value => price.monthly ? t('perMonth', { value }) : value;
  if (!canExpand) {
    chip.title = (share ? shareText + ' · ' : '') +
      interval(t('workCommute', { time })) +
      (value.date ? ' · ' + rateLabel(value.date) : '');
    return host;
  }
  chip.type = 'button';
  const description = shareText || t('workTravel', { time });
  chip.setAttribute('aria-label', t('showBreakdown', { value: interval(description) }));
  chip.setAttribute('aria-expanded', 'false');
  let panel;
  chip.onclick = event => {
    event.stopPropagation();
    if (!panel) {
      panel = details(price, value, plan);
      shadow.append(panel);
      panel.addEventListener('toggle', () => chip.setAttribute('aria-expanded', String(panel.matches(':popover-open'))));
    }
    if (panel.matches(':popover-open')) return panel.hidePopover();
    panel.showPopover();
    const rect = chip.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, innerWidth - panel.offsetWidth - 8));
    const top = rect.bottom + panel.offsetHeight + 16 <= innerHeight ? rect.bottom + 8 : rect.top - panel.offsetHeight - 8;
    panel.style.inset = Math.max(8, top) + 'px auto auto ' + left + 'px';
    panel.style.margin = '0';
    panel.querySelector('button').focus({ preventScroll: true });
  };
  return host;
}
