import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

// Node does not resolve Expo's @/ alias or extensionless TypeScript imports.
const src = new URL('../src/', import.meta.url);
const features = new URL('features/receipts/', src);
let session = 0;
registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith(src.href) && new URL(url).pathname.endsWith('.ts')) {
      return nextLoad(url, { ...context, format: 'module-typescript' });
    }
    return nextLoad(url, context);
  },
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo-sqlite') return { url: import.meta.url, shortCircuit: true };
    if (specifier.startsWith('@/')) {
      const url = new URL(specifier.slice(2) + '.ts', src);
      // A fresh database module resets its cached connection on each simulated restart.
      if (specifier === '@/database/database') url.search = String(session);
      return nextResolve(url.href, context);
    }
    if (context.parentURL?.startsWith(src.href) && specifier.startsWith('.')) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});

const { calculateReceiptSplit } = await import(new URL('utils/calculateReceiptSplit.ts', features));
const { parseReceipt } = await import(new URL('utils/receiptValidation.ts', features));

// Top-level node:test cases run sequentially. Only the current fixture can open a file.
let fixture;
export async function openDatabaseAsync() {
  const db = new DatabaseSync(fixture.path);
  fixture.connections.push(db);
  return {
    closeAsync: async () => db.close(),
    execAsync: async sql => db.exec(sql),
    getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args) ?? null,
    getAllAsync: async (sql, ...args) => db.prepare(sql).all(...args),
    runAsync: async (sql, ...args) => db.prepare(sql).run(...args),
    async withExclusiveTransactionAsync(callback) {
      db.exec('BEGIN EXCLUSIVE');
      try {
        await callback(this);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

async function loadModules() {
  session++;
  const database = await import('@/database/database');
  const repository = await import(new URL('repositories/receiptRepository.ts?' + session, features));
  return { ...database, ...repository };
}

async function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'splitit-test-'));
  const path = join(directory, 'test.db');
  const connections = [];
  fixture = { path, connections };
  t.after(() => {
    fixture = undefined;
    try {
      for (const db of connections) if (db.isOpen) db.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
      assert.equal(existsSync(directory), false);
    }
  });
  return { path, connections, ...await loadModules() };
}

const item = { id: 'i', name: 'Pizza', quantity: 1, unit: 'pcs', totalPriceMinor: 4599 };
const assignment = { itemId: 'i', participantIds: ['c', 'b', 'a'] };
const draft = {
  name: "O'Brien'; DROP TABLE receipts;--",
  currencyCode: 'PLN',
  items: [item],
  participants: ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase() })),
  assignments: [assignment],
};
const receipt = { ...draft, id: 'one', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: null };

test('SQLite initializes once, creates the schema and index, and preserves data on restart', async t => {
  const db = await setup(t);
  const [first, second] = await Promise.all([db.getDatabase(), db.getDatabase()]);
  assert.equal(first, second);
  assert.equal(db.connections.length, 1);
  assert.equal((await first.getFirstAsync('PRAGMA user_version')).user_version, 2);
  assert.ok(await first.getFirstAsync("SELECT name FROM sqlite_master WHERE name='receipts_created_at_idx'"));
  await db.saveReceipt(receipt);
  await first.closeAsync();
  const restarted = await loadModules();
  assert.deepEqual(await restarted.getReceiptById(receipt.id), receipt);
  assert.equal(db.connections.length, 2);
});

test('Failed migration rolls back CREATE TABLE and allows retry', async t => {
  const db = await setup(t);
  const seed = new DatabaseSync(db.path);
  db.connections.push(seed);
  seed.exec('CREATE TABLE receipts_created_at_idx (id TEXT)');
  await assert.rejects(db.getDatabase(), /DATABASE_INIT_FAILED/);
  assert.equal(db.connections.at(-1).isOpen, false);
  assert.equal(seed.prepare('PRAGMA user_version').get().user_version, 0);
  assert.equal(seed.prepare("SELECT name FROM sqlite_master WHERE name='receipts'").get(), undefined);
  seed.exec('DROP TABLE receipts_created_at_idx');
  await db.getDatabase();
  assert.equal(seed.prepare('PRAGMA user_version').get().user_version, 2);
});

test('Newer schema is rejected without changing existing records', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  const connection = await db.getDatabase();
  await connection.execAsync('PRAGMA user_version = 3');
  await connection.closeAsync();
  await assert.rejects((await loadModules()).getDatabase(), /DATABASE_INIT_FAILED/);
  const check = new DatabaseSync(db.path);
  db.connections.push(check);
  assert.equal(check.prepare('PRAGMA user_version').get().user_version, 3);
  assert.equal(check.prepare('SELECT id FROM receipts').get().id, receipt.id);
});

