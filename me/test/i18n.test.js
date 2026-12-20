import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { direction, language, messages, setLanguage, t } from '../source/i18n.js';
import { effort, monthlyShare } from '../source/model.js';

test('locale catalogs cover every caption and preserve substitutions', async () => {
  const keys = Object.keys(messages.en).sort();
  const slots = text => text.match(/\{\w+\}/g)?.sort() ?? [];
  for (const [code, strings] of Object.entries(messages)) {
    assert.deepEqual(Object.keys(strings).sort(), keys, code);
    for (const [key, value] of Object.entries(strings)) {
      if (typeof value !== 'string') continue;
      assert.ok(value.trim(), code + ' ' + key);
      assert.deepEqual(slots(value), slots(messages.en[key]), code + ' ' + key);
    }
    assert.ok(strings.description.length <= 132);
  }
  for (const file of ['popup', 'options']) {
    const html = await readFile('source/' + file + '.html', 'utf8');
    for (const [, key] of html.matchAll(/data-(?:i18n|aria)="(\w+)"/g)) assert.ok(messages.en[key], key);
  }
});

test('language negotiation, localized percentages and workday plurals', () => {
  const plan = { total:9600, workdays:20 };
  setLanguage('auto', 'cs-CZ');
  assert.equal(t('tagline'), 'Ceny podle času v práci');
  assert.equal(effort(480, plan), '1 pracovní den');
  assert.equal(effort(960, plan), '2 pracovní dny');
  assert.equal(effort(2400, plan), '5 pracovních dnů');
  assert.match(monthlyShare(912, plan), /9,5/);
  setLanguage('ar','en-US');
  assert.equal(direction, 'rtl');
  assert.equal(effort(960, plan), 'يوما عمل');
  setLanguage('auto','zh-Hans');
  assert.equal(effort(9600, plan), '1个月');
  assert.equal(effort(9600, plan, true), '1个月');
  assert.equal(effort(12, plan, true), '12分钟');
  setLanguage('auto','nl-NL');
  assert.equal(language,'en');
  assert.equal(direction,'ltr');
  assert.equal(t('time'), 'Work time');
});
