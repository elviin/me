import test from 'node:test';
import assert from 'node:assert/strict';
import { priceIn } from '../source/prices.js';
import { currencies } from '../source/model.js';

test('recognizes all supported codes in either position', () => {
  for (const currency of currencies) {
    for (const text of [currency + ' 10', '10 ' + currency]) {
      assert.deepEqual(priceIn(text), { currency, amount: 10, monthly: false });
    }
  }
});

test('preserves decimals and grouping across common shopping formats', () => {
  for (const [text, currency, amount] of [
    ['€100', 'EUR', 100], ['1,299 USD', 'USD', 1299], ['1.299,00 €', 'EUR', 1299],
    ['Only US$1,299.50', 'USD', 1299.5], ['2 329,90 Kč', 'CZK', 2329.9],
    ["CHF 1’999.90", 'CHF', 1999.9], ['49,95 zł', 'PLN', 49.95], ['£5.95', 'GBP', 5.95],
    ['CA$35', 'CAD', 35], ['R$ 49,90', 'BRL', 49.9], ['₹1,23,456.78', 'INR', 123456.78],
    ['+8,49 € Versand', 'EUR', 8.49], ['1.019,00 €', 'EUR', 1019],
    ['249,– €', 'EUR', 249], ['1.299,– €', 'EUR', 1299], ['CHF 199.–', 'CHF', 199],
    ['198,\u200b00\u2060 €', 'EUR', 198],
  ]) assert.deepEqual(priceIn(text), { currency, amount, monthly: false }, text);
});

test('scale words and compact prices expand before conversion in either currency position', () => {
  const context = {};
  const sentence = 'amazon.de — US$64.6 billion; general marketplace across all categories';
  assert.deepEqual(priceIn(sentence, 'AUD', undefined, { context }),
    { currency:'USD', amount:64_600_000_000, monthly:false });
  assert.deepEqual(context, { before:'amazon.de — ', after:'; general marketplace across all categories' });
  for (const [label, amount] of [
    ['€2 thousand', 2000], ['2.5 thousand USD', 2500], ['€2K', 2000], ['1,01k €', 1010],
    ['£1.5 million', 1_500_000], ['2M USD', 2_000_000], ['US$1.7B', 1_700_000_000],
    ['2.4 bn EUR', 2_400_000_000], ['2,5\u00a0tis. Kč', 2500], ['4 mil. Kč', 4_000_000],
    ['€1,5 Mio.', 1_500_000], ['1 milliard €', 1_000_000_000],
  ]) assert.equal(priceIn(label)?.amount, amount, label);
  assert.equal(priceIn('€1K to €2K').upper.amount, 2000);
  assert.equal(priceIn('€3K/mo').monthly, true);
});

test('localized thousands, millions and billions use the price language', () => {
  for (const [language, currency, examples] of [
    ['en-US', 'USD', ['2 thousand dollars', '2 million USD', 'US$2 billion']],
    ['cs-CZ', 'CZK', ['2 tisíce Kč', '2 mil. Kč', '2 miliardy korun']],
    ['de-DE', 'EUR', ['2 Tsd. €', '2 Millionen Euro', '2 Mrd. €']],
    ['fr-FR', 'EUR', ['2 mille euros', '2 millions d’euros', '2 milliards €']],
    ['es-ES', 'EUR', ['2 mil €', '2 millones de euros', '2 mil millones de euros']],
    ['zh-CN', 'CNY', ['售价2千元起', '￥200万', '人民币20亿']],
    ['ar', 'USD', ['٢ ألف دولار', '٢ مليون دولار أمريكي', '٢ مليار USD']],
  ]) {
    for (const [i, text] of examples.entries()) {
      assert.deepEqual(priceIn(text, 'USD', undefined, { language }),
        { currency, amount: 2 * 1000 ** (i + 1), monthly:false }, text);
    }
  }
  const amount = (text, language) => priceIn(text, 'USD', undefined, { language })?.amount;
  assert.equal(amount('1 Billion €', 'de'), 1e12);
  assert.equal(amount('1 billion €', 'fr'), 1e12);
  assert.equal(amount('1 billón de euros', 'es'), 1e12);
  assert.equal(amount('1,5 mil €', 'es'), 1500);
  assert.equal(amount('1,5 mil €', 'cs'), 1_500_000);
  assert.equal(amount('64,6 milliards de dollars', 'fr'), 64_600_000_000);
  assert.equal(amount('64,6 Milliarden US-Dollar', 'de'), 64_600_000_000);
  assert.equal(amount('64,6 mil millones de dólares', 'es'), 64_600_000_000);
  assert.equal(amount('€1 Billion bis €2 Billionen', 'de'), 1e12);
  assert.equal(amount('1.5万元', 'zh'), 15_000);
  assert.equal(amount('٣٫٥ آلاف يورو', 'ar'), 3500);
  assert.equal(amount('¥2K', 'en'), undefined);
});