test('Draft conversion creates independent snapshots and unique IDs across restarts', async t => {
  const db = await setup(t);
  const a = await db.createReceiptFromDraft(draft);
  assert.notEqual(a.items[0], draft.items[0]);
  assert.match(a.id, /^[a-f0-9]{32}$/);
  assert.deepEqual(await db.getReceipts(), []);
  await (await db.getDatabase()).closeAsync();
  const b = await (await loadModules()).createReceiptFromDraft(draft);
  assert.notEqual(a.id, b.id);
});

test('List returns metadata sorted by date then ID, duplicate cannot replace original', async t => {
  const db = await setup(t);
  const newer = { ...receipt, id: 'a', name: '', createdAt: '2026-02-01T00:00:00.000Z' };
  await db.saveReceipt(newer);
  await db.saveReceipt(receipt);
  await db.saveReceipt({ ...newer, id: 'b' });
  await assert.rejects(db.saveReceipt({ ...receipt, name: 'changed' }), /DUPLICATE_RECEIPT/);
  assert.deepEqual(await db.getReceiptById(receipt.id), receipt);
  const rows = await db.getReceipts();
  assert.deepEqual(rows.map(row => row.id), ['b', 'a', 'one']);
  assert.deepEqual({ ...rows[1] }, {
    id: 'a', name: '', createdAt: newer.createdAt, currencyCode: 'PLN', totalMinor: 4599,
  });
});

test('Lookup and deletion distinguish invalid, missing and matching IDs', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  await db.saveReceipt({ ...receipt, id: 'two' });
  for (const id of ['', ' ', 'a\0b', null]) {
    await assert.rejects(db.deleteReceipt(id), /INVALID_ID/);
    await assert.rejects(db.getReceiptById(id), /INVALID_ID/);
  }
  assert.equal(await db.deleteReceipt("' OR 1=1 --"), false);
  assert.equal(await db.deleteReceipt('one'), true);
  assert.equal(await db.deleteReceipt('one'), false);
  assert.equal(await db.getReceiptById('one'), null);
  assert.equal((await db.getReceiptById('two')).id, 'two');
});

test('Malformed JSON and inconsistent metadata are reported and retained', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  const connection = await db.getDatabase();
  for (const json of ['{', 'null', '{}', JSON.stringify({ ...receipt, name: 'changed' })]) {
    await connection.runAsync('UPDATE receipts SET data_json = ?', json);
    await assert.rejects(db.getReceiptById('one'), /CORRUPTED_RECEIPT/);
    assert.equal((await connection.getFirstAsync('SELECT data_json FROM receipts')).data_json, json);
  }
  await connection.runAsync('UPDATE receipts SET data_json = ?, total_minor = 1', JSON.stringify(receipt));
  await assert.rejects(db.getReceiptById('one'), /CORRUPTED_RECEIPT/);
  assert.equal((await db.getReceipts()).length, 1);
});

test('Closed connection reports operation-specific errors', async t => {
  const db = await setup(t);
  await (await db.getDatabase()).closeAsync();
  await assert.rejects(db.saveReceipt(receipt), /SAVE_FAILED/);
  await assert.rejects(db.getReceipts(), /READ_FAILED/);
  await assert.rejects(db.getReceiptById('one'), /READ_FAILED/);
  await assert.rejects(db.deleteReceipt('one'), /DELETE_FAILED/);
});

test('Validation rejects invalid metadata, names, units and quantities', () => {
  for (const patch of [
    { id: '' }, { name: null }, { createdAt: '2026-02-30T00:00:00.000Z' }, { currencyCode: 'pln' },
    { items: [null] }, { items: [{ ...item, unit: 'box' }] }, { items: [{ ...item, quantity: 0.5 }] },
    { participants: [{ id: 'a', name: ' ' }, ...draft.participants.slice(1)] },
  ]) {
    assert.throws(() => parseReceipt(JSON.stringify({ ...receipt, ...patch })), /Invalid receipt structure/);
  }
  const kg = { ...receipt, items: [{ ...item, unit: 'kg', quantity: 0.5 }] };
  assert.deepEqual(parseReceipt(JSON.stringify(kg)), { receipt: kg, totalMinor: 4599 });
});

