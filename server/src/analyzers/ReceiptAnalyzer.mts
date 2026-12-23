import type { ReceiptAnalysis } from '../types/receiptAnalysis.mts';

export type ReceiptImage = { bytes: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };

export interface ReceiptAnalyzer {
  analyze(image: ReceiptImage, signal: AbortSignal): Promise<ReceiptAnalysis>;
}

export class AnalysisNotImplemented extends Error {}

export class AnalyzerConfigurationError extends Error {}
export class AnalyzerRateLimited extends Error {}
export class AnalyzerUnavailable extends Error {}
export class AnalyzerTimeout extends Error {}
export class InvalidAnalyzerResponse extends Error {}
