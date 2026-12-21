import { build } from 'esbuild';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { messages } from '../source/i18n.js';
import { browserOptions } from './bundle.js';

const outdir = 'distribution';
await mkdir(outdir, { recursive: true });
for (const [language, strings] of Object.entries(messages)) {
  const dir = outdir + '/_locales/' + (language === 'zh' ? 'zh_CN' : language);
  await mkdir(dir, { recursive: true });
  await writeFile(dir + '/messages.json', JSON.stringify({
    name: { message: 'ME · ' + strings.tagline },
    title: { message: 'ME · ' + strings.time },
    description: { message: strings.description },
  }, null, 2));
}
for (const file of ['manifest.json', 'LICENSE', 'options.html', 'popup.html', 'ui.css', 'wordmark.svg', 'icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-128.png']) {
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
});