for (const [price, expected] of [
  [0, [0, 0, 0]],
  [1, [1, 0, 0]],
  [2, [1, 1, 0]],
  [99, [33, 33, 33]],
  [100, [34, 33, 33]],
  [101, [34, 34, 33]],
]) {
  test(`Split ${price} minor units in participant order despite reversed assignment`, () => {
    const result = calculateReceiptSplit({ ...draft, items: [{ ...item, totalPriceMinor: price }] });
    assert.equal(result.ok, true);
    assert.deepEqual(result.split.participants.map(p => p.participantId), ['a', 'b', 'c']);
    assert.deepEqual(result.split.participants.map(p => p.totalMinor), expected);
    assert.equal(result.split.totalMinor, price);
  });
}

test('Each line distributes its own remainder only to assigned participants', () => {
  const { split } = calculateReceiptSplit({
    ...draft,
    participants: [draft.participants[2], draft.participants[0], draft.participants[1]],
    items: [{ ...item, totalPriceMinor: 5 }, { ...item, id: 'j', totalPriceMinor: 3 }],
    assignments: [
      { itemId: 'i', participantIds: ['b', 'a'] },
      { itemId: 'j', participantIds: ['a', 'c'] },
    ],
  });
  assert.deepEqual(split.participants.map(p => [p.participantId, p.totalMinor, p.items.map(i => i.shareMinor)]),
    [['c', 2, [2]], ['a', 4, [3, 1]], ['b', 2, [2]]]);
  assert.equal(split.totalMinor, 8);
});

const invalidSplits = [
  ['NO_ITEMS', { items: [] }],
  ['NOT_ENOUGH_PARTICIPANTS', { participants: draft.participants.slice(0, 1) }],
  ['DUPLICATE_PARTICIPANT_ID', { participants: [...draft.participants, draft.participants[0]] }],
  ['DUPLICATE_ITEM_ID', { items: [item, item] }],
  ['INVALID_ITEM_PRICE', { items: [{ ...item, totalPriceMinor: -1 }] }],
  ['INVALID_ITEM_PRICE', { items: [{ ...item, totalPriceMinor: 1.2 }] }],
  ['TOTAL_OVERFLOW', { items: [item, { ...item, id: 'j', totalPriceMinor: Number.MAX_SAFE_INTEGER }] }],
  ['UNKNOWN_ITEM', { assignments: [{ ...assignment, itemId: 'missing' }] }],
  ['DUPLICATE_ASSIGNMENT', { assignments: [assignment, assignment] }],
  ['EMPTY_ASSIGNMENT', { assignments: [{ ...assignment, participantIds: [] }] }],
  ['UNASSIGNED_ITEM', { assignments: [] }],
  ['UNKNOWN_ASSIGNED_PARTICIPANT', { assignments: [{ ...assignment, participantIds: ['x'] }] }],
  ['DUPLICATE_ASSIGNED_PARTICIPANT', { assignments: [{ ...assignment, participantIds: ['a', 'a'] }] }],
];

for (const [code, patch] of invalidSplits) {
  const detail = code === 'INVALID_ITEM_PRICE' ? ` (${patch.items[0].totalPriceMinor})` : '';
  test(`Split rejects ${code}${detail}`, () => {
    const result = calculateReceiptSplit({ ...draft, ...patch });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, code);
  });
}

test('Invalid splits never reach storage', async t => {
  const db = await setup(t);
  for (const [, patch] of invalidSplits) {
    await assert.rejects(db.saveReceipt({ ...receipt, ...patch }), /INVALID_RECEIPT/);
  }
  assert.deepEqual(await db.getReceipts(), []);
});

const { createSaveReceiptSession } = await import(new URL('utils/saveReceiptSession.ts', features));

test('Summary saves once on rapid taps and normalizes whitespace', async t => {
  const db = await setup(t);
  const session = createSaveReceiptSession(db);
  const first = session.save(draft, '  Dinner   with   friends  ');
  assert.equal(session.isSaving(), true);
  assert.equal(await session.save(draft, 'Second tap'), false);
  assert.equal(await first, true);
  const rows = await db.getReceipts();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Dinner with friends');
});

test('Retry uses the same prepared object, ID and date after a failed insert', async t => {
  const db = await setup(t);
  const attempts = [];
  const session = createSaveReceiptSession({
    ...db,
    async saveReceipt(value) {
      attempts.push(value);
      if (attempts.length === 1) throw new Error('SAVE_FAILED');
      await db.saveReceipt(value);
    },
  });
  await assert.rejects(session.save(draft, '   '), /SAVE_FAILED/);
  assert.equal(session.isSaving(), false);
  assert.deepEqual(await db.getReceipts(), []);
  assert.equal(await session.save(draft, ''), true);
  assert.equal(attempts[0], attempts[1]);
  assert.equal(attempts[1].name, 'Untitled receipt');
  assert.deepEqual(await db.getReceiptById(attempts[0].id), attempts[0]);
});

