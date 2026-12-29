import { parseReceiptAnalysis } from '../../../../shared/receiptAnalysis';
import { validCurrency } from '../utils/receiptReview';

const errors: Record<number, string> = {
  400: 'Choose a different receipt photo.',
  411: 'Could not upload this photo.',
  413: 'Photo too large. Choose a smaller image.',
  415: 'Unsupported photo format.',
  422: 'Invalid photo. Try taking another one.',
  429: 'Analysis limit reached. Try again later.',
  501: 'Analysis is unavailable.',
  502: 'Could not read the receipt. Try a clearer photo.',
  503: 'Analysis is unavailable. Try again later.',
  504: 'Analysis timed out. Try again later.',
};

// A fixed-length body avoids chunked file streams, which the API rejects.
function multipart(jpeg: Uint8Array) {
  const boundary = 'splitIt-' + Math.random().toString(36).slice(2);
  const encoder = new TextEncoder();
  const header = encoder.encode('--' + boundary + '\r\nContent-Disposition: form-data; name="image"; filename="receipt.jpg"\r\nContent-Type: image/jpeg\r\n\r\n');
  const end = encoder.encode('\r\n--' + boundary + '--\r\n');
  const body = new Uint8Array(header.length + jpeg.length + end.length);
  body.set(header);
  body.set(jpeg, header.length);
  body.set(end, header.length + jpeg.length);
  return { body: body.buffer, headers: { 'Content-Type': 'multipart/form-data; boundary=' + boundary } };
}

export async function analyzeReceipt(jpeg: Uint8Array, signal: AbortSignal,
  url = process.env.EXPO_PUBLIC_API_URL, request = fetch, timeoutMs = 60000) {
  if (!url?.trim()) throw new Error('Set EXPO_PUBLIC_API_URL to the receipt server address.');
  if (signal.aborted) throw new Error('Canceled');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, timeoutMs);
  const aborted = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => {
      reject(new Error(signal.aborted ? 'Canceled' : errors[504]));
    }, { once: true });
  });
  async function send(endpoint: string) {
    const response = await request(endpoint, {
      method: 'POST', ...multipart(jpeg), signal: controller.signal,
    }).catch(() => { throw new Error('Cannot reach the receipt server. Check your connection.'); });
    if (!response.ok) throw new Error(errors[response.status] ?? 'Receipt server unavailable.');
    try {
      const result = parseReceiptAnalysis(await response.json());
      if (result.currencyCode !== null && !validCurrency(result.currencyCode)) throw new Error();
      return result;
    } catch {
      throw new Error('Invalid receipt data returned by the server.');
    }
  }

  try {
    const endpoint = url.trim().replace(/\/+$/, '') + '/api/receipts/analyze';
    return await Promise.race([send(endpoint), aborted]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
