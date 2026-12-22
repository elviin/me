// Capture the uploaded ZIP's UI, never a simulation of its badges.
import { mkdir, readFile } from 'node:fs/promises';
import { openPackage, sample, shop } from '../test/release/fixture.js';

const root = '../store/chrome/';
const shots = root + 'screenshots/';
const promos = root + 'promotional-assets/';
await mkdir(shots, {recursive:true});
await mkdir(promos, {recursive:true});
const { context, set, base, close } = await openPackage();
try {
  const page = await context.newPage();
  const appearance = { mode:'time', size:'18', color:'#ffe19c', padding:140, radius:12 };
  await set({ profile:{ ...sample, trips:20, minutes:60 }, appearance });
  async function capture(view, name) {
    await page.goto(shop + '?view=' + view);
    const badge = page.locator('main [data-me-time]');
    await badge.nth(view === 'product' ? 0 : view === 'sale' ? 5 : 2).waitFor();
    if (view === 'product') await badge.click();
    await page.screenshot({path:shots + name + '.png'});
  }
  await capture('collection','01-work-time');
  await capture('product','02-breakdown');
  await capture('sale','03-sale');
  await set({ appearance:{ ...appearance, mode:'share', color:'#b8f1d8' } });
  await capture('collection','04-budget');
  await page.emulateMedia({ colorScheme:'dark' });
  await page.goto(base + '/options.html');
  await page.locator('#settings').waitFor();
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#settings').offsetTop - 32));
  await page.screenshot({path:shots + '05-settings.png'});

  // Locale-neutral promotional artwork. An orange price tag becomes a clock.
  await page.goto('about:blank');
  const mark = await readFile('source/wordmark.svg','utf8');
  for (const [width, height, file] of [[440,280,'small'],[1400,560,'marquee']]) {
    const wide = width > 440;
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>
      body {margin:0; background:#231a16; overflow:hidden}
      .mark { position:absolute; width:${wide ? 33 : 37}%; left:${wide ? 11 : 7}%; top:50%; transform:translateY(-50%) }
      .mark svg { display:block }
      .dial { position:absolute; width:${wide ? 41 : 56}%; right:${wide ? 6 : 0}%; top:50%; transform:translateY(-50%) }
      .rings { position:absolute; width:95vw; height:95vw; right:-21vw; top:50%; transform:translateY(-50%); background:repeating-radial-gradient(circle,#493127 0 1px,transparent 2px 6%); mask-image:radial-gradient(black 36%,transparent 71%) }
      </style><div class="rings"></div><div class="mark">${mark}</div>
      <svg class="dial" viewBox="0 0 500 500">
        <g transform="rotate(-13 250 250)">
          <path d="M253 104Q269 104 281 116L401 230Q423 251 401 273L281 386Q269 398 253 398H90Q60 398 60 368V134Q60 104 90 104Z" fill="#fc7418"/>
          <circle cx="366" cy="250" r="20" fill="#231a16"/>
          <path d="M370 245C434 220 451 300 482 263" fill="none" stroke="#ffd99c" stroke-width="8" stroke-linecap="round"/>
        </g>
        <circle cx="193" cy="262" r="112" fill="#fff3dc"/>
        ${Array.from({ length:12 }, (_,i) => '<path transform="rotate(' + i * 30 + ' 193 262)" d="M193 168v9" stroke="#7d5847" stroke-width="6" stroke-linecap="round"/>').join('')}
        <path d="M149 226L193 262L249 213" fill="none" stroke="#231a16" stroke-width="14" stroke-linecap="round"/>
        <circle cx="193" cy="262" r="11" fill="#fc7418"/>
      </svg>`);
    await page.screenshot({path:promos + file + '.png'});
  }
} finally {
  await close();
}
