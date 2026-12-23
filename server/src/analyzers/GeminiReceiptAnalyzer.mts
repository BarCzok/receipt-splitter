import { ApiError, FinishReason, GoogleGenAI, type Fetch } from '@google/genai';
import type { Config } from '../config.mts';
import type { ReceiptAnalysis } from '../types/receiptAnalysis.mts';
import { validateReceiptAnalysis } from '../validation/validateReceiptAnalysis.mts';
import {
  AnalyzerConfigurationError, AnalyzerRateLimited, AnalyzerTimeout, AnalyzerUnavailable,
  InvalidAnalyzerResponse, type ReceiptAnalyzer, type ReceiptImage,
} from './ReceiptAnalyzer.mts';
import { receiptPrompt } from './receiptPrompt.mts';
import { receiptSchema } from './receiptSchema.mts';

export class GeminiReceiptAnalyzer implements ReceiptAnalyzer {
  readonly model: string;
  readonly #instruction: string;
  readonly #client: GoogleGenAI | undefined;

  constructor(config: Config, transport?: Fetch) {
    this.model = config.model;
    this.#instruction = receiptPrompt(config.receiptLanguage);
    if (config.geminiApiKey) {
      this.#client = new GoogleGenAI({
        apiKey: config.geminiApiKey,
        vertexai: false,
        httpOptions: {
          timeout: config.timeoutMs,
          retryOptions: { attempts: 1 },
          fetch: transport,
        },
      });
    }
  }

  async analyze(image: ReceiptImage, signal: AbortSignal): Promise<ReceiptAnalysis> {
    if (!this.#client) throw new AnalyzerConfigurationError();
    if (signal.aborted) throw new AnalyzerTimeout();

    let response;
    try {
      response = await this.#client.models.generateContent({
        model: this.model,
        contents: [
          { inlineData: { mimeType: image.mimeType, data: image.bytes.toString('base64') } },
          { text: 'Extract this receipt according to the system instructions.' },
        ],
        config: {
          abortSignal: signal,
          systemInstruction: this.#instruction,
          responseMimeType: 'application/json',
          responseJsonSchema: receiptSchema,
          candidateCount: 1,
          maxOutputTokens: 8192,
        },
      });
    } catch (error) {
      // Never forward SDK errors: they can include request or response data.
      const status = error instanceof ApiError ? error.status : undefined;
      if (signal.aborted || status === 408 || status === 504
        || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) {
        throw new AnalyzerTimeout();
      }
      if (status === 429) throw new AnalyzerRateLimited();
      if (status === 401 || status === 403 || status === 404) throw new AnalyzerConfigurationError();
      throw new AnalyzerUnavailable();
    }

    const candidate = response.candidates?.[0];
    if (candidate?.finishReason !== FinishReason.STOP) throw new InvalidAnalyzerResponse();
    const text = candidate.content?.parts?.filter(part => !part.thought).map(part => part.text).join('');
    if (!text) throw new InvalidAnalyzerResponse();
    try {
      return validateReceiptAnalysis(JSON.parse(text));
    } catch {
      throw new InvalidAnalyzerResponse();
    }
  }
}
