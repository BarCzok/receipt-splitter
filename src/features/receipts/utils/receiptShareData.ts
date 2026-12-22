import { formatPriceMinor } from '@/utils/receiptInput';

import type { ReceiptSplit } from './calculateReceiptSplit';

export function receiptShareData(name: string, split: ReceiptSplit) {
  const amount = (minor: number) => formatPriceMinor(minor, split.currencyCode);
  return {
    name: name.trim() || 'Untitled receipt',
    total: amount(split.totalMinor),
    participants: split.participants.map(person => ({
      id: person.participantId,
      name: person.participantName,
      total: amount(person.totalMinor),
      items: person.items.map(item => ({
        id: item.itemId,
        name: item.itemName,
        amount: amount(item.shareMinor),
      })),
    })),
  };
}

// Reject extreme layouts before mounting hundreds of native text nodes.
export function canRenderReceipt(name: string, split: ReceiptSplit) {
  let rows = 0;
  let characters = name.length;
  for (const person of split.participants) {
    rows += 1 + person.items.length;
    characters += person.participantName.length;
    if (rows > 300) return false;
    for (const item of person.items) characters += item.itemName.length;
  }
  return characters <= 16000;
}

export function fitsBitmap(width: number, height: number, scale: number) {
  const pixelsWide = Math.ceil(width * scale);
  const pixelsHigh = Math.ceil(height * scale);
  // Limit raw RGBA to about 23 MiB, leaving room for PNG encoding.
  return pixelsWide > 0 && pixelsHigh > 0 && pixelsWide <= 8192 && pixelsHigh <= 8192
    && pixelsWide * pixelsHigh <= 6_000_000;
}
