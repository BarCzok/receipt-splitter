import { AnalysisNotImplemented, type ReceiptAnalyzer, type ReceiptImage } from './ReceiptAnalyzer.mts';
import type { ReceiptAnalysis } from '../types/receiptAnalysis.mts';

export class GeminiReceiptAnalyzer implements ReceiptAnalyzer {
  readonly model: string;

  constructor(model: string) {
    this.model = model;
  }

  async analyze(_image: ReceiptImage, _signal: AbortSignal): Promise<ReceiptAnalysis> {
    throw new AnalysisNotImplemented();
  }
}
