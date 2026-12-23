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
