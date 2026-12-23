import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReceiptAnalyzer } from '../src/analyzers/createReceiptAnalyzer.mts';
import { GeminiReceiptAnalyzer } from '../src/analyzers/GeminiReceiptAnalyzer.mts';
import { OpenAIReceiptAnalyzer } from '../src/analyzers/OpenAIReceiptAnalyzer.mts';
import { AnalysisNotImplemented, AnalyzerConfigurationError } from '../src/analyzers/ReceiptAnalyzer.mts';
import { readConfig } from '../src/config.mts';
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
  assert.deepEqual(validateReceiptAnalysis({ ...uncertain, raw: 'private' }), uncertain);
});

test('Validation rejects bad monetary units, unsupported units, quantities and warning references', () => {
  for (const patch of [
    { currencyCode: 'pln' }, { totalMinor: 1.99 }, { totalMinor: -1 }, { items: [{}] },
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
