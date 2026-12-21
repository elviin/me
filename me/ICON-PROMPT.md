# ME icon replacement prompt

Use my supplied artwork to update the stylized ME currency symbol in `me/source/wordmark.svg`. Keep the horizontal strokes and preserve the orange fill `#F97316`. Use self-contained vector paths with a 58 × 38 viewBox. The popup, settings, Safari welcome screen and price badges all use this master. Keep the letters recognizable in a single colour at 14 pixels wide.

Keep the gap between the M and E transparent and parallel to the M’s inner diagonal.

From `me/`, run `node scripts/icons.js` to generate these sRGB PNGs and `npm run playground` to update the demo.

- Export transparent 16, 32, 48 and 128 pixel squares as `source/icon-{size}.png`.
- Export matching toolbar sizes in `source/toolbar/light/` and `source/toolbar/dark/`, with a darker orange on light backgrounds and a brighter orange on dark backgrounds.
- Export an opaque 1024 × 1024 square for iOS at `safari/icon-1024.png`. Keep the full-bleed background and square corners.

Verify dimensions and transparency. Check the mark at actual size on light and dark toolbars and on the smallest time and percentage badges.
