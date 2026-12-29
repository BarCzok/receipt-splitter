import { create } from 'zustand';

import type { ItemAssignment, ItemUnit, Participant, Receipt, ReceiptDraft, ReceiptItem } from '@/types/receipt';
import { editableData } from '@/features/receipts/utils/editableData';
import { isValidPriceMinor, isValidQuantity } from '../utils/receiptInput';

import { completeItem, needsConfirmation, validCurrency, type Review } from '@/features/receipts/utils/receiptReview';

type ItemInput = Omit<ReceiptItem, 'id'>;
type DraftActionResult = string | null;

type ReceiptDraftStore = {
  draft: ReceiptDraft | null;
  editingReceipt: Receipt | null;
  confirmScanCurrency: (code: string, reviewedItems?: ReceiptItem[]) => DraftActionResult;
  startFromReview: (review: Review, code: string, confirmed: boolean) => DraftActionResult;
  startEditing: (receipt: Receipt) => DraftActionResult;
  hasEditChanges: () => boolean;
  setEditName: (name: string) => void;
  startDraft: () => DraftActionResult;
  resetDraft: () => void;
  addItem: (input: ItemInput) => DraftActionResult;
  updateItem: (itemId: ReceiptItem['id'], input: ItemInput) => DraftActionResult;
  removeItem: (itemId: ReceiptItem['id']) => DraftActionResult;
  addParticipant: (name: string) => DraftActionResult;
  updateParticipant: (participantId: Participant['id'], name: string) => DraftActionResult;
  removeParticipant: (participantId: Participant['id']) => DraftActionResult;
  toggleItemParticipant: (itemId: ReceiptItem['id'], participantId: Participant['id']) => DraftActionResult;
  assignItemToAll: (itemId: ReceiptItem['id']) => DraftActionResult;
  clearItemAssignment: (itemId: ReceiptItem['id']) => DraftActionResult;
};

const itemUnits: readonly ItemUnit[] = ['pcs', 'kg', 'g', 'l', 'ml'];

function getParticipantNameError(
  name: string,
  participants: Participant[],
  editingId?: Participant['id'],
): DraftActionResult {
  if (!name) return 'Enter a participant name.';

  const comparableName = name.toLowerCase();
  const duplicate = participants.some(
    (participant) => participant.id !== editingId && participant.name.toLowerCase() === comparableName,
  );
  return duplicate ? 'A participant with this name already exists.' : null;
}

function getItemError(input: ItemInput, items: ReceiptItem[], replacedId?: string): DraftActionResult {
  if (!input.name.trim()) return 'Enter an item name.';
  if (!itemUnits.includes(input.unit)) return 'Select a valid unit.';
  if (!isValidQuantity(input.quantity, input.unit)) {
    return input.unit === 'pcs'
      ? 'Enter a positive whole number for pieces.'
      : 'Enter a quantity greater than zero.';
  }
  if (!isValidPriceMinor(input.totalPriceMinor)) return 'Enter a valid non-negative price.';

  const total = items.reduce(
    (sum, item) => item.id === replacedId ? sum : sum + item.totalPriceMinor,
    input.totalPriceMinor,
  );
  return Number.isSafeInteger(total) ? null : 'The receipt total is too large.';
}

