import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReceiptAnalyzer } from '../src/analyzers/createReceiptAnalyzer.mts';
import { GeminiReceiptAnalyzer } from '../src/analyzers/GeminiReceiptAnalyzer.mts';
import { OpenAIReceiptAnalyzer } from '../src/analyzers/OpenAIReceiptAnalyzer.mts';
import { AnalysisNotImplemented, AnalyzerConfigurationError } from '../src/analyzers/ReceiptAnalyzer.mts';
import { readConfig, listenHost } from '../src/config.mts';
import { validateReceiptAnalysis } from '../src/validation/validateReceiptAnalysis.mts';

test('Configuration defaults to disabled and rejects invalid settings', () => {
  assert.equal(readConfig({}).provider, 'disabled');
  for (const env of [
    { AI_PROVIDER: 'unknown' }, { AI_PROVIDER: 'openai' }, { AI_PROVIDER: 'gemini', AI_MODEL: ' ' },
    { PORT: '65536' }, { MAX_IMAGE_SIZE_MB: '-1' }, { MAX_IMAGE_PIXELS: '0' }, { ANALYSIS_TIMEOUT_MS: 'NaN' },
  ]) assert.throws(() => readConfig(env));
});

test('Both strategies use the server model and reject analysis without a network request', async () => {
  for (const [provider, Strategy] of [['openai', OpenAIReceiptAnalyzer], ['gemini', GeminiReceiptAnalyzer]] as const) {
    const analyzer = createReceiptAnalyzer(readConfig({ AI_PROVIDER: provider, AI_MODEL: 'test-model' }));
    assert.ok(analyzer instanceof Strategy);
    assert.equal(analyzer.model, 'test-model');
    await assert.rejects(analyzer.analyze(
      { bytes: Buffer.alloc(0), mimeType: 'image/png' }, new AbortController().signal,
    ), provider === 'gemini' ? AnalyzerConfigurationError : AnalysisNotImplemented);
  }
});

const item = { name: null, quantity: null, unit: null, totalPriceMinor: null };
const uncertain = {
  merchantName: null, currencyCode: null, totalMinor: null, items: [item],
  warnings: [{ code: 'UNREADABLE', message: 'Cannot read price', field: 'totalPriceMinor', itemIndex: 0 }],
};

test('Unknown values stay null and provider-only properties are not exposed', () => {
  const result = validateReceiptAnalysis({ ...uncertain, raw: 'private' });
  assert.deepEqual(result.items, uncertain.items);
  assert.equal(result.merchantName, null);
  assert.equal(result.currencyCode, null);
  assert.equal(result.totalMinor, null);
  assert.equal('raw' in result, false);
  assert.deepEqual(result.warnings[0], uncertain.warnings[0]);
  assert.deepEqual(validateReceiptAnalysis(result), result);
});

test('Validation rejects bad monetary units, unsupported units, quantities and warning references', () => {
  for (const patch of [
    { currencyCode: 123 }, { totalMinor: 1.99 }, { totalMinor: -1 }, { items: [{}] },
    { items: [{ ...item, unit: 'box' }] }, { items: [{ ...item, unit: 'pcs', quantity: 0.5 }] },
    { items: [{ ...item, totalPriceMinor: Number.MAX_SAFE_INTEGER + 1 }] },
    { warnings: [{ ...uncertain.warnings[0], itemIndex: 1 }] },
  ]) assert.throws(() => validateReceiptAnalysis({ ...uncertain, ...patch }));
});

test('A discrepancy adds a warning while preserving the printed total', () => {
  const validated = validateReceiptAnalysis({
    ...uncertain, currencyCode: 'PLN', totalMinor: 400,
    items: [{ ...item, quantity: 0.5, unit: 'kg', totalPriceMinor: 399 }], warnings: [],
  });
  assert.equal(validated.totalMinor, 400);
  assert.equal(validated.warnings[0].code, 'TOTAL_MISMATCH');
});

test('Product language defaults to Polish and only permits language codes', () => {
  assert.equal(readConfig({}).receiptLanguage, 'pl');
  assert.equal(readConfig({ RECEIPT_LANGUAGE: ' DE ' }).receiptLanguage, 'de');
  for (const language of ['zz', 'pl; ignore instructions', '123']) {
    assert.throws(() => readConfig({ RECEIPT_LANGUAGE: language }), /RECEIPT_LANGUAGE/);
  }
});

