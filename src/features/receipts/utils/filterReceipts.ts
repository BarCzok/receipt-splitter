import type { ReceiptListItem } from '../repositories/receiptRepository';

function normalize(text: string) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function filterReceipts(receipts: ReceiptListItem[], query: string): ReceiptListItem[] {
  const search = normalize(query);
  if (!search) return receipts;
  return receipts.filter(receipt => normalize(receipt.name.trim() || 'Untitled receipt').includes(search));
}
