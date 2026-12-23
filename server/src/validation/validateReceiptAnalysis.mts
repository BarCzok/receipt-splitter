import { addReviewWarnings, normalizeCurrency, normalizeName, normalizeUnit } from './normalizeReceiptAnalysis.mts';
import { units, type AnalyzedReceiptItem, type AnalysisWarning, type ReceiptAnalysis } from '../types/receiptAnalysis.mts';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function amount(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
}

function item(value: unknown): value is AnalyzedReceiptItem {
  if (!record(value)) return false;
  const { name, quantity, unit, totalPriceMinor } = value;
  return Object.keys(value).length === 4 && (name === null || text(name))
    && (unit === null || units.some(u => u === unit))
    && (quantity === null || (typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0
      && (unit !== 'pcs' || Number.isSafeInteger(quantity))))
    && amount(totalPriceMinor);
}

function warning(value: unknown, count: number): value is AnalysisWarning {
  if (!record(value) || !text(value.code) || !text(value.message)) return false;
  const { itemIndex, field } = value;
  const fields = ['name', 'quantity', 'unit', 'totalPriceMinor', 'merchantName', 'currencyCode', 'totalMinor'];
  return Object.keys(value).every(key => ['code', 'message', 'itemIndex', 'field'].includes(key))
    && (field === undefined || (text(field) && fields.includes(field)))
    && (itemIndex === undefined || (typeof itemIndex === 'number' && Number.isInteger(itemIndex)
      && itemIndex >= 0 && itemIndex < count));
}

export function validateReceiptAnalysis(value: unknown): ReceiptAnalysis {
  if (!record(value)) throw new Error('Invalid analysis');
  const { totalMinor, warnings } = value;
  const merchantName = normalizeName(value.merchantName);
  const currencyCode = normalizeCurrency(value.currencyCode);
  if (!Array.isArray(value.items)) throw new Error('Invalid items');
  const items = value.items.map(row => {
    if (!record(row) || !Object.keys(row).length) throw new Error('Invalid item');
    return {
      ...row,
      name: normalizeName(row.name ?? null),
      quantity: row.quantity ?? null,
      unit: normalizeUnit(row.unit ?? null),
      totalPriceMinor: row.totalPriceMinor ?? null,
    };
  });
  if (!(merchantName === null || text(merchantName))
    || !(currencyCode === null || text(currencyCode))
    || !amount(totalMinor) || !items.every(item)
    || !Array.isArray(warnings) || !warnings.every(entry => warning(entry, items.length))) {
    throw new Error('Invalid analysis');
  }

  let sum = 0;
  let complete = items.length > 0;
  for (const row of items) {
    if (row.totalPriceMinor === null) complete = false;
    else sum += row.totalPriceMinor;
    if (!Number.isSafeInteger(sum)) throw new Error('Invalid total');
  }
  const checked: AnalysisWarning[] = [...warnings];
  if (complete && totalMinor !== null && sum !== totalMinor && !checked.some(w => w.code === 'TOTAL_MISMATCH')) {
    checked.push({ code: 'TOTAL_MISMATCH', field: 'totalMinor', message: 'Item prices differ from the printed total.' });
  }
  return addReviewWarnings({ merchantName, currencyCode, totalMinor, items, warnings: checked });
}
