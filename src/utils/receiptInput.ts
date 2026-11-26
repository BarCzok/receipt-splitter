import type { ItemUnit } from '@/types/receipt';

export function parseQuantity(input: string, unit: ItemUnit): number | null {
  const normalized = input.trim().replace(',', '.');
  if (unit === 'pcs') {
    const quantity = Number(normalized);
    return /^\d+(?:\.0+)?$/.test(normalized) && Number.isSafeInteger(quantity) && quantity > 0
      ? quantity
      : null;
  }

  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) {
    return null;
  }

  const quantity = Number(normalized);
  return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
}

export function parsePriceMinor(input: string): number | null {
  const normalized = input.trim().replace(',', '.');
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(normalized)) {
    return null;
  }

  const [whole, fraction = ''] = normalized.split('.');
  const minor = Number(`${whole}${fraction.padEnd(2, '0')}`);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatPriceMinor(minor: number): string {
  const digits = String(minor).padStart(3, '0');
  return `${digits.slice(0, -2)},${digits.slice(-2)} PLN`;
}
