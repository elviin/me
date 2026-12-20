import test from 'node:test';
import assert from 'node:assert/strict';
import { hostname, siteEnabled, setSiteEnabled } from '../source/sites.js';

test('normalizes exact hosts and rejects wildcards, credentials and non-web URLs', () => {
  assert.equal(hostname('https://WWW.Example.com:8443/path?q=1'), 'www.example.com');
  assert.equal(hostname('EXAMPLE.com.'), 'example.com');
  for (const invalid of ['', '*', '*.example.com', 'ftp://example.com', 'x@y.com', 'bad site']) {
    assert.equal(hostname(invalid), null);
  }
});

test('toolbar updates only the current list and keeps existing exclusions', async () => {
  const data = { paused: ['shop.example'] };
  const storage = { get: async () => data, set: async update => Object.assign(data, update) };
  assert.equal(siteEnabled(data, 'shop.example'), false);
  assert.equal(siteEnabled(data, 'www.shop.example'), true);
  data.siteMode = 'only';
  assert.equal(siteEnabled(data, 'www.shop.example'), false);
  await setSiteEnabled('shop.example', true, storage);
  assert.equal(siteEnabled(data, 'shop.example'), true);
  assert.equal(siteEnabled(data, 'shop.example.org'), false);
  data.siteMode = 'all';
  assert.equal(siteEnabled(data, 'shop.example'), false);
  await setSiteEnabled('shop.example', true, storage);
  assert.deepEqual(data.paused, []);
  assert.deepEqual(data.allowed, ['shop.example']);
});
