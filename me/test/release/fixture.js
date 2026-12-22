import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import manifest from '../../source/manifest.json' with { type:'json' };

export const zip = resolve('release/ME-chrome-' + manifest.version + '.zip');
export const shop = 'https://elviin.github.io/me/review/';
export const policy = 'https://elviin.github.io/me/privacy/';
export const sample = { income:3000, costs:2000, hours:160, workdays:20, trips:0, minutes:0, currency:'EUR', dollar:'USD' };

export async function openPackage() {
  const path = await mkdtemp(join(tmpdir(), 'me-store-'));
  let context;
  const close = async () => {
    await context?.close();
    await rm(path, { recursive:true, force:true });
  };
  try {
    execFileSync('python3', ['-m', 'zipfile', '-e', zip, path]);
    context = await chromium.launchPersistentContext('', {
      channel:'chromium', locale:'en-US', viewport:{ width:1280, height:800 },
      args:['--disable-extensions-except=' + path, '--load-extension=' + path],
    });
    context.setDefaultTimeout(6000);
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const base = worker.url().split('/background.js')[0];
    const set = data => worker.evaluate(values => chrome.storage.local.set(values), data);
    // Keep browser tests offline while exercising the real production content script.
    await set({ fx:{ rows:[{ base:'EUR', quote:'USD', rate:2, date:new Date().toISOString().slice(0,10) }],
      retryAfter:Date.now() + 3600000 } });
    for (const [url, file] of [[shop, 'review'], [policy, 'privacy']]) {
      await context.route(url + '**', route => route.fulfill({
        path:resolve('../docs/' + file + '/index.html'), contentType:'text/html; charset=utf-8',
      }));
    }
    return { context, base, set, worker, close };
  } catch (error) {
    await close();
    throw error;
  }
}
