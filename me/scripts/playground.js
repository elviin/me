import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { browserOptions } from './bundle.js';

const wordmark = await readFile('source/wordmark.svg', 'utf8');
const template = (await readFile('playground/index.html', 'utf8'))
  .replace('<!-- wordmark -->', wordmark.replace('<svg ', '<svg role="img" aria-label="ME" '));
if (process.argv.includes('--serve')) {
  // Serve only the fixture page. The installed extension supplies the badges.
  createServer((request, response) => {
    if (request.url !== '/') return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' });
    response.end(template);
  }).listen(4173, '127.0.0.1', () => console.log('Open http://127.0.0.1:4173/ with ME enabled.'));
} else {
  // GitHub Pages and the offline download share the same self-contained demo.
  const { outputFiles } = await build({
    ...browserOptions, entryPoints:['playground/demo.js'], write:false, minify:true,
    supported:{ 'inline-script':true },
  });
  if (/<\/script/i.test(outputFiles[0].text)) throw new Error('Unsafe inline script boundary');
  const html = template.replace('<!-- demo -->', () => '<script>' + outputFiles[0].text + '</script>');
  const file = '../docs/ME-playground.html';
  if (process.argv.includes('--check')) {
    if (await readFile(file, 'utf8') !== html) throw new Error('Rebuild the demo with npm run playground');
  } else {
    await writeFile(file, html);
    console.log(resolve(file));
  }
}