export const useReceiptDraftStore = create<ReceiptDraftStore>()((set, get) => {
  let nextItemNumber = 1;
  let nextParticipantNumber = 1;

  function setItemAssignment(
    draft: ReceiptDraft,
    itemId: ReceiptItem['id'],
    participantIds: Participant['id'][],
  ) {
    const assignments = draft.assignments.filter((assignment) => assignment.itemId !== itemId);
    const [first, ...rest] = participantIds;

    if (first === undefined && assignments.length === draft.assignments.length) return;
    if (first !== undefined) assignments.push({ itemId, participantIds: [first, ...rest] });

    set({ draft: { ...draft, assignments } });
  }

  return {
    draft: null,
    editingReceipt: null,
    confirmScanCurrency(code, reviewedItems) {
      const { draft, editingReceipt } = get();
      if (!draft || editingReceipt || draft.items !== reviewedItems) return 'Receipt changed. Review it again.';
      if (!validCurrency(code)) return 'Check the currency.';
      if (draft.currencyCode !== code) set({ draft: { ...draft, currencyCode: code } });
      return null;
    },
    startFromReview(review, code, confirmed) {
      if (get().draft) return 'Finish the active receipt first.';
      if (!validCurrency(code)) return 'Check the currency.';
      if (!review.items.length) return 'Add at least one item.';
      const items: ReceiptItem[] = [];
      for (const row of review.items) {
        if (!completeItem(row)) return 'Complete or remove unfinished items.';
        const { name, quantity, unit, totalPriceMinor } = row;
        const input = { name: name.trim(), quantity, unit, totalPriceMinor };
        const error = getItemError(input, items);
        if (error) return error;
        items.push({ ...input, id: 'item-' + (nextItemNumber + items.length) });
      }
      if (!confirmed && needsConfirmation(review, code)) return 'Verify the totals first.';
      nextItemNumber += items.length;
      set({ draft: {
        name: review.merchantName ?? '', currencyCode: code, items, participants: [], assignments: [],
      } });
      return null;
    },
    startEditing(receipt) {
      if (get().draft) return 'Finish the active receipt before editing another one.';

      const draft: ReceiptDraft = {
        name: receipt.name,
        currencyCode: receipt.currencyCode,
        items: receipt.items.map(item => ({ ...item })),
        participants: receipt.participants.map(person => ({ ...person })),
        assignments: receipt.assignments.map(({ itemId, participantIds }) => ({
          itemId, participantIds: [...participantIds],
        })),
      };
      set({ draft, editingReceipt: receipt });
      return null;
    },
    setEditName(name) {
      const { draft, editingReceipt } = get();
      if (draft && editingReceipt && draft.name !== name) set({ draft: { ...draft, name } });
    },
    hasEditChanges() {
      const { draft, editingReceipt } = get();
      return !!draft && !!editingReceipt && editableData(draft) !== editableData(editingReceipt);
    },
    startDraft() {
      if (get().draft) return 'A receipt draft is already active.';

      set({ draft: { name: '', currencyCode: 'PLN', items: [], participants: [], assignments: [] } });
      return null;
    },
    resetDraft() {
      set({ draft: null, editingReceipt: null });
    },
    addItem(input) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';

      const error = getItemError(input, draft.items);
      if (error !== null) return error;

      while (draft.items.some(item => item.id === `item-${nextItemNumber}`)) nextItemNumber++;
      const item = { ...input, name: input.name.trim(), id: `item-${nextItemNumber++}` };
      set({ draft: { ...draft, items: [...draft.items, item] } });
      return null;
    },
    updateItem(itemId, input) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.items.some((item) => item.id === itemId)) return 'Item not found.';

      const error = getItemError(input, draft.items, itemId);
      if (error !== null) return error;

      const updatedItem = { ...input, name: input.name.trim(), id: itemId };
      const items = draft.items.map((item) => item.id === itemId ? updatedItem : item);
      set({ draft: { ...draft, items } });
      return null;
    },
    removeItem(itemId) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.items.some((item) => item.id === itemId)) return 'Item not found.';

      set({
        draft: {
          ...draft,
          items: draft.items.filter((item) => item.id !== itemId),
          assignments: draft.assignments.filter((assignment) => assignment.itemId !== itemId),
        },
      });
      return null;
    },
    addParticipant(name) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';

      const normalizedName = name.trim().replace(/\s+/g, ' ');
      const error = getParticipantNameError(normalizedName, draft.participants);
      if (error !== null) return error;

      while (draft.participants.some(person => person.id === `participant-${nextParticipantNumber}`)) {
        nextParticipantNumber++;
      }
      const participant = { id: `participant-${nextParticipantNumber++}`, name: normalizedName };
      set({ draft: { ...draft, participants: [...draft.participants, participant] } });
      return null;
    },
    updateParticipant(participantId, name) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.participants.some((participant) => participant.id === participantId)) {
        return 'Participant not found.';
      }

      const normalizedName = name.trim().replace(/\s+/g, ' ');
      const error = getParticipantNameError(normalizedName, draft.participants, participantId);
      if (error !== null) return error;

      const participants = draft.participants.map((participant) =>
        participant.id === participantId ? { ...participant, name: normalizedName } : participant,
      );
      set({ draft: { ...draft, participants } });
      return null;
    },
    removeParticipant(participantId) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.participants.some((participant) => participant.id === participantId)) {
        return 'Participant not found.';
      }

      const participants = draft.participants.filter((participant) => participant.id !== participantId);
      const assignments = draft.assignments.flatMap<ItemAssignment>((assignment) => {
        if (!assignment.participantIds.includes(participantId)) return [assignment];

        const [first, ...rest] = assignment.participantIds.filter((id) => id !== participantId);
        return first === undefined ? [] : [{ ...assignment, participantIds: [first, ...rest] }];
      });
      set({ draft: { ...draft, participants, assignments } });
      return null;
    },
    toggleItemParticipant(itemId, participantId) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.items.some((item) => item.id === itemId)) return 'Item not found.';
      if (!draft.participants.some((participant) => participant.id === participantId)) {
        return 'Participant not found.';
      }

      const currentIds: readonly Participant['id'][] = draft.assignments.find(
        (assignment) => assignment.itemId === itemId,
      )?.participantIds ?? [];
      const participantIds = currentIds.includes(participantId)
        ? currentIds.filter((id) => id !== participantId)
        : [...currentIds, participantId];

      setItemAssignment(draft, itemId, participantIds);
      return null;
    },
    assignItemToAll(itemId) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.items.some((item) => item.id === itemId)) return 'Item not found.';
      if (draft.participants.length === 0) return 'No participants to assign.';

      setItemAssignment(draft, itemId, draft.participants.map((participant) => participant.id));
      return null;
    },
    clearItemAssignment(itemId) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';
      if (!draft.items.some((item) => item.id === itemId)) return 'Item not found.';

      setItemAssignment(draft, itemId, []);
      return null;
    },
  };
});