test('Successful insert with lost acknowledgement is confirmed by reading back', async t => {
  const db = await setup(t);
  const session = createSaveReceiptSession({
    ...db,
    async saveReceipt(value) {
      await db.saveReceipt(value);
      throw new Error('SAVE_FAILED');
    },
  });
  assert.equal(await session.save(draft, 'Lunch'), true);
  assert.equal((await db.getReceipts()).length, 1);
});

test('Unconfirmed insert is retried without creating a second row', async t => {
  const db = await setup(t);
  let first = true;
  const session = createSaveReceiptSession({
    ...db,
    async saveReceipt(value) {
      await db.saveReceipt(value);
      throw new Error('SAVE_FAILED');
    },
    async getReceiptById(id) {
      if (first) {
        first = false;
        throw new Error('READ_FAILED');
      }
      return db.getReceiptById(id);
    },
  });
  await assert.rejects(session.save(draft, 'Lunch'), /SAVE_UNCONFIRMED/);
  assert.equal(session.isSaving(), false);
  assert.equal(await session.save(draft, 'Lunch'), true);
  assert.equal((await db.getReceipts()).length, 1);
});

test('Matching ID and metadata with different assignments cannot confirm a save', async t => {
  const db = await setup(t);
  const original = { ...receipt, assignments: [{ ...assignment, participantIds: ['a'] }] };
  await db.saveReceipt(original);
  const session = createSaveReceiptSession({ ...db, createReceiptFromDraft: async () => receipt });
  await assert.rejects(session.save(draft, receipt.name), /RECEIPT_CONFLICT/);
  assert.equal(session.isSaving(), false);
  assert.deepEqual(await db.getReceiptById(receipt.id), original);
});

test('Home data starts empty and a fresh read places a new save ahead of older receipts', async t => {
  const db = await setup(t);
  assert.deepEqual(await db.getReceipts(), []);

  for (const day of [3, 5, 1, 4, 2]) {
    await db.saveReceipt({
      ...receipt, id: String(day), createdAt: `2026-01-0${day}T12:00:00.000Z`,
    });
  }
  assert.deepEqual((await db.getReceipts()).map(row => row.id), ['5', '4', '3', '2', '1']);

  await db.saveReceipt({ ...receipt, id: '6', createdAt: '2026-01-06T12:00:00.000Z' });
  const refreshed = await db.getReceipts();
  assert.deepEqual(refreshed.map(row => row.id), ['6', '5', '4', '3', '2', '1']);
});

test('Details restore item assignments, currency and remainder order from SQLite', async t => {
  const db = await setup(t);
  const saved = {
    ...receipt,
    currencyCode: 'EUR',
    items: [{ ...item, totalPriceMinor: 101 }, { ...item, id: 'j', totalPriceMinor: 5 }],
    assignments: [{ itemId: 'j', participantIds: ['c', 'b'] }, assignment],
  };
  await db.saveReceipt(saved);
  const loaded = await db.getReceiptById(saved.id);
  assert.deepEqual(loaded, saved);
  const { split } = calculateReceiptSplit(loaded);
  assert.equal(split.currencyCode, 'EUR');
  assert.equal(split.totalMinor, 106);
  assert.deepEqual(split.participants.map(p => [p.participantId, p.totalMinor, p.items.map(i => i.shareMinor)]),
    [['a', 34, [34]], ['b', 37, [34, 3]], ['c', 35, [33, 2]]]);
});

test('Details distinguish invalid ID from unknown receipt', async t => {
  const db = await setup(t);
  await assert.rejects(db.getReceiptById('  '), /INVALID_ID/);
  assert.equal(await db.getReceiptById('missing'), null);
});

const { filterReceipts } = await import(new URL('utils/filterReceipts.ts', features));

test('History search ignores case and repeated whitespace, preserving newest-first order', async t => {
  const db = await setup(t);
  for (const [id, name] of [['1', 'Łódź  Centrum'], ['2', 'Dinner'], ['3', 'ŁÓDŹ Centrum II']]) {
    await db.saveReceipt({ ...receipt, id, name });
  }
  const rows = await db.getReceipts();
  assert.deepEqual(filterReceipts(rows, '  łódź   CEN ').map(row => row.id), ['3', '1']);
  assert.deepEqual(filterReceipts(rows, '   '), rows);
  assert.deepEqual(filterReceipts(rows, 'missing'), []);
});

