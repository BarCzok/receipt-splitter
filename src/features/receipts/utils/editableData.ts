import type { ReceiptDraft } from '@/types/receipt';

// Item and participant order affect the display and split. Assignment order does not.
export function editableData(receipt: ReceiptDraft) {
  const assigned = new Map(receipt.assignments.map(a => [a.itemId, a.participantIds]));
  return JSON.stringify({
    name: receipt.name,
    currencyCode: receipt.currencyCode,
    items: receipt.items.map(({ id, name, quantity, unit, totalPriceMinor }) => ({
      id, name, quantity, unit, totalPriceMinor,
      participantIds: assigned.get(id)?.slice().sort(),
    })),
    participants: receipt.participants.map(({ id, name }) => ({ id, name })),
  });
}
