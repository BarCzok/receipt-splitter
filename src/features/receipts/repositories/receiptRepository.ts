import type { SQLiteDatabase } from 'expo-sqlite';

import { getDatabase } from '@/database/database';
import type { Receipt, ReceiptDraft } from '@/types/receipt';
import { isValidPriceMinor } from '@/utils/receiptInput';
import { hasValidMetadata, isValidId, parseReceipt } from '../utils/receiptValidation';

export type ReceiptListItem = Pick<Receipt, 'id' | 'name' | 'createdAt' | 'currencyCode'> & {
  totalMinor: number;
};

type ReceiptRow = ReceiptListItem & { dataJson: string; updatedAt: Receipt['updatedAt'] };

const metadataColumns = `
  id, name, created_at AS createdAt, currency_code AS currencyCode, total_minor AS totalMinor
`;

function prepareReceipt(receipt: Receipt) {
  try {
    const dataJson = JSON.stringify(receipt);
    // Derive columns from the exact snapshot that will be stored.
    return { ...parseReceipt(dataJson), dataJson };
  } catch (cause) {
    throw new Error('INVALID_RECEIPT', { cause });
  }
}

export async function createReceiptFromDraft(draft: ReceiptDraft): Promise<Receipt> {
  const database = await getDatabase();
  let row;
  try {
    row = await database.getFirstAsync<{ id: string }>('SELECT lower(hex(randomblob(16))) AS id');
  } catch (cause) {
    throw new Error('SAVE_FAILED', { cause });
  }
  if (!row) throw new Error('SAVE_FAILED');

  return prepareReceipt({ ...draft, id: row.id, createdAt: new Date().toISOString(), updatedAt: null }).receipt;
}

export async function saveReceipt(input: Receipt): Promise<void> {
  const { receipt, totalMinor, dataJson } = prepareReceipt(input);
  if (receipt.updatedAt !== null) throw new Error('INVALID_RECEIPT');
  const database = await getDatabase();
  let result;
  try {
    result = await database.runAsync(
      `INSERT INTO receipts (id, name, created_at, currency_code, total_minor, data_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(id) DO NOTHING`,
      receipt.id, receipt.name, receipt.createdAt, receipt.currencyCode, totalMinor, dataJson,
    );
  } catch (cause) {
    throw new Error('SAVE_FAILED', { cause });
  }
  if (result.changes === 0) throw new Error('DUPLICATE_RECEIPT');
}

export async function getReceipts(): Promise<ReceiptListItem[]> {
  const database = await getDatabase();
  let rows;
  try {
    rows = await database.getAllAsync<ReceiptListItem>(
      `SELECT ${metadataColumns} FROM receipts ORDER BY created_at DESC, id DESC`,
    );
  } catch (cause) {
    throw new Error('READ_FAILED', { cause });
  }
  for (const row of rows) {
    if (!hasValidMetadata(row) || !isValidPriceMinor(row.totalMinor)) {
      throw new Error('CORRUPTED_RECEIPT', { cause: row.id });
    }
  }
  return rows;
}

export async function getReceiptById(id: string): Promise<Receipt | null> {
  if (!isValidId(id)) throw new Error('INVALID_ID');
  return readReceipt(await getDatabase(), id);
}

async function readReceipt(database: SQLiteDatabase, id: string): Promise<Receipt | null> {
  let row;
  try {
    row = await database.getFirstAsync<ReceiptRow>(
      `SELECT ${metadataColumns}, updated_at AS updatedAt, data_json AS dataJson FROM receipts WHERE id = ?`, id,
    );
  } catch (cause) {
    throw new Error('READ_FAILED', { cause });
  }
  if (!row) return null;

  try {
    const { receipt, totalMinor } = parseReceipt(row.dataJson);
    if (receipt.id !== row.id || receipt.name !== row.name || receipt.createdAt !== row.createdAt
      || receipt.updatedAt !== row.updatedAt || receipt.currencyCode !== row.currencyCode
      || totalMinor !== row.totalMinor) {
      throw new Error('Receipt metadata mismatch');
    }
    return receipt;
  } catch (cause) {
    throw new Error('CORRUPTED_RECEIPT', { cause });
  }
}

// Item and participant order affect the display and split. Assignment order does not.
function editableData(receipt: ReceiptDraft) {
  const assigned = new Map(receipt.assignments.map(a => [a.itemId, a.participantIds]));
  return JSON.stringify({
    name: receipt.name,
    currencyCode: receipt.currencyCode,
    items: receipt.items.map(({ id, name, quantity, unit, totalPriceMinor }) => ({
      id, name, quantity, unit, totalPriceMinor,
      participantIds: assigned.get(id)?.slice().sort(),
    })),
    participants: receipt.participants.map(({ id, name }) => ({ id, name })),
  });
}

export async function updateReceipt(id: string, draft: ReceiptDraft): Promise<Receipt> {
  if (!isValidId(id)) throw new Error('INVALID_ID');
  const database = await getDatabase();
  let result: Receipt | undefined;

  await database.withExclusiveTransactionAsync(async transaction => {
    const original = await readReceipt(transaction, id);
    if (!original) throw new Error('RECEIPT_NOT_FOUND');

    const { receipt, totalMinor, dataJson } = prepareReceipt({
      ...draft, id, createdAt: original.createdAt, updatedAt: new Date().toISOString(),
    });
    if (editableData(receipt) === editableData(original)) {
      result = original;
      return;
    }

    try {
      const update = await transaction.runAsync(
        `UPDATE receipts SET name = ?, currency_code = ?, total_minor = ?, data_json = ?, updated_at = ?
         WHERE id = ?`,
        receipt.name, receipt.currencyCode, totalMinor, dataJson, receipt.updatedAt, id,
      );
      if (update.changes !== 1) throw new Error('Expected one updated receipt');
      result = receipt;
    } catch (cause) {
      throw new Error('UPDATE_FAILED', { cause });
    }
  });
  if (!result) throw new Error('UPDATE_FAILED');
  return result;
}

export async function deleteReceipt(id: string): Promise<boolean> {
  if (!isValidId(id)) throw new Error('INVALID_ID');
  const database = await getDatabase();
  try {
    const result = await database.runAsync('DELETE FROM receipts WHERE id = ?', id);
    return result.changes > 0;
  } catch (cause) {
    throw new Error('DELETE_FAILED', { cause });
  }
}