test('History searches the displayed fallback name and handles empty data', () => {
  const rows = [{ ...receipt, name: '' }, { ...receipt, name: '  ' }];
  assert.deepEqual(filterReceipts(rows, ' untitled  RECEIPT '), rows);
  assert.deepEqual(filterReceipts([], ''), []);
});

test('After deletion history loses only the selected ID and Home gets the next receipt', async t => {
  const db = await setup(t);
  for (let day = 1; day <= 7; day++) {
    await db.saveReceipt({ ...receipt, id: String(day), createdAt: `2026-01-0${day}T12:00:00.000Z` });
  }
  const before = await db.getReceipts();
  assert.equal(filterReceipts(before, '').length, 7);
  assert.equal(await db.deleteReceipt('6'), true);
  assert.equal(await db.deleteReceipt('6'), false);
  const after = await db.getReceipts();
  assert.deepEqual(after, before.filter(row => row.id !== '6'));
  assert.deepEqual(after.slice(0, 5).map(row => row.id), ['7', '5', '4', '3', '2']);
});

test('Migration from v1 preserves old JSON and reads missing updatedAt as null', async t => {
  const db = await setup(t);
  const seed = new DatabaseSync(db.path);
  db.connections.push(seed);
  seed.exec(`
    CREATE TABLE receipts (
      id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL,
      currency_code TEXT NOT NULL, total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
      data_json TEXT NOT NULL
    );
    CREATE INDEX receipts_created_at_idx ON receipts (created_at DESC, id DESC);
    PRAGMA user_version = 1;
  `);
  const legacy = JSON.stringify({ ...receipt, updatedAt: undefined });
  seed.prepare('INSERT INTO receipts VALUES (?, ?, ?, ?, ?, ?)').run(
    receipt.id, receipt.name, receipt.createdAt, receipt.currencyCode, 4599, legacy,
  );
  seed.close();
  assert.deepEqual(await db.getReceiptById(receipt.id), receipt);
  const connection = await db.getDatabase();
  assert.equal((await connection.getFirstAsync('PRAGMA user_version')).user_version, 2);
  const row = await connection.getFirstAsync('SELECT updated_at, data_json FROM receipts');
  assert.equal(row.updated_at, null);
  assert.equal(row.data_json, legacy);
  const edited = await db.updateReceipt(receipt.id, { ...draft, name: 'Updated legacy receipt' });
  assert.ok(edited.updatedAt);
  assert.deepEqual(await db.getReceiptById(receipt.id), edited);
});

test('Fresh receipts have no edit timestamp and invalid or inconsistent timestamps are rejected', async t => {
  const db = await setup(t);
  const fresh = await db.createReceiptFromDraft(draft);
  assert.equal(fresh.updatedAt, null);
  await db.saveReceipt(fresh);
  const connection = await db.getDatabase();
  const row = await connection.getFirstAsync('SELECT updated_at, data_json FROM receipts');
  assert.equal(row.updated_at, null);
  assert.equal(JSON.parse(row.data_json).updatedAt, null);
  assert.throws(() => parseReceipt(JSON.stringify({ ...fresh, updatedAt: 'yesterday' })));
  await connection.runAsync('UPDATE receipts SET updated_at = ?', fresh.createdAt);
  await assert.rejects(db.getReceiptById(fresh.id), /CORRUPTED_RECEIPT/);
});

test('Update preserves identity, recomputes totals and leaves history in creation order', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  await db.saveReceipt({ ...receipt, id: 'two', createdAt: '2026-02-01T00:00:00.000Z' });
  const changes = {
    name: 'Dinner', currencyCode: 'EUR',
    participants: [...draft.participants, { id: 'd', name: 'Dana' }],
    items: [item, { ...item, id: 'j', totalPriceMinor: 101 }],
    assignments: [assignment, { itemId: 'j', participantIds: ['d'] }],
  };
  const before = new Date().toISOString();
  const updated = await db.updateReceipt(receipt.id, { ...changes, id: 'two', createdAt: 'ignored' });
  assert.ok(updated.updatedAt >= before && updated.updatedAt <= new Date().toISOString());
  assert.deepEqual(updated, { ...receipt, ...changes, updatedAt: updated.updatedAt });
  assert.deepEqual(await db.getReceiptById(receipt.id), updated);
  const rows = await db.getReceipts();
  assert.deepEqual(rows.map(row => row.id), ['two', 'one']);
  assert.deepEqual({ ...rows[1] }, {
    id: 'one', name: 'Dinner', createdAt: receipt.createdAt, currencyCode: 'EUR', totalMinor: 4700,
  });
});

