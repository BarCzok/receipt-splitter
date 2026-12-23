import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { buildApp } from '../src/app.mts';
import { readConfig } from '../src/config.mts';
import type { ReceiptAnalyzer } from '../src/analyzers/ReceiptAnalyzer.mts';

const url = '/api/receipts/analyze';
const config = readConfig({});
const image = sharp({ create: { width: 20, height: 15, channels: 3, background: 'white' } });
const png = await image.clone().png().toBuffer();

function setup(t: TestContext, overrides = {}, analyzer?: ReceiptAnalyzer) {
  const app = buildApp({ ...config, ...overrides }, analyzer);
  t.after(() => app.close());
  return app;
}

function file(bytes = png, mime = 'image/png', field = 'image') {
  return Buffer.concat([
    Buffer.from(`--test-boundary\r\nContent-Disposition: form-data; name="${field}"; filename="private"\r\nContent-Type: ${mime}\r\n\r\n`),
    bytes, Buffer.from('\r\n'),
  ]);
}

function upload(app: ReturnType<typeof setup>, ...parts: Buffer[]) {
  return app.inject({
    method: 'POST', url,
    headers: { 'content-type': 'multipart/form-data; boundary=test-boundary' },
    payload: Buffer.concat([...parts, Buffer.from('--test-boundary--\r\n')]),
  });
}

test('JPEG, PNG and WebP reach the disabled analyzer without fabricated output', async t => {
  const app = setup(t);
  for (const format of ['jpeg', 'png', 'webp'] as const) {
    const bytes = await image.clone().toFormat(format).toBuffer();
    const response = await upload(app, file(bytes, 'image/' + format));
    assert.equal(response.statusCode, 501, response.body);
    assert.deepEqual(response.json(), { error: 'ANALYSIS_NOT_IMPLEMENTED' });
  }
});

test('Reject missing image, wrong field, multiple images and client-supplied AI settings', async t => {
  const app = setup(t);
  const model = Buffer.from('--test-boundary\r\nContent-Disposition: form-data; name="AI_MODEL"\r\n\r\nother\r\n');
  for (const parts of [[], [file(png, 'image/png', 'other')], [file(), file()], [file(), model], [model, file()]]) {
    const response = await upload(app, ...parts);
    assert.equal(response.statusCode, 400, response.body);
  }
  const json = await app.inject({ method: 'POST', url, payload: { image: 'data' } });
  assert.equal(json.statusCode, 415);
});

test('Reject fake MIME, unknown format, empty image and truncated pixel data', async t => {
  const app = setup(t);
  assert.equal((await upload(app, file(png, 'image/jpeg'))).statusCode, 415);
  assert.equal((await upload(app, file(Buffer.from('not an image')))).statusCode, 415);
  assert.equal((await upload(app, file(Buffer.alloc(0)))).statusCode, 422);
  assert.equal((await upload(app, file(png.subarray(0, 55)))).statusCode, 422);
});

test('Enforce distinct byte, multipart envelope and pixel limits', async t => {
  const app = setup(t, { maxBytes: png.length });
  assert.equal((await upload(app, file())).statusCode, 501);
  assert.equal((await upload(app, file(Buffer.alloc(png.length + 1)))).statusCode, 413);
  const large = await upload(app, file(Buffer.alloc(18000)));
  assert.equal(large.statusCode, 413);
  assert.equal(large.json().error, 'REQUEST_TOO_LARGE');
  assert.equal((await upload(setup(t, { maxPixels: 299 }), file())).statusCode, 422);
});

test('Timeout signals cancellation and returns no private data', async t => {
  let signal: AbortSignal | undefined;
  const app = setup(t, { timeoutMs: 20 }, {
    analyze: async (_, cancellation) => {
      signal = cancellation;
      return new Promise<never>(() => {});
    },
  });
  const response = await upload(app, file());
  assert.equal(response.statusCode, 504);
  assert.equal(signal?.aborted, true);
});

test('Provider errors and invalid responses never leak raw data', async t => {
  for (const analyze of [
    async () => { throw new Error('private'); },
    async () => ({ merchantName: 'private', items: [], warnings: [], currencyCode: 'PLN', totalMinor: -1 }),
  ]) {
    const app = setup(t, {}, { analyze });
    const response = await upload(app, file());
    assert.equal(response.statusCode, 502);
    assert.deepEqual(response.json(), { error: 'ANALYSIS_FAILED' });
  }
});
