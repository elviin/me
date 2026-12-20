import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const wordmark = await readFile('source/wordmark.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  async function render(path, size, color, app = false) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>
      body { margin:0; display:grid; place-items:center; height:100vh; background:${app ? '#211915' : 'transparent'} }
      svg { width:${app ? 80 : 100}%; display:block }
    </style>` + wordmark.replace('#F97316', color));
    await page.screenshot({ path, omitBackground: !app });
  }
  for (const size of [16, 32, 48, 128]) {
    await render(`source/icon-${size}.png`, size, '#F97316');
    await render(`source/toolbar/light/icon-${size}.png`, size, '#B94905');
    await render(`source/toolbar/dark/icon-${size}.png`, size, '#FF994D');
  }
  await render('safari/icon-1024.png', 1024, '#F97316', true);
} finally {
  await browser.close();
}