test('Only actual edits change the timestamp, even when assignment IDs are reordered', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-01T12:00:00Z') });
  assert.deepEqual(await db.updateReceipt(receipt.id, draft), receipt);
  const first = await db.updateReceipt(receipt.id, { ...draft, name: 'First' });
  t.mock.timers.tick(1000);
  const second = await db.updateReceipt(receipt.id, {
    ...draft, name: 'First', participants: [...draft.participants].reverse(),
  });
  assert.notEqual(first.updatedAt, second.updatedAt);
  t.mock.timers.tick(1000);
  const connection = await db.getDatabase();
  await connection.execAsync(`
    CREATE TRIGGER reject_update BEFORE UPDATE ON receipts
    BEGIN SELECT RAISE(ABORT, 'unexpected write'); END;
  `);
  assert.deepEqual(await db.updateReceipt(receipt.id, second), second);
  assert.deepEqual(await db.updateReceipt(receipt.id, {
    ...second, assignments: [{ ...assignment, participantIds: ['a', 'b', 'c'] }],
  }), second);
  assert.deepEqual(await db.getReceiptById(receipt.id), second);
});

test('Invalid edits and missing targets cannot change or insert rows', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  await assert.rejects(db.updateReceipt(' ', draft), /INVALID_ID/);
  await assert.rejects(db.updateReceipt('absent', draft), /RECEIPT_NOT_FOUND/);
  for (const [, patch] of invalidSplits) {
    await assert.rejects(db.updateReceipt(receipt.id, { ...draft, ...patch }), /INVALID_RECEIPT/);
  }
  assert.equal((await db.getReceipts()).length, 1);
  assert.deepEqual(await db.getReceiptById(receipt.id), receipt);
});

test('A SQLite error after UPDATE rolls back all columns', async t => {
  const db = await setup(t);
  await db.saveReceipt(receipt);
  const connection = await db.getDatabase();
  const before = await connection.getFirstAsync('SELECT * FROM receipts');
  await connection.execAsync(`
    CREATE TRIGGER fail_update AFTER UPDATE ON receipts
    BEGIN SELECT RAISE(FAIL, 'simulated failure'); END;
  `);
  await assert.rejects(db.updateReceipt(receipt.id, { ...draft, name: 'Failed' }), /UPDATE_FAILED/);
  assert.deepEqual(await connection.getFirstAsync('SELECT * FROM receipts'), before);
});

const { useReceiptDraftStore: store } = await import('@/store/receiptDraftStore');
const { parsePriceMinor, formatPriceMinor } = await import('@/utils/receiptInput');

test('Editing creates an independent working copy and avoids existing item and participant IDs', t => {
  const saved = {
    ...receipt, currencyCode: 'EUR',
    items: [{ ...item, id: 'item-1' }],
    participants: [{ id: 'participant-1', name: 'A' }, { id: 'participant-2', name: 'B' }],
    assignments: [{ itemId: 'item-1', participantIds: ['participant-1', 'participant-2'] }],
  };
  const actions = store.getState();
  t.after(actions.resetDraft);
  assert.equal(actions.startEditing(saved), null);
  const copy = store.getState().draft;
  assert.equal(store.getState().editingReceipt.id, saved.id);
  assert.equal(copy.name, saved.name);
  assert.equal(copy.currencyCode, 'EUR');
  assert.equal(actions.hasEditChanges(), false);
  assert.notEqual(copy.items[0], saved.items[0]);
  assert.notEqual(copy.participants[0], saved.participants[0]);
  assert.notEqual(copy.assignments[0].participantIds, saved.assignments[0].participantIds);
  assert.equal(actions.addItem({ name: 'Soup', quantity: 1, unit: 'pcs', totalPriceMinor: 125 }), null);
  assert.equal(actions.addParticipant('C'), null);
  const working = store.getState().draft;
  assert.equal(new Set(working.items.map(i => i.id)).size, 2);
  assert.equal(new Set(working.participants.map(p => p.id)).size, 3);
  assert.equal(actions.hasEditChanges(), true);
  actions.removeParticipant('participant-1');
  assert.deepEqual(store.getState().draft.assignments[0].participantIds, ['participant-2']);
  assert.equal(saved.assignments[0].participantIds.length, 2);
  actions.removeItem('item-1');
  assert.deepEqual(store.getState().draft.assignments, []);
});

