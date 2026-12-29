export const units = ['pcs', 'kg', 'g', 'l', 'ml'] as const;

export type AnalyzedReceiptItem = {
  name: string | null;
  quantity: number | null;
  unit: typeof units[number] | null;
  totalPriceMinor: number | null;
};

export type AnalysisWarning = {
  code: string;
  message: string;
  itemIndex?: number;
  field?: keyof AnalyzedReceiptItem | 'merchantName' | 'currencyCode' | 'totalMinor';
};

export type ReceiptAnalysis = {
  merchantName: string | null;
  currencyCode: string | null;
  totalMinor: number | null;
  items: AnalyzedReceiptItem[];
  warnings: AnalysisWarning[];
};

export function record(value: unknown): value is Record<string, unknown> {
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

export function parseReceiptAnalysis(value: unknown): ReceiptAnalysis {
  if (!record(value)) throw new Error('Invalid analysis');
  const { merchantName, currencyCode, items, warnings, totalMinor } = value;
  if (!Array.isArray(items)) throw new Error('Invalid items');
  if (!(merchantName === null || text(merchantName))
    || !(currencyCode === null || text(currencyCode) && /^[A-Z]{3}$/.test(currencyCode))
    || !amount(totalMinor) || !items.every(item)
    || !Array.isArray(warnings) || !warnings.every(entry => warning(entry, items.length))) {
    throw new Error('Invalid analysis');
  }

  let sum = 0;
  for (const row of items) {
    if (row.totalPriceMinor !== null) sum += row.totalPriceMinor;
    if (!Number.isSafeInteger(sum)) throw new Error('Invalid total');
  }
  return { merchantName, currencyCode, totalMinor, items, warnings };
}
