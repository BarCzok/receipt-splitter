import type * as ReceiptRepository from '../repositories/receiptRepository';
import type { Receipt, ReceiptDraft } from '@/types/receipt';

type Repository = Pick<typeof ReceiptRepository, 'createReceiptFromDraft' | 'saveReceipt' | 'getReceiptById' | 'updateReceipt'>;

export function receiptNameForSave(input: string, originalName?: string) {
  // Preserve untouched legacy names, including empty ones.
  if (input === originalName) return input;
  return input.trim().replace(/\s+/g, ' ') || 'Untitled receipt';
}

// One session per Summary screen, including retries after closing the form.
export function createSaveReceiptSession(repository: Repository) {
  let prepared: Receipt | undefined;
  let source: ReceiptDraft | undefined;
  let saving = false;

  async function save(draft: ReceiptDraft, input: string, editingId?: string): Promise<boolean> {
    if (saving) return false;
    saving = true;
    try {
      const name = receiptNameForSave(input, editingId === undefined ? undefined : draft.name);
      if (editingId !== undefined) {
        await repository.updateReceipt(editingId, { ...draft, name });
        return true;
      }
      if (!prepared || source !== draft) {
        prepared = await repository.createReceiptFromDraft({ ...draft, name });
        source = draft;
      } else if (prepared.name !== name) {
        // Keep the ID even after an edit, since the previous insert may have succeeded.
        prepared = { ...prepared, name };
      }

      try {
        await repository.saveReceipt(prepared);
      } catch (writeError) {
        let stored;
        try {
          stored = await repository.getReceiptById(prepared.id);
        } catch (cause) {
          throw new Error('SAVE_UNCONFIRMED', { cause });
        }
        if (!stored) throw writeError;
        // The repository round-trips the exact JSON snapshot, including array order.
        if (JSON.stringify(stored) !== JSON.stringify(prepared)) {
          throw new Error('RECEIPT_CONFLICT', { cause: writeError });
        }
      }
      return true;
    } catch (error) {
      saving = false;
      throw error;
    }
  }

  return { save, isSaving: () => saving };
}