test('Neither a new draft nor an active edit can be silently replaced', t => {
  const actions = store.getState();
  t.after(actions.resetDraft);
  assert.equal(actions.startDraft(), null);
  const active = store.getState().draft;
  assert.ok(actions.startEditing(receipt));
  assert.equal(store.getState().draft, active);
  actions.resetDraft();
  actions.startEditing(receipt);
  assert.ok(actions.startDraft());
  assert.ok(actions.startEditing({ ...receipt, id: 'other' }));
  assert.equal(store.getState().editingReceipt.id, receipt.id);
});

test('Reverting changes clears dirty state and discarding the last item leaves SQLite intact', async t => {
  const db = await setup(t);
  const actions = store.getState();
  t.after(actions.resetDraft);
  await db.saveReceipt(receipt);
  actions.startEditing(await db.getReceiptById(receipt.id));
  actions.toggleItemParticipant('i', 'b');
  assert.equal(actions.hasEditChanges(), true);
  actions.toggleItemParticipant('i', 'b');
  assert.equal(actions.hasEditChanges(), false);
  actions.removeItem('i');
  assert.equal(actions.hasEditChanges(), true);
  actions.resetDraft();
  assert.equal(store.getState().draft, null);
  assert.equal(store.getState().editingReceipt, null);
  assert.deepEqual(await db.getReceiptById(receipt.id), receipt);
});

test('Edit retries update only once on double tap, then resets to creation mode', async t => {
  const db = await setup(t);
  const actions = store.getState();
  t.after(actions.resetDraft);
  await db.saveReceipt(receipt);
  actions.startEditing(receipt);
  actions.updateParticipant('a', 'Anna');
  const working = store.getState().draft;
  let attempts = 0;
  const session = createSaveReceiptSession({
    async updateReceipt(id, changes) {
      attempts++;
      if (attempts === 1) throw new Error('UPDATE_FAILED');
      return db.updateReceipt(id, changes);
    },
  });
  await assert.rejects(session.save(working, 'Dinner', receipt.id), /UPDATE_FAILED/);
  assert.equal(store.getState().draft, working);
  assert.equal(session.isSaving(), false);
  const retry = session.save(working, '  Dinner   out ', receipt.id);
  assert.equal(await session.save(working, 'Duplicate', receipt.id), false);
  assert.equal(await retry, true);
  assert.equal(attempts, 2);
  actions.resetDraft();
  const saved = await db.getReceiptById(receipt.id);
  assert.equal(saved.name, 'Dinner out');
  assert.equal(saved.participants[0].name, 'Anna');
  assert.equal(saved.createdAt, receipt.createdAt);
  assert.ok(saved.updatedAt);
  assert.equal((await db.getReceipts()).length, 1);
  assert.equal(actions.startDraft(), null);
  assert.equal(store.getState().editingReceipt, null);
  assert.deepEqual(store.getState().draft.items, []);
});

test('Saving an untouched legacy name does not mark the receipt as edited', async t => {
  const db = await setup(t);
  const original = { ...receipt, name: '' };
  await db.saveReceipt(original);
  const session = createSaveReceiptSession(db);
  assert.equal(await session.save({ ...draft, name: '' }, '', original.id), true);
  assert.deepEqual(await db.getReceiptById(original.id), original);
});

test('Item prices round-trip in the original currency without changing PLN defaults', () => {
  for (const code of ['PLN', 'EUR', 'JPY', 'KWD']) {
    assert.equal(parsePriceMinor(formatPriceMinor(1234, code).split(' ')[0], code), 1234);
  }
  assert.equal(parsePriceMinor('12,34'), 1234);
  assert.equal(parsePriceMinor('12,345'), null);
  assert.equal(parsePriceMinor('12,3', 'JPY'), null);
});

test('A pending name edit survives step changes and is cleared by discard', t => {
  const actions = store.getState();
  t.after(actions.resetDraft);
  actions.startEditing(receipt);
  actions.setEditName('Dinner');
  actions.updateParticipant('a', 'Anna');
  assert.equal(store.getState().draft.name, 'Dinner');
  assert.equal(store.getState().editingReceipt.name, receipt.name);
  actions.updateParticipant('a', 'A');
  assert.equal(actions.hasEditChanges(), true);
  actions.setEditName(receipt.name);
  assert.equal(actions.hasEditChanges(), false);
  actions.resetDraft();
  assert.equal(store.getState().draft, null);
});

const { formatReceiptShareText } = await import(new URL('utils/formatReceiptShareText.ts', features));

const sharedSplit = calculateReceiptSplit({
  ...draft,
  participants: [draft.participants[2], draft.participants[0], draft.participants[1]],
  items: [
    { ...item, name: 'Tea', totalPriceMinor: 101 },
    { ...item, id: 'j', name: 'Apple', totalPriceMinor: 50 },
  ],
  assignments: [
    { itemId: 'j', participantIds: ['c'] },
    { itemId: 'i', participantIds: ['a', 'c'] },
  ],
}).split;

