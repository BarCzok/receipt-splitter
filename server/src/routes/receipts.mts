import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  AnalysisNotImplemented, AnalyzerConfigurationError, AnalyzerRateLimited, AnalyzerTimeout,
  AnalyzerUnavailable, InvalidAnalyzerResponse, type ReceiptAnalyzer,
} from '../analyzers/ReceiptAnalyzer.mts';
import type { Config } from '../config.mts';
import { ImageTooLarge, UnsupportedImage, validateImage } from '../validation/validateImage.mts';
import { validateReceiptAnalysis } from '../validation/validateReceiptAnalysis.mts';

async function readUpload(request: FastifyRequest, config: Config) {
  let upload;
  for await (const part of request.parts()) {
    if (part.type !== 'file' || part.fieldname !== 'image' || upload) {
      throw new Error('Expected exactly one image');
    }
    const bytes = await part.toBuffer();
    if (part.file.truncated || bytes.length > config.maxBytes) throw new ImageTooLarge();
    upload = { bytes, mimeType: part.mimetype };
  }
  if (!upload) throw new Error('Missing image');
  return upload;
}

export function registerReceipts(app: FastifyInstance, config: Config, analyzer: ReceiptAnalyzer) {
  app.post('/api/receipts/analyze', async (request, reply) => {
    if (!request.isMultipart()) return reply.code(415).send({ error: 'MULTIPART_REQUIRED' });

    let upload;
    try {
      upload = await readUpload(request, config);
    } catch (error) {
      if (error instanceof ImageTooLarge || error instanceof app.multipartErrors.RequestFileTooLargeError) {
        return reply.code(413).send({ error: 'IMAGE_TOO_LARGE' });
      }
      return reply.code(400).send({ error: 'EXPECTED_ONE_IMAGE' });
    }

    let image;
    try {
      image = await validateImage(upload.bytes, upload.mimeType, config);
    } catch (error) {
      if (error instanceof UnsupportedImage) return reply.code(415).send({ error: 'UNSUPPORTED_IMAGE' });
      if (error instanceof ImageTooLarge) return reply.code(413).send({ error: 'IMAGE_TOO_LARGE' });
      return reply.code(422).send({ error: 'INVALID_IMAGE' });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const deadline = new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
      });
      const result = await Promise.race([analyzer.analyze(image, controller.signal), deadline]);
      return validateReceiptAnalysis(result);
    } catch (error) {
      if (controller.signal.aborted || error instanceof AnalyzerTimeout) return reply.code(504).send({ error: 'ANALYSIS_TIMEOUT' });
      if (error instanceof AnalyzerRateLimited) return reply.code(429).send({ error: 'ANALYSIS_RATE_LIMITED' });
      if (error instanceof AnalyzerConfigurationError) return reply.code(503).send({ error: 'ANALYZER_NOT_CONFIGURED' });
      if (error instanceof AnalyzerUnavailable) return reply.code(503).send({ error: 'ANALYZER_UNAVAILABLE' });
      if (error instanceof InvalidAnalyzerResponse) return reply.code(502).send({ error: 'INVALID_ANALYSIS' });
      if (error instanceof AnalysisNotImplemented) return reply.code(501).send({ error: 'ANALYSIS_NOT_IMPLEMENTED' });
      return reply.code(502).send({ error: 'ANALYSIS_FAILED' });
    } finally {
      clearTimeout(timeout);
    }
  });
}
