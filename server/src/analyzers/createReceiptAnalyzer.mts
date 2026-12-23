import type { Config } from '../config.mts';
import { GeminiReceiptAnalyzer } from './GeminiReceiptAnalyzer.mts';
import { OpenAIReceiptAnalyzer } from './OpenAIReceiptAnalyzer.mts';
import { AnalysisNotImplemented, type ReceiptAnalyzer } from './ReceiptAnalyzer.mts';

export function createReceiptAnalyzer(config: Config): ReceiptAnalyzer {
  switch (config.provider) {
    case 'openai': return new OpenAIReceiptAnalyzer(config.model);
    case 'gemini': return new GeminiReceiptAnalyzer(config.model);
    default: return { async analyze() { throw new AnalysisNotImplemented(); } };
  }
}
