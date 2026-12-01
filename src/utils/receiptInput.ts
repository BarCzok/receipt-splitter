import type { ItemUnit } from '@/types/receipt';

export function isValidQuantity(quantity: number, unit: ItemUnit): boolean {
  return Number.isFinite(quantity) && quantity > 0
    && (unit !== 'pcs' || Number.isSafeInteger(quantity));
}

export function isValidPriceMinor(price: number): boolean {
  return Number.isSafeInteger(price) && price >= 0;
}

export function parseQuantity(input: string, unit: ItemUnit): number | null {
  const normalized = input.trim().replace(',', '.');
  const pattern = unit === 'pcs' ? /^\d+(?:\.0+)?$/ : /^(?:\d+(?:\.\d+)?|\.\d+)$/;
  if (!pattern.test(normalized)) return null;

  const quantity = Number(normalized);
  return isValidQuantity(quantity, unit) ? quantity : null;
}

export function parsePriceMinor(input: string): number | null {
  const normalized = input.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(normalized)) {
    return null;
  }

  const [whole, fraction = ''] = normalized.split('.');
  const minor = Number(`${whole}${fraction.padEnd(2, '0')}`);
  return isValidPriceMinor(minor) ? minor : null;
}

export function formatPriceMinor(minor: number): string {
  const digits = String(minor).padStart(3, '0');
  return `${digits.slice(0, -2)},${digits.slice(-2)} PLN`;
}
