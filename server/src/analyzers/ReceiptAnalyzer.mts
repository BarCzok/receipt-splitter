import type { ReceiptAnalysis } from '../types/receiptAnalysis.mts';

export type ReceiptImage = { bytes: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };

export interface ReceiptAnalyzer {
  analyze(image: ReceiptImage, signal: AbortSignal): Promise<ReceiptAnalysis>;
}

export class AnalysisNotImplemented extends Error {}