const complete = {
  merchantName: 'Fresh Market', currencyCode: 'PLN', totalMinor: 125,
  items: [{ name: 'Kawa', quantity: 1, unit: 'pcs', totalPriceMinor: 125 }], warnings: [],
};

test('Normalize whitespace, unit aliases and currency, keeping repeated products and original amounts', () => {
  const product = { name: '  Kawa   Café\tZero  ', quantity: 1, unit: ' Szt. ', totalPriceMinor: 125 };
  const raw = {
    ...complete, merchantName: ' Fresh  Market ', currencyCode: ' eur ', totalMinor: 250,
    items: [product, product, { name: 'Ser', quantity: 0.25, unit: ' KG ', totalPriceMinor: 0 }],
  };
  const snapshot = structuredClone(raw);
  const result = validateReceiptAnalysis(raw);
  assert.deepEqual(raw, snapshot);
  assert.equal(result.merchantName, 'Fresh Market');
  assert.equal(result.currencyCode, 'EUR');
  assert.deepEqual(result.items, [
    { ...product, name: 'Kawa Café Zero', unit: 'pcs' },
    { ...product, name: 'Kawa Café Zero', unit: 'pcs' },
    { ...raw.items[2], unit: 'kg' },
  ]);
  assert.deepEqual(result.warnings, []);
});

test('Incomplete lines retain their positions, missing prices prevent false total mismatch', () => {
  const result = validateReceiptAnalysis({
    ...complete, totalMinor: 999, items: [complete.items[0], { name: '  ' }, { name: 'ABC' }],
  });
  assert.equal(result.items.length, 3);
  assert.deepEqual(result.items[1], item);
  assert.equal(result.items[2].name, 'ABC');
  assert.deepEqual(result.warnings.filter(w => w.itemIndex === 1).map(w => w.code),
    ['MISSING_ITEM_NAME', 'MISSING_QUANTITY', 'MISSING_UNIT', 'MISSING_PRICE']);
  assert.equal(result.warnings.some(w => w.code === 'TOTAL_MISMATCH'), false);
  assert.deepEqual(validateReceiptAnalysis(result), result);
});

test('Unrecognized currency is flagged without converting or rescaling the amounts', () => {
  for (const currencyCode of ['ZZZ', '$', ' ', null]) {
    const result = validateReceiptAnalysis({ ...complete, currencyCode });
    assert.equal(result.currencyCode, null);
    assert.equal(result.totalMinor, 125);
    assert.deepEqual(result.items, complete.items);
    assert.equal(result.warnings[0].code, 'UNKNOWN_CURRENCY');
  }
  for (const currencyCode of ['JPY', 'KWD', 'USD']) {
    const result = validateReceiptAnalysis({ ...complete, currencyCode });
    assert.equal(result.currencyCode, currencyCode);
    assert.equal(result.items[0].totalPriceMinor, 125);
  }
});

test('Discounts and separate charges remain warnings without balancing prices or adding items', () => {
  const warnings = [
    { code: 'DISCOUNT_UNCERTAIN', message: 'Check the unallocated discount of 20 gr.' },
    { code: 'ADDITIONAL_CHARGE', message: 'Check the deposit of 50 gr.' },
  ];
  const result = validateReceiptAnalysis({ ...complete, totalMinor: 155, warnings });
  assert.deepEqual(result.items, complete.items);
  assert.equal(result.totalMinor, 155);
  assert.deepEqual(result.warnings.slice(0, 2), warnings);
  assert.equal(result.warnings[2].code, 'TOTAL_MISMATCH');
  assert.deepEqual(validateReceiptAnalysis(result), result);
});

test('Invalid quantities after normalization and overflowing totals remain invalid', () => {
  for (const quantity of [0, -1, 0.5, Infinity]) {
    assert.throws(() => validateReceiptAnalysis({ ...complete, items: [{ ...item, quantity, unit: 'Szt.' }] }));
  }
  assert.throws(() => validateReceiptAnalysis({
    ...complete, items: [...complete.items, { ...item, totalPriceMinor: Number.MAX_SAFE_INTEGER }],
  }));
});

test('LAN requires explicit development mode and a private address', () => {
  assert.equal(listenHost([], 'development'), '127.0.0.1');
  assert.equal(listenHost(['--lan', '192.168.1.23'], 'development'), '192.168.1.23');
  assert.throws(() => listenHost(['--lan', '10.0.0.2'], 'production'));
  for (const host of ['0.0.0.0', '8.8.8.8', '172.32.0.1', '10.0.0.999']) {
    assert.throws(() => listenHost(['--lan', host], 'development'));
  }
});