test('Default share message preserves split order, individual shares and unassigned people', () => {
  const snapshot = structuredClone(sharedSplit);
  assert.equal(formatReceiptShareText(' Lunch ', sharedSplit), `Lunch
Total: 1,51 PLN

C — 1,01 PLN
• Tea — 0,51 PLN
• Apple — 0,50 PLN

A — 0,50 PLN
• Tea — 0,50 PLN

B — 0,00 PLN

Split with splitIt`);
  assert.deepEqual(sharedSplit, snapshot);
});

test('Unnamed drafts still include every item share', () => {
  const message = formatReceiptShareText('  ', sharedSplit);
  assert.ok(message.startsWith('Untitled receipt\n'));
  assert.equal(message, formatReceiptShareText('Untitled receipt', sharedSplit));
  assert.equal(message.match(/• /g).length, 3);
});

test('Share uses the currency precision for total, participant and item amounts', () => {
  for (const [currencyCode, total, person, share] of [
    ['EUR', '1,51', '1,01', '0,51'],
    ['JPY', '151', '101', '51'],
    ['KWD', '0,151', '0,101', '0,051'],
  ]) {
    const message = formatReceiptShareText('Lunch', { ...sharedSplit, currencyCode });
    assert.ok(message.includes(`Total: ${total} ${currencyCode}`));
    assert.ok(message.includes(`C — ${person} ${currencyCode}`));
    assert.ok(message.includes(`• Tea — ${share} ${currencyCode}`));
  }
});

test('Share keeps long receipt, participant and product names intact', () => {
  const suffix = 'żółć'.repeat(60);
  const { split } = calculateReceiptSplit({
    ...draft,
    items: [{ ...item, name: 'Pizza ' + suffix }],
    participants: [{ id: 'a', name: 'Anna ' + suffix }, ...draft.participants.slice(1)],
  });
  const message = formatReceiptShareText('Dinner ' + suffix, split);
  for (const prefix of ['Dinner ', 'Anna ', 'Pizza ']) assert.ok(message.includes(prefix + suffix));
});

const { receiptShareData, fitsBitmap, canRenderReceipt } = await import(new URL('utils/receiptShareData.ts', features));

test('Image and text contain every participant and individual product share in engine order', () => {
  const data = receiptShareData('   ', sharedSplit);
  assert.equal(data.name, 'Untitled receipt');
  assert.equal(data.total, '1,51 PLN');
  assert.deepEqual(data.participants, [
    { id: 'c', name: 'C', total: '1,01 PLN', items: [
      { id: 'i', name: 'Tea', amount: '0,51 PLN' },
      { id: 'j', name: 'Apple', amount: '0,50 PLN' },
    ] },
    { id: 'a', name: 'A', total: '0,50 PLN', items: [{ id: 'i', name: 'Tea', amount: '0,50 PLN' }] },
    { id: 'b', name: 'B', total: '0,00 PLN', items: [] },
  ]);
  const text = formatReceiptShareText('   ', sharedSplit);
  for (const person of data.participants) {
    assert.ok(text.includes(`${person.name} — ${person.total}`));
    for (const item of person.items) assert.ok(text.includes(`• ${item.name} — ${item.amount}`));
  }
});

test('Bitmap limits use physical pixels and reject empty, tall and memory-heavy images', () => {
  assert.equal(fitsBitmap(400, 1500, 3), true);
  assert.equal(fitsBitmap(400, 0, 3), false);
  assert.equal(fitsBitmap(400, 2000, 2), true);
  assert.equal(fitsBitmap(400, 2000, 3), false);
  assert.equal(fitsBitmap(400, 4097, 2), false);
});

test('Large receipts keep the full text available when the image would be unsafe', () => {
  assert.equal(canRenderReceipt('Lunch', sharedSplit), true);
  const items = Array.from({ length: 350 }, (_, i) => ({ ...item, id: String(i), name: 'Tea ' + i }));
  const { split } = calculateReceiptSplit({
    ...draft, items, assignments: items.map(row => ({ itemId: row.id, participantIds: ['a'] })),
  });
  assert.equal(canRenderReceipt('Lunch', split), false);
  const message = formatReceiptShareText('Lunch', split);
  assert.equal(message.match(/• Tea /g).length, items.length);
  assert.ok(message.includes('• Tea 349 — 45,99 PLN'));
});
