import test from 'node:test';
import assert from 'node:assert/strict';
import { hostname, isProjectPage, siteEnabled, setSiteEnabled } from '../source/sites.js';

test('the built-in exception matches only this GitHub project and its files', () => {
  for (const path of [
    'github.com/elviin/me', 'github.com/elviin/me/?tab=readme-ov-file#installation', 'github.com/elviin//me/',
    'github.com/Elviin/ME/pull/4', 'github.com/elviin/me/issues/1',
    'www.github.com/elviin/me/releases/tag/v0.1.0', 'github.com/elviin/me/blob/master/README.md',
    'github.com/elviin/%6De/tree/master', 'raw.githubusercontent.com/elviin/me/master/README.md',
    'api.github.com/repos/elviin/me/releases',
    'elviin.github.io/me/', 'elviin.github.io/me/ME-playground.html',
  ]) assert.equal(isProjectPage(new URL('https://' + path)), true, path);
  for (const path of [
    'github.com/elviin/me-tools', 'github.com/other/me', 'github.com/elviin',
    'elviin.github.io/me-tools/', 'other.github.io/me/',
    'github.com/search?q=elviin/me', 'github.com.example.org/elviin/me',
    'example.org/elviin/me', 'github.com/other/project/blob/master/elviin/me', 'github.com/elviin/%zz',
  ]) assert.equal(isProjectPage(new URL('https://' + path)), false, path);
});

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
