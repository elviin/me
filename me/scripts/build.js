import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { messages } from '../source/i18n.js';
import { browserOptions } from './bundle.js';

const store = process.argv.includes('--chrome');
const outdir = store ? 'release/chrome' : 'distribution';
if (store) await rm(outdir, { recursive:true, force:true });
await mkdir(outdir, { recursive: true });
for (const [language, strings] of Object.entries(messages)) {
  const title = language === 'en' ? 'Prices in Hours of Work' : strings.tagline;
  const dir = outdir + '/_locales/' + (language === 'zh' ? 'zh_CN' : language);
  await mkdir(dir, { recursive: true });
  await writeFile(dir + '/messages.json', JSON.stringify({
    name: { message: store ? 'ME — ' + title : 'ME · ' + strings.tagline },
    title: { message: 'ME · ' + strings.time },
    description: { message: strings.description },
  }, null, 2));
}
const manifest = JSON.parse(await readFile('source/manifest.json', 'utf8'));
if (store) {
  delete manifest.optional_permissions;
  manifest.minimum_chrome_version = '120';
}
await writeFile(outdir + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
let options = await readFile('source/options.html', 'utf8');
if (store) {
  options = options.replace(/<!-- native -->[\s\S]*?<!-- end native -->/g, '')
    .replace(/data-i18n="unavailable">[^<]+/, 'data-i18n="storeUnavailable">' + messages.en.storeUnavailable);
}
await writeFile(outdir + '/options.html', options);
for (const file of ['LICENSE', 'popup.html', 'ui.css', 'wordmark.svg', 'icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-128.png']) {
  await copyFile('source/' + file, outdir + '/' + file);
}
for (const theme of ['light', 'dark']) {
  for (const size of [16, 32, 48, 128]) {
    await copyFile(`source/toolbar/${theme}/icon-${size}.png`, `${outdir}/toolbar-${theme}-${size}.png`);
  }
}
await build({
  entryPoints: ['source/background.js', 'source/content_script.js', 'source/options.js', 'source/popup.js'],
  outdir,
  ...browserOptions,
  define: { 'import.meta.localOnly': String(store) },
  minifySyntax: store,
  drop: store ? ['debugger'] : [],
});
