import { messages } from './i18n.js';

const fonts = {
  system: 'system-ui, sans-serif',
  arial: 'Arial, sans-serif',
  verdana: 'Verdana, sans-serif',
  georgia: 'Georgia, serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
};

const sizes = ['10', '12', '14', '16', '18'];
const maxOpacity = 100;
const maxPadding = 200;

export function setupBadgeControls(font, size, opacity, padding) {
  for (const [key, css] of Object.entries(fonts)) {
    const translated = key === 'system' || key === 'mono';
    const option = new Option(translated ? messages.en[key] : css.split(',')[0], key);
    if (translated) option.dataset.i18n = key;
    font.add(option);
  }
  const auto = new Option(messages.en.auto, 'auto');
  auto.dataset.i18n = 'auto';
  size.add(auto);
  for (const px of sizes) size.add(new Option(px + ' px', px));
  opacity.max = maxOpacity;
  padding.max = maxPadding;
}

function foreground(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
}

export function badgeStyle(appearance) {
  const { color, textColor, opacity, padding } = appearance ?? {};
  const valid = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const percent = (value, max) => Number.isInteger(value) && value >= 0 && value <= max ? value : 100;
  return {
    color: valid(color) ? color : '',
    textColor: valid(textColor) ? textColor : '',
    opacity: percent(opacity, maxOpacity),
    padding: percent(padding, maxPadding),
  };
}

export function styleBadge(chip, appearance) {
  const { font, size } = appearance ?? {};
  const { color, textColor, opacity, padding } = badgeStyle(appearance);
  chip.toggleAttribute('data-hide-icon', appearance?.showIcon === false);
  chip.style.setProperty('--me-pad-x', 8 * padding / 100 + 'px');
  chip.style.setProperty('--me-pad-y', 3 * padding / 100 + 'px');
  chip.style.backgroundColor = opacity === 100 ? color
    : `color-mix(in srgb, ${color || 'var(--me-mint)'} ${opacity}%, transparent)`;
  chip.style.color = textColor || (color ? foreground(color) : '');
  chip.style.fontFamily = Object.hasOwn(fonts, font) ? fonts[font] : '';
  chip.style.fontSize = sizes.includes(size) ? size + 'px' : '';
}
