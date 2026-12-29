import { isIPv4 } from 'node:net';

export function listenHost(args: string[], environment?: string) {
  if (!args.length) return '127.0.0.1';
  const [flag, host] = args;
  if (environment !== 'development' || args.length !== 2 || flag !== '--lan'
    || !isIPv4(host) || !/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) {
    throw new Error('LAN requires development mode and a private IPv4 address.');
  }
  return host;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  function positiveInt(key: string, fallback: number, maximum: number) {
    const value = Number(env[key] ?? fallback);
    if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
      throw new Error(`Invalid ${key}: expected an integer from 1 to ${maximum}`);
    }
    return value;
  }

  const provider = env.AI_PROVIDER?.trim() || 'disabled';
  if (provider !== 'disabled' && provider !== 'openai' && provider !== 'gemini') {
    throw new Error('Unsupported AI_PROVIDER');
  }
  const model = env.AI_MODEL?.trim() || '';
  if (provider !== 'disabled' && !model) throw new Error('AI_MODEL is required for this provider');

  const receiptLanguage = env.RECEIPT_LANGUAGE?.trim().toLowerCase() || 'pl';
  const languages = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
  if (!/^[a-z]{2}$/.test(receiptLanguage) || !languages.of(receiptLanguage)) {
    throw new Error('RECEIPT_LANGUAGE must be a recognized two-letter language code');
  }

  return {
    provider, model, receiptLanguage,
    geminiApiKey: provider === 'gemini' ? env.GEMINI_API_KEY?.trim() : undefined,
    port: positiveInt('PORT', 3000, 65535),
    maxBytes: positiveInt('MAX_IMAGE_SIZE_MB', 10, 10) * 1024 * 1024,
    maxPixels: positiveInt('MAX_IMAGE_PIXELS', 25_000_000, 25_000_000),
    timeoutMs: positiveInt('ANALYSIS_TIMEOUT_MS', 30_000, 120_000),
  };
}

export type Config = ReturnType<typeof readConfig>;
