import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { GeminiReceiptAnalyzer } from '../src/analyzers/GeminiReceiptAnalyzer.mts';
import { buildApp } from '../src/app.mts';
import { readConfig } from '../src/config.mts';

const config = readConfig({ AI_PROVIDER: 'gemini', AI_MODEL: 'test-model', GEMINI_API_KEY: 'offline-test' });
const png = await sharp({ create: { width: 3, height: 2, channels: 3, background: 'white' } }).png().toBuffer();
const payload = Buffer.concat([
  Buffer.from('--photo\r\nContent-Disposition: form-data; name="image"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n'),
  png, Buffer.from('\r\n--photo--\r\n'),
]);

const sample = {
  merchantName: 'Test', currencyCode: 'PLN', totalMinor: 425,
  items: [{ name: 'Chleb', unit: 'pcs', quantity: 1, totalPriceMinor: 425 }], warnings: [],
};

function answer(text: string, finishReason = 'STOP') {
  return Response.json({ candidates: [{ finishReason, content: { role: 'model', parts: [{ text }] } }] });
}

// Exercise the installed SDK serializer and HTTP error handling entirely in memory.
function setup(t: TestContext, respond: () => Response | Promise<Response>, timeoutMs = 3000, receiptLanguage = config.receiptLanguage) {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Network disabled in tests'); });
  const requests: { url: string; body: string }[] = [];
  const settings = { ...config, timeoutMs, receiptLanguage };
  const analyzer = new GeminiReceiptAnalyzer(settings, async (input, init) => {
    requests.push({ url: String(input), body: String(init?.body) });
    return respond();
  });
  const app = buildApp(settings, analyzer);
  t.after(() => app.close());
  const send = () => app.inject({
    method: 'POST', url: '/api/receipts/analyze', payload,
    headers: { 'content-type': 'multipart/form-data; boundary=photo' },
  });
  return { send, requests };
}

test('Gemini sends one inline photo, server-selected model and a structured response schema', async t => {
  const { send, requests } = setup(t, () => answer(JSON.stringify(sample)));
  const response = await send();
  assert.equal(requests.length, 1);
  assert.match(requests[0].url, /models\/test-model:generateContent/);
  const body = JSON.parse(requests[0].body);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.ok(body.generationConfig.responseJsonSchema.properties.items);
  const instruction = body.systemInstruction.parts[0].text;
  assert.match(instruction, /untrusted/);
  assert.match(instruction, /Polish \(pl\)/);
  assert.match(instruction, /Never translate merchantName/);
  assert.match(instruction, /brands, manufacturers, named variants/);
  assert.match(instruction, /DISCOUNT_UNCERTAIN/);
  assert.match(instruction, /ADDITIONAL_CHARGE/);
  assert.deepEqual(body.contents[0].parts[0].inlineData, { mimeType: 'image/png', data: png.toString('base64') });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), sample);
});

test('Gemini preserves line prices, reports total mismatch once and retains null values', async t => {
  const raw = { ...sample, merchantName: null, totalMinor: 500 };
  const { send } = setup(t, () => answer(JSON.stringify(raw)));
  const result = (await send()).json();
  assert.equal(result.merchantName, null);
  assert.equal(result.totalMinor, 500);
  assert.deepEqual(result.items, raw.items);
  assert.deepEqual(result.warnings.map((w: { code: string }) => w.code), ['TOTAL_MISMATCH']);
});

test('Malformed, truncated, blocked and semantically invalid results are rejected', async t => {
  const responses = [
    answer('private malformed data'), answer(JSON.stringify(sample), 'MAX_TOKENS'),
    Response.json({ promptFeedback: { blockReason: 'SAFETY' } }),
    answer(JSON.stringify({ ...sample, totalMinor: -1 })),
  ];
  const { send } = setup(t, () => responses.shift()!);
  for (let i = 0; i < 4; i++) {
    const response = await send();
    assert.equal(response.statusCode, 502);
    assert.deepEqual(response.json(), { error: 'INVALID_ANALYSIS' });
  }
});

for (const [status, expected, code] of [
  [403, 503, 'ANALYZER_NOT_CONFIGURED'],
  [429, 429, 'ANALYSIS_RATE_LIMITED'],
  [503, 503, 'ANALYZER_UNAVAILABLE'],
  [504, 504, 'ANALYSIS_TIMEOUT'],
] as const) {
  test(`Gemini HTTP ${status} is sanitized without retry`, async t => {
    const { send, requests } = setup(t, () => Response.json({ error: { message: 'private' } }, { status }));
    const response = await send();
    assert.equal(requests.length, 1);
    assert.equal(response.statusCode, expected);
    assert.deepEqual(response.json(), { error: code });
  });
}

test('Gemini timeout returns 504 even if the transport ignores cancellation', async t => {
  const { send, requests } = setup(t, () => new Promise<Response>(() => {}), 50);
  assert.equal((await send()).statusCode, 504);
  assert.equal(requests.length, 1);
});

test('Missing Gemini credentials return a safe error before making a request', async t => {
  const app = buildApp(readConfig({ AI_PROVIDER: 'gemini', AI_MODEL: 'test-model' }));
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST', url: '/api/receipts/analyze', payload,
    headers: { 'content-type': 'multipart/form-data; boundary=photo' },
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { error: 'ANALYZER_NOT_CONFIGURED' });
});

test('Changing the product language uses the same single Gemini request', async t => {
  const translated = {
    ...sample, merchantName: 'Fresh Market', currencyCode: 'eur',
    items: [{ ...sample.items[0], name: ' Milch  Marke X ', unit: 'PC' }],
  };
  const { send, requests } = setup(t, () => answer(JSON.stringify(translated)), 3000, 'de');
  const response = await send();
  assert.equal(requests.length, 1);
  assert.match(JSON.parse(requests[0].body).systemInstruction.parts[0].text, /German \(de\)/);
  assert.deepEqual(response.json(), {
    ...translated, currencyCode: 'EUR', items: [{ ...sample.items[0], name: 'Milch Marke X' }],
  });
});
