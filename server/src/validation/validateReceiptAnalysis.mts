import { addReviewWarnings, normalizeCurrency, normalizeName, normalizeUnit } from './normalizeReceiptAnalysis.mts';
import { record, parseReceiptAnalysis, type ReceiptAnalysis } from '../types/receiptAnalysis.mts';

export function validateReceiptAnalysis(value: unknown): ReceiptAnalysis {
  if (!record(value)) throw new Error('Invalid analysis');
  const { totalMinor, warnings } = value;
  const merchantName = normalizeName(value.merchantName);
  const currencyCode = normalizeCurrency(value.currencyCode);
  if (!Array.isArray(value.items)) throw new Error('Invalid items');
  const rows = value.items.map(row => {
    if (!record(row) || !Object.keys(row).length) throw new Error('Invalid item');
    return {
      ...row,
      name: normalizeName(row.name ?? null),
      quantity: row.quantity ?? null,
      unit: normalizeUnit(row.unit ?? null),
      totalPriceMinor: row.totalPriceMinor ?? null,
    };
  });
  const receipt = parseReceiptAnalysis({ merchantName, currencyCode, items: rows, totalMinor, warnings });
  const { items } = receipt;
  const complete = items.length > 0 && items.every(row => row.totalPriceMinor !== null);
  const sum = items.reduce((total, row) => total + (row.totalPriceMinor ?? 0), 0);
  const checked = [...receipt.warnings];
  if (complete && totalMinor !== null && sum !== totalMinor && !checked.some(w => w.code === 'TOTAL_MISMATCH')) {
    checked.push({ code: 'TOTAL_MISMATCH', field: 'totalMinor', message: 'Item prices differ from the printed total.' });
  }
  return addReviewWarnings({ ...receipt, warnings: checked });
}
