import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';
import { useReceiptReviewStore } from '@/store/receiptReviewStore';
import { analyzeReceipt } from '../api/receiptAnalysisApi';
import { prepareReceiptPhoto } from '../utils/prepareReceiptPhoto';

export function useReceiptAnalysis() {
  const active = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => cancel, [cancel]));

  async function analyze(uri: string) {
    if (active.current) return;
    if (useReceiptDraftStore.getState().draft || useReceiptReviewStore.getState().review) {
      setError('Finish the active receipt first.');
      return;
    }
    const operation = new AbortController();
    active.current = operation;
    setLoading(true);
    setError('');
    try {
      const jpeg = await prepareReceiptPhoto(uri).catch(() => {
        throw new Error('Could not prepare this photo. Try a smaller JPEG.');
      });
      if (operation.signal.aborted) return;
      const result = await analyzeReceipt(jpeg, operation.signal);
      if (operation.signal.aborted) return;
      useReceiptReviewStore.getState().begin(result);
      router.push('/receipt/manual-entry');
    } catch (reason) {
      if (!operation.signal.aborted) setError(reason instanceof Error ? reason.message : 'Analysis failed.');
    } finally {
      if (active.current === operation) {
        active.current = null;
        setLoading(false);
      }
    }
  }

  return { analyze, loading, error, cancel, clearError: () => setError('') };
}
