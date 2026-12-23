import type { AnalysisWarning, ReceiptAnalysis } from '../types/receiptAnalysis.mts';

const currencies = new Set(Intl.supportedValuesOf('currency'));
const aliases = new Map([
  ['szt', 'pcs'], ['szt.', 'pcs'], ['pc', 'pcs'], ['piece', 'pcs'], ['pieces', 'pcs'],
  ['kilogram', 'kg'], ['kilograms', 'kg'], ['gram', 'g'], ['grams', 'g'],
  ['liter', 'l'], ['litre', 'l'], ['milliliter', 'ml'], ['millilitre', 'ml'],
]);

export function normalizeName(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().replace(/\s+/gu, ' ') || null;
}

export function normalizeUnit(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const unit = value.trim().toLowerCase();
  return aliases.get(unit) ?? (unit || null);
}

export function normalizeCurrency(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const code = value.trim().toUpperCase();
  return currencies.has(code) ? code : null;
}

const missingFields = [
  ['name', 'MISSING_ITEM_NAME', 'Product name could not be read.'],
  ['quantity', 'MISSING_QUANTITY', 'Please verify the quantity.'],
  ['unit', 'MISSING_UNIT', 'Please verify the unit.'],
  ['totalPriceMinor', 'MISSING_PRICE', 'Product price could not be read.'],
] as const;

export function addReviewWarnings(receipt: ReceiptAnalysis): ReceiptAnalysis {
  const warnings = [...receipt.warnings];
  const key = (w: AnalysisWarning) => `${w.code}:${w.itemIndex ?? 'receipt'}`;
  const reported = new Set(warnings.map(key));
  function add(warning: AnalysisWarning) {
    if (reported.has(key(warning))) return;
    reported.add(key(warning));
    warnings.push(warning);
  }

  if (receipt.currencyCode === null) {
    add({ code: 'UNKNOWN_CURRENCY', field: 'currencyCode', message: 'Please verify the receipt currency.' });
  }
  if (receipt.totalMinor === null) {
    add({ code: 'MISSING_TOTAL', field: 'totalMinor', message: 'Please verify the receipt total.' });
  }
  if (!receipt.items.length && !warnings.some(w => w.code === 'NOT_READABLE')) {
    add({ code: 'NO_ITEMS', message: 'No products could be read. Please check the receipt.' });
  }
  receipt.items.forEach((item, itemIndex) => {
    for (const [field, code, message] of missingFields) {
      if (item[field] === null) add({ code, message, itemIndex, field });
    }
  });
  return { ...receipt, warnings };
}
