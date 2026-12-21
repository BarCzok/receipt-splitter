import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getReceipts, type ReceiptListItem } from '../repositories/receiptRepository';

export function useReceipts(limit?: number) {
  const [receipts, setReceipts] = useState<ReceiptListItem[] | 'loading' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setReceipts(previous => previous === 'error' ? 'loading' : previous);
    getReceipts().then(
      rows => {
        if (active) setReceipts(limit === undefined ? rows : rows.slice(0, limit));
      },
      () => {
        if (active) setReceipts('error');
      },
    );
    return () => { active = false; };
  }, [attempt, limit]));

  return { receipts, retry: () => setAttempt(value => value + 1) };
}
