import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { createReceiptAnalyzer } from './analyzers/createReceiptAnalyzer.mts';
import { readConfig } from './config.mts';
import { registerHealth } from './routes/health.mts';
import { registerReceipts } from './routes/receipts.mts';

export function buildApp(config = readConfig(), analyzer = createReceiptAnalyzer(config)) {
  const maxRequestBytes = config.maxBytes + 16 * 1024;
  const app = Fastify({
    logger: false,
    bodyLimit: maxRequestBytes,
    requestTimeout: 15_000,
    connectionTimeout: 150_000,
  });
  app.server.headersTimeout = 10_000;
  app.server.maxConnections = 4;

  // Multipart streams bypass Fastify's normal body parser. Bound the entire envelope too.
  app.addHook('onRequest', async (request, reply) => {
    if (request.method !== 'POST') return;
    const length = request.headers['content-length'];
    if (!length || request.headers['transfer-encoding']) {
      return reply.code(411).send({ error: 'CONTENT_LENGTH_REQUIRED' });
    }
    if (Number(length) > maxRequestBytes) return reply.code(413).send({ error: 'REQUEST_TOO_LARGE' });
  });

  app.register(multipart, {
    limits: { files: 1, fields: 0, parts: 2, fileSize: config.maxBytes + 1 },
  });
  app.setErrorHandler((error, _request, reply) => {
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined;
    if (status === 415) return reply.code(415).send({ error: 'UNSUPPORTED_MEDIA_TYPE' });
    if (status === 413) return reply.code(413).send({ error: 'REQUEST_TOO_LARGE' });
    if (status === 400) return reply.code(400).send({ error: 'INVALID_REQUEST' });
    return reply.code(500).send({ error: 'INTERNAL_ERROR' });
  });
  registerHealth(app);
  registerReceipts(app, config, analyzer);
  return app;
}
