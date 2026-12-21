import type { ItemAssignment, ItemUnit, Participant, Receipt, ReceiptItem } from '@/types/receipt';
import { isValidQuantity } from '@/utils/receiptInput';
import { calculateReceiptSplit } from './calculateReceiptSplit';

const units: readonly ItemUnit[] = ['pcs', 'kg', 'g', 'l', 'ml'];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0');
}

function hasIdAndName(value: unknown): value is Participant & Record<string, unknown> {
  return isObject(value) && isValidId(value.id)
    && typeof value.name === 'string' && value.name.trim().length > 0;
}

function isItem(value: unknown): value is ReceiptItem {
  return hasIdAndName(value)
    && units.some((unit) => unit === value.unit
      && typeof value.quantity === 'number' && isValidQuantity(value.quantity, unit))
    && typeof value.totalPriceMinor === 'number';
}

function isAssignment(value: unknown): value is ItemAssignment {
  return isObject(value) && isValidId(value.itemId)
    && Array.isArray(value.participantIds) && value.participantIds.length > 0
    && value.participantIds.every(isValidId);
}

function isUtcTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value;
}

export function hasValidMetadata(
  value: unknown,
): value is Pick<Receipt, 'id' | 'name' | 'createdAt' | 'currencyCode'> & Record<string, unknown> {
  return isObject(value) && isValidId(value.id)
    && typeof value.name === 'string' && !value.name.includes('\0')
    && typeof value.currencyCode === 'string' && /^[A-Z]{3}$/.test(value.currencyCode)
    && isUtcTimestamp(value.createdAt);
}

function hasReceiptShape(value: unknown): value is Receipt {
  return hasValidMetadata(value)
    && (value.updatedAt === null || isUtcTimestamp(value.updatedAt))
    && Array.isArray(value.items) && value.items.every(isItem)
    && Array.isArray(value.participants) && value.participants.every(hasIdAndName)
    && Array.isArray(value.assignments) && value.assignments.every(isAssignment);
}

export function parseReceipt(json: string): { receipt: Receipt; totalMinor: number } {
  const receipt: unknown = JSON.parse(json);
  // Version 1 snapshots have no edit timestamp.
  if (isObject(receipt) && !('updatedAt' in receipt)) receipt.updatedAt = null;
  if (!hasReceiptShape(receipt)) {
    throw new Error('Invalid receipt structure');
  }

  const result = calculateReceiptSplit(receipt);
  if (!result.ok) throw new Error(result.error.code, { cause: result.error });

  return { receipt, totalMinor: result.split.totalMinor };
}
