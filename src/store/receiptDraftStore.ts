import { create } from 'zustand';

import type { ItemUnit, ReceiptDraft, ReceiptItem } from '@/types/receipt';
import { isValidPriceMinor, isValidQuantity } from '../utils/receiptInput';

type ItemInput = Omit<ReceiptItem, 'id'>;
type DraftActionResult = string | null;

type ReceiptDraftStore = {
  draft: ReceiptDraft | null;
  startDraft: () => DraftActionResult;
  resetDraft: () => void;
  addItem: (input: ItemInput) => DraftActionResult;
  updateItem: (itemId: ReceiptItem['id'], input: ItemInput) => DraftActionResult;
  removeItem: (itemId: ReceiptItem['id']) => DraftActionResult;
};

const itemUnits: readonly ItemUnit[] = ['pcs', 'kg', 'g', 'l', 'ml'];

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

  return {
    draft: null,
    startDraft() {
      if (get().draft) return 'A receipt draft is already active.';

      set({ draft: { name: '', currencyCode: 'PLN', items: [], participants: [], assignments: [] } });
      return null;
    },
    resetDraft() {
      set({ draft: null });
    },
    addItem(input) {
      const { draft } = get();
      if (!draft) return 'No receipt draft is active.';

      const error = getItemError(input, draft.items);
      if (error !== null) return error;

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
  };
});
