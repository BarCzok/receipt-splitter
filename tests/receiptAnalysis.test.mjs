import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const src = new URL('../src/', import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (name.startsWith('@/')) return next(new URL(name.slice(2) + '.ts', src).href, context);
    if (context.parentURL?.startsWith(src.href) && name.startsWith('.')) return next(name + '.ts', context);
    return next(name, context);
  },
  load(url, context, next) {
    return next(url, url.endsWith('.ts') ? { ...context, format: 'module-typescript' } : context);
  },
});

const { analyzeReceipt } = await import('@/features/receipts/api/receiptAnalysisApi');
const { useReceiptDraftStore: drafts } = await import('@/store/receiptDraftStore');
const { useReceiptReviewStore: reviews } = await import('@/store/receiptReviewStore');
const { reviewTotal } = await import('@/features/receipts/utils/receiptReview');

const jpeg = Uint8Array.of(255, 216, 0, 255, 217);
const url = 'http://example.invalid/';
const row = { name: 'Jabłka', quantity: 0.5, unit: 'kg', totalPriceMinor: 123 };
const receipt = { merchantName: 'Shop', currencyCode: 'EUR', totalMinor: 123, items: [row], warnings: [] };
const send = request => analyzeReceipt(jpeg, new AbortController().signal, url, request);

test('POST uploads one JPEG with intact bytes and accepts a validated response', async () => {
  let upload;
  const result = await send(async (endpoint, options) => {
    upload = new Request(endpoint, options);
    return Response.json(receipt);
  });
  assert.equal(upload.url, url + 'api/receipts/analyze');
  assert.equal(upload.method, 'POST');
  const data = await upload.formData();
  assert.deepEqual([...data.keys()], ['image']);
  assert.equal(data.get('image').type, 'image/jpeg');
  assert.deepEqual(await data.get('image').bytes(), jpeg);
  assert.deepEqual(result, receipt);
});

test('rejects invalid responses before opening review', async () => {
  for (const patch of [
    { currencyCode: 'ZZZ' }, { totalMinor: -1 }, { items: [{}] },
    { items: [{ ...row, totalPriceMinor: 1.2 }] }, { items: [{ ...row, unit: 'pcs' }] },
    { warnings: [{ code: 'BAD', message: 'Bad reference', itemIndex: 1 }] },
  ]) await assert.rejects(send(async () => Response.json({ ...receipt, ...patch })), /Invalid receipt/);
  await assert.rejects(send(async () => new Response('bad json')), /Invalid receipt/);
});

test('offline and HTTP failures do not retry', async () => {
  await assert.rejects(send(async () => { throw new Error(); }), /Cannot reach/);
  for (const [status, message] of [[413, /large/], [422, /Invalid photo/], [429, /limit/], [503, /unavailable/]]) {
    let calls = 0;
    await assert.rejects(send(async () => {
      calls++;
      return new Response(null, { status });
    }), message);
    assert.equal(calls, 1);
  }
});

test('cancel aborts upload, ignores late response and prevents an already canceled request', async () => {
  const operation = new AbortController();
  const late = Promise.withResolvers();
  let signal;
  const pending = analyzeReceipt(jpeg, operation.signal, url, (_, options) => {
    signal = options.signal;
    return late.promise;
  });
  operation.abort();
  assert.ok(signal.aborted);
  late.resolve(Response.json(receipt));
  await assert.rejects(pending, /Canceled/);
  await assert.rejects(analyzeReceipt(jpeg, operation.signal, url, assert.fail), /Canceled/);
});

test('timeout stops waiting even if the transport never resolves', async () => {
  await assert.rejects(analyzeReceipt(jpeg, new AbortController().signal, url, () => new Promise(() => {}), 5), /timed out/);
});

test('incomplete products are retained, block approval and can be fixed or explicitly removed', async () => {
  const result = await send(async () => Response.json({
    ...receipt, items: Object.keys(row).map(field => ({ ...row, [field]: null })),
  }));
  reviews.getState().begin(result);
  const review = reviews.getState().review;
  assert.equal(review.items.length, 4);
  assert.equal(reviewTotal(review.items), null);
  for (const item of review.items) {
    assert.ok(drafts.getState().startFromReview({ ...review, items: [item] }, 'EUR', true));
    assert.equal(drafts.getState().draft, null);
  }
  reviews.getState().save(row, review.items[0].id);
  for (const item of review.items.slice(1)) reviews.getState().remove(item.id);
  assert.equal(reviewTotal(reviews.getState().review.items), 123);
  assert.equal(drafts.getState().draft, null);
  reviews.getState().clear();
});

test('approval preserves reviewed values and assigns independent unique IDs without overwriting a draft', () => {
  reviews.getState().begin(receipt);
  reviews.getState().save({ ...row, totalPriceMinor: 0 });
  const review = reviews.getState().review;
  const { startFromReview, resetDraft } = drafts.getState();
  assert.ok(startFromReview(review, 'ZZZ', true));
  assert.ok(startFromReview(review, 'PLN', false));
  assert.equal(startFromReview(review, 'PLN', true), null);
  const saved = drafts.getState().draft;
  assert.equal(saved.currencyCode, 'PLN');
  assert.deepEqual(saved.items[0], { ...row, id: saved.items[0].id });
  assert.equal(saved.items[1].totalPriceMinor, 0);
  assert.ok(startFromReview(review, 'EUR', true));
  assert.equal(drafts.getState().draft, saved);
  drafts.getState().addItem(row);
  assert.equal(new Set(drafts.getState().draft.items.map(item => item.id)).size, 3);
  resetDraft();
  reviews.getState().clear();
});

test('discrepancies, missing totals, discounts and charges need confirmation without changing prices', () => {
  for (const patch of [{ totalMinor: 99 }, { totalMinor: null },
    ...['DISCOUNT_UNCERTAIN', 'ADDITIONAL_CHARGE'].map(code => ({ warnings: [{ code, message: 'Check' }] }))]) {
    reviews.getState().begin({ ...receipt, ...patch });
    const review = reviews.getState().review;
    assert.ok(drafts.getState().startFromReview(review, 'EUR', false));
    assert.equal(drafts.getState().draft, null);
    assert.equal(drafts.getState().startFromReview(review, 'EUR', true), null);
    assert.equal(drafts.getState().draft.items[0].totalPriceMinor, 123);
    drafts.getState().resetDraft();
    reviews.getState().clear();
  }
});

test('returning to review keeps participants and rejects outdated item references', () => {
  reviews.getState().begin(receipt);
  const actions = drafts.getState();
  assert.equal(actions.startFromReview(reviews.getState().review, 'EUR', false), null);
  const before = drafts.getState().draft.items;
  actions.addParticipant('Anna');
  actions.addItem(row);
  assert.ok(actions.confirmScanCurrency('PLN', before));
  assert.equal(drafts.getState().draft.currencyCode, 'EUR');
  assert.equal(actions.confirmScanCurrency('PLN', drafts.getState().draft.items), null);
  assert.equal(drafts.getState().draft.currencyCode, 'PLN');
  assert.equal(drafts.getState().draft.participants[0].name, 'Anna');
  actions.resetDraft();
  reviews.getState().clear();
});
