import sharp from 'sharp';
import type { ReceiptImage } from '../analyzers/ReceiptAnalyzer.mts';
import type { Config } from '../config.mts';

export class UnsupportedImage extends Error {}
export class ImageTooLarge extends Error {}

function detectMime(bytes: Buffer): ReceiptImage['mimeType'] {
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  throw new UnsupportedImage();
}

export async function validateImage(bytes: Buffer, declaredMime: string, config: Config): Promise<ReceiptImage> {
  if (bytes.length > config.maxBytes) throw new ImageTooLarge();
  if (!bytes.length) throw new Error('Empty image');
  const mimeType = detectMime(bytes);
  if (mimeType !== declaredMime) throw new UnsupportedImage();

  const image = sharp(bytes, { failOn: 'warning', limitInputPixels: config.maxPixels });
  const metadata = await image.metadata();
  if (mimeType !== 'image/' + metadata.format || (metadata.pages ?? 1) !== 1) throw new UnsupportedImage();

  // Decode the pixels too. A valid header alone does not establish that the image is readable.
  await image.timeout({ seconds: Math.ceil(config.timeoutMs / 1000) }).raw().toBuffer();
  return { bytes, mimeType };
}