test('scale markers require a currency and never consume part of a word or currency', () => {
  for (const text of ['15 thousand', '1.2M views', '€2kg', '€5m²', '€12KB', '€99999999 billion']) {
    assert.equal(priceIn(text), null, text);
  }
  for (const text of ['10Kč', '10 KRW', '10 BRL', '€10 monthly', '€10 keyboard', '€10 bundle']) {
    assert.equal(priceIn(text)?.amount, 10, text);
  }
});

test('a fractional amount cannot become a grouped whole price', () => {
  assert.equal(priceIn('$0.500', 'USD'), null);
  assert.equal(priceIn('0,125 €'), null);
  assert.equal(priceIn('0,50 €').amount, 0.5);
});

test('explicit currency wins over the bare dollar preference', () => {
  assert.equal(priceIn('$10', 'AUD').currency, 'AUD');
  assert.equal(priceIn('$10', 'skip'), null);
  assert.equal(priceIn('$10', 'USD', 'CAD').currency, 'CAD');
  assert.equal(priceIn('C$10', 'USD').currency, 'CAD');
  assert.equal(priceIn('$10 CAD', 'USD').currency, 'CAD');
  assert.equal(priceIn('€10', 'USD', 'USD'), null);
});

test('whole-koruna shorthand requires Czech currency context and preserves offer labels', () => {
  const options = { defaultCurrency: 'CZK', context: {} };
  for (const [label, amount] of [
    ['19\u00a0998,-', 19998], ['bez DPH\u00a016\u00a0527,-', 16527], ['S kódem od 9 999,-', 9999],
    [' 197,– ', 197], ['Ušetříte 22,-', 22],
  ]) {
    assert.equal(priceIn(label), null);
    assert.deepEqual(priceIn(label, 'USD', undefined, options), { currency: 'CZK', amount, monthly: false });
  }
  assert.deepEqual(options.context, { before: 'Ušetříte ', after: '' });
  assert.equal(priceIn('19 998,-', 'USD', 'CZK').amount, 19998);
  assert.equal(priceIn('19 998,- Kč').amount, 19998);
  assert.equal(priceIn('19 998,– CZK').currency, 'CZK');
  assert.equal(priceIn('EUR 19,-', 'USD', undefined, options).currency, 'EUR');
  assert.equal(priceIn('19 998,-', 'USD', 'EUR', options), null);
  for (const label of ['19 998', '19 998,00', '-197,-', '12 34,-', 'sku197,-', '15,- 20,-', '15–20,-', '19,-20']) {
    assert.equal(priceIn(label, 'USD', undefined, options), null, label);
  }
});

test('skips unrelated numbers, ambiguous ranges and malformed prices', () => {
  for (const text of ['50%', '2026', '14 reviews', '123', '12 ft', 'Try 10 days', '¥100', '€20–30',
    '€50 - €60', '€0.00', 'USD 12.00 EUR', '-$10', '1,2,3 EUR', '€19.9.9', 'sku99 USD', '99.99 ₽',
    '199,–299 €', '198,00–249,00 €']) {
    assert.equal(priceIn(text, 'USD'), null, text);
  }
});

test('explicit ranges require two increasing prices in the same currency', () => {
  const range = priceIn('EUR 949,99 bis EUR 1.389,99');
  assert.equal(range.amount, 949.99);
  assert.equal(range.upper.amount, 1389.99);
  assert.equal(range.upper.currency, 'EUR');
  assert.equal(priceIn('US$10 to US$20').upper.amount, 20);
  for (const text of ['€50 €90', '€50 bis £90', '€90 bis €50', '€50 bis €50', '€10 bis €50 bis €90', '€10 bis €20/month']) {
    assert.equal(priceIn(text), null, text);
  }
});

test('recurring prices are marked only for explicit monthly intervals', () => {
  for (const text of ['€3/mo', '€10 per month', '10 € / Monat']) assert.equal(priceIn(text).monthly, true);
  assert.equal(priceIn('€90/year').monthly, false);
});
