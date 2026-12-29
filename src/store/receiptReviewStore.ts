import { create } from 'zustand';
import type { ReceiptAnalysis } from '../../shared/receiptAnalysis';
import type { Review } from '@/features/receipts/utils/receiptReview';
import type { ReceiptItem } from '@/types/receipt';

type ReviewStore = {
  review: Review | null;
  begin: (analysis: ReceiptAnalysis) => void;
  save: (input: Omit<ReceiptItem, 'id'>, id?: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

let nextId = 1;

export const useReceiptReviewStore = create<ReviewStore>()((set, get) => ({
  review: null,
  begin(analysis) {
    const items = analysis.items.map((row, index) => ({ ...row, id: 'scan-' + index }));
    set({ review: { ...analysis, items } });
  },
  save(input, id) {
    const { review } = get();
    if (!review) return;
    const items = id
      ? review.items.map(row => row.id === id ? { ...input, id } : row)
      : [...review.items, { ...input, id: 'added-' + nextId++ }];
    set({ review: { ...review, items } });
  },
  remove(id) {
    const { review } = get();
    if (review) set({ review: { ...review, items: review.items.filter(row => row.id !== id) } });
  },
  clear: () => set({ review: null }),
}));
