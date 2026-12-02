import type { Participant, ReceiptDraft, ReceiptItem } from '@/types/receipt';
import { isValidPriceMinor } from '../../../utils/receiptInput';

export type ReceiptSplitItemShare = {
  itemId: ReceiptItem['id'];
  itemName: string;
  shareMinor: number;
};

export type ReceiptSplitParticipant = {
  participantId: Participant['id'];
  participantName: string;
  totalMinor: number;
  items: ReceiptSplitItemShare[];
};

export type ReceiptSplit = {
  currencyCode: ReceiptDraft['currencyCode'];
  totalMinor: number;
  participants: ReceiptSplitParticipant[];
};

export type ReceiptSplitError =
  | { code: 'NO_ITEMS' | 'NOT_ENOUGH_PARTICIPANTS' | 'TOTAL_OVERFLOW' }
  | { code: 'DUPLICATE_PARTICIPANT_ID'; participantId: Participant['id'] }
  | {
      code: 'DUPLICATE_ITEM_ID' | 'UNKNOWN_ITEM' | 'DUPLICATE_ASSIGNMENT'
        | 'EMPTY_ASSIGNMENT' | 'UNASSIGNED_ITEM' | 'INVALID_ITEM_PRICE';
      itemId: ReceiptItem['id'];
    }
  | {
      code: 'UNKNOWN_ASSIGNED_PARTICIPANT' | 'DUPLICATE_ASSIGNED_PARTICIPANT';
      itemId: ReceiptItem['id'];
      participantId: Participant['id'];
    };

export type ReceiptSplitResult =
  | { ok: true; split: ReceiptSplit }
  | { ok: false; error: ReceiptSplitError };

export function calculateReceiptSplit(
  draft: Pick<ReceiptDraft, 'items' | 'participants' | 'assignments' | 'currencyCode'>,
): ReceiptSplitResult {
  if (draft.items.length === 0) return { ok: false, error: { code: 'NO_ITEMS' } };
  if (draft.participants.length < 2) return { ok: false, error: { code: 'NOT_ENOUGH_PARTICIPANTS' } };

  const participants: ReceiptSplitParticipant[] = [];
  const participantIds = new Set<Participant['id']>();
  for (const { id, name } of draft.participants) {
    if (participantIds.has(id)) {
      return { ok: false, error: { code: 'DUPLICATE_PARTICIPANT_ID', participantId: id } };
    }
    participantIds.add(id);
    participants.push({ participantId: id, participantName: name, totalMinor: 0, items: [] });
  }

  const itemIds = new Set<ReceiptItem['id']>();
  let totalMinor = 0;
  for (const { id, totalPriceMinor } of draft.items) {
    if (itemIds.has(id)) return { ok: false, error: { code: 'DUPLICATE_ITEM_ID', itemId: id } };
    if (!isValidPriceMinor(totalPriceMinor)) {
      return { ok: false, error: { code: 'INVALID_ITEM_PRICE', itemId: id } };
    }
    if (totalPriceMinor > Number.MAX_SAFE_INTEGER - totalMinor) {
      return { ok: false, error: { code: 'TOTAL_OVERFLOW' } };
    }
    itemIds.add(id);
    totalMinor += totalPriceMinor;
  }

  const assignments = new Map<ReceiptItem['id'], Set<Participant['id']>>();
  for (const { itemId, participantIds: assignedIds } of draft.assignments) {
    if (!itemIds.has(itemId)) return { ok: false, error: { code: 'UNKNOWN_ITEM', itemId } };
    if (assignments.has(itemId)) return { ok: false, error: { code: 'DUPLICATE_ASSIGNMENT', itemId } };
    if (assignedIds.length === 0) return { ok: false, error: { code: 'EMPTY_ASSIGNMENT', itemId } };

    const assigned = new Set<Participant['id']>();
    for (const participantId of assignedIds) {
      if (!participantIds.has(participantId)) {
        return { ok: false, error: { code: 'UNKNOWN_ASSIGNED_PARTICIPANT', itemId, participantId } };
      }
      if (assigned.has(participantId)) {
        return { ok: false, error: { code: 'DUPLICATE_ASSIGNED_PARTICIPANT', itemId, participantId } };
      }
      assigned.add(participantId);
    }
    assignments.set(itemId, assigned);
  }

  for (const { id, name, totalPriceMinor } of draft.items) {
    const assigned = assignments.get(id);
    if (!assigned) return { ok: false, error: { code: 'UNASSIGNED_ITEM', itemId: id } };

    const baseShare = Math.floor(totalPriceMinor / assigned.size);
    const remainder = totalPriceMinor % assigned.size;
    let assignedIndex = 0;
    for (const participant of participants) {
      if (!assigned.has(participant.participantId)) continue;

      const shareMinor = baseShare + (assignedIndex < remainder ? 1 : 0);
      participant.items.push({ itemId: id, itemName: name, shareMinor });
      participant.totalMinor += shareMinor;
      assignedIndex += 1;
    }
  }

  return { ok: true, split: { currencyCode: draft.currencyCode, totalMinor, participants } };
}
