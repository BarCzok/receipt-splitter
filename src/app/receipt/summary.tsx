import { Redirect, router, useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ParticipantSummaryCard } from '@/features/receipts/components/ParticipantSummaryCard';
import { SaveReceiptForm } from '@/features/receipts/components/SaveReceiptForm';
import * as receiptRepository from '@/features/receipts/repositories/receiptRepository';
import { createSaveReceiptSession, receiptNameForSave } from '@/features/receipts/utils/saveReceiptSession';
import {
  calculateReceiptSplit,
  type ReceiptSplitResult,
} from '@/features/receipts/utils/calculateReceiptSplit';
import { ShareReceiptForm } from '@/features/receipts/components/ShareReceiptForm';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';
import { formatPriceMinor } from '@/utils/receiptInput';

function returnToAssignments() {
  router.dismissTo('/receipt/assign-items');
}

export default function ReceiptSummaryScreen() {
  const activeDraft = useReceiptDraftStore((state) => state.draft);
  const resetDraft = useReceiptDraftStore((state) => state.resetDraft);
  const navigation = useNavigation();
  const [session] = useState(() => createSaveReceiptSession(receiptRepository));
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // Keep the destination available after resetDraft clears the edit session.
  const [editingId] = useState(() => useReceiptDraftStore.getState().editingReceipt?.id);
  const createdAt = useReceiptDraftStore(state => state.editingReceipt?.createdAt);
  const editing = editingId !== undefined;
  const [lastName, setLastName] = useState(activeDraft?.name ?? '');
  const [closingDraft, setClosingDraft] = useState<typeof activeDraft>(null);
  const draft = activeDraft ?? closingDraft;
  const result = useMemo<ReceiptSplitResult | null>(
    () => draft ? calculateReceiptSplit(draft) : null,
    [draft],
  );
  const errorCode = result?.ok === false ? result.error.code : null;
  const shouldRedirect = !result || errorCode === 'NO_ITEMS'
    || errorCode === 'NOT_ENOUGH_PARTICIPANTS' || errorCode === 'UNASSIGNED_ITEM';

  usePreventRemove(formOpen && !closingDraft, () => {});

  useEffect(() => {
    if (!closingDraft || activeDraft !== null) return;

    if (editingId !== undefined) {
      router.dismissTo({ pathname: '/receipt/details/[id]', params: { id: editingId } });
      return;
    }

    const stack = navigation.getState();
    if (!stack) {
      router.dismissTo('/');
      return;
    }

    const home = stack.routes.find((route) => route.name === 'index');
    navigation.dispatch({
      type: 'RESET',
      target: stack.key,
      payload: { ...stack, index: 0, routes: [home ?? { name: 'index' }] },
    });
  }, [activeDraft, closingDraft, editingId, navigation]);

  useFocusEffect(useCallback(() => {
    if (closingDraft || shouldRedirect) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (session.isSaving()) return true;
      returnToAssignments();
      return true;
    });
    return () => subscription.remove();
  }, [closingDraft, shouldRedirect, session]));

  function finishReceipt() {
    setFormOpen(false);
    setClosingDraft(draft);
    resetDraft();
  }

  async function handleSave(name: string) {
    if (!draft || session.isSaving()) return;
    setSaving(true);
    setLastName(name);
    setSaveError('');
    try {
      if (await session.save(draft, name, editingId)) finishReceipt();
    } catch (error) {
      setSaving(false);
      const code = error instanceof Error ? error.message : '';
      if (editing) {
        useReceiptDraftStore.getState().setEditName(receiptNameForSave(name, draft.name));
        setSaveError(code === 'RECEIPT_NOT_FOUND'
          ? 'This receipt no longer exists. Your changes have not been saved.'
          : "Couldn't save changes. Your edits are still here. Please try again.");
      } else if (code === 'RECEIPT_CONFLICT') {
        setSaveError('A different receipt already uses this ID. Nothing was overwritten.');
      } else if (code === 'SAVE_UNCONFIRMED') {
        setSaveError("Couldn't confirm the save. Try again with the same name.");
      } else {
        setSaveError("Couldn't save this receipt. Your draft is still here. Please try again.");
      }
    }
  }

  function confirmClose() {
    if (editing) {
      Alert.alert('Discard changes?', "Your changes won't be saved.", [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: finishReceipt },
      ]);
      return;
    }
    Alert.alert('Close without saving?', "This receipt and its split won't be saved to your history.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close',
        style: 'destructive',
        onPress: finishReceipt,
      },
    ]);
  }

  if (!draft || !result || errorCode === 'NO_ITEMS') return <Redirect href="/receipt/manual-entry" />;
  if (errorCode === 'NOT_ENOUGH_PARTICIPANTS') return <Redirect href="/receipt/participants" />;
  if (errorCode === 'UNASSIGNED_ITEM') return <Redirect href="/receipt/assign-items" />;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.backAction}>
          <Button title="Back" variant="secondary" onPress={returnToAssignments} disabled={saving} />
        </View>

        {result.ok ? (
          <>
            <View style={styles.textGroup}>
              <Text accessibilityRole="header" style={styles.title}>{editing ? 'Review changes' : 'All split!'}</Text>
              <Text style={styles.description}>{editing ? 'Review the updated receipt split.' : "Here's how much everyone owes."}</Text>
            </View>

            <View style={styles.totalCard}>
              <Text accessibilityRole="header" style={styles.heading}>Receipt total</Text>
              <Text style={[styles.title, styles.accent]}>
                {formatPriceMinor(result.split.totalMinor, result.split.currencyCode)}
              </Text>
              <Text style={styles.description}>
                {draft.items.length} {draft.items.length === 1 ? 'item' : 'items'} · {draft.participants.length} participants
              </Text>
              <Text style={[styles.description, styles.accent]}>Everything is accounted for</Text>
            </View>

            <View style={styles.splitSection}>
              <Text accessibilityRole="header" style={styles.heading}>Your split</Text>
              {result.split.participants.map((participant) => (
                <ParticipantSummaryCard
                  key={participant.participantId}
                  participant={participant}
                  currencyCode={result.split.currencyCode}
                />
              ))}
            </View>

            <View style={styles.footer}>
              <Button title={editing ? 'Save changes' : 'Save receipt'} onPress={() => setFormOpen(true)} disabled={saving} />
              <Button
                title="Share receipt"
                variant="secondary"
                onPress={() => setShareOpen(true)}
                disabled={saving}
              />
              <Pressable
                accessibilityRole="button"
                onPress={confirmClose}
                disabled={saving}
                style={({ pressed }) => [styles.closeAction, pressed && styles.closePressed]}
              >
                <Text style={styles.closeLabel}>{editing ? 'Discard changes' : 'Close without saving'}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.textGroup}>
            <Text accessibilityRole="header" style={styles.title}>{"Couldn't calculate your split"}</Text>
            <Text style={styles.description}>Go back and check the receipt items and assignments.</Text>
          </View>
        )}
      </ScrollView>
      {shareOpen && result.ok && (
        <ShareReceiptForm
          name={lastName}
          createdAt={createdAt}
          itemCount={draft.items.length}
          split={result.split}
          onClose={closeShare}
        />
      )}
      {formOpen && result.ok && (
        <SaveReceiptForm
          editing={editing}
          initialName={lastName}
          total={formatPriceMinor(result.split.totalMinor, result.split.currencyCode)}
          itemCount={draft.items.length}
          participantCount={draft.participants.length}
          saving={saving}
          error={saveError}
          onSave={handleSave}
          onClose={() => {
            if (session.isSaving()) return false;
            setSaveError('');
            setFormOpen(false);
            return true;
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing['2xl'],
    gap: theme.spacing.xl,
  },
  backAction: {
    alignSelf: 'flex-start',
  },
  textGroup: {
    gap: theme.spacing.xs,
  },
  title: {
    fontSize: theme.fontSizes.title,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
  },
  heading: {
    fontSize: theme.fontSizes.heading,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  description: {
    fontSize: theme.fontSizes.body,
    color: theme.colors.textSecondary,
  },
  totalCard: {
    gap: theme.spacing.sm,
    padding: theme.spacing.xl,
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.primarySoft,
  },
  accent: {
    color: theme.colors.primary,
  },
  splitSection: { gap: theme.spacing.md },
  footer: { marginTop: 'auto', gap: theme.spacing.sm },
  closeAction: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.sm,
    borderRadius: theme.radii.md,
  },
  closePressed: { backgroundColor: theme.colors.primarySoft },
  closeLabel: {
    color: theme.colors.primary,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    textAlign: 'center',
  },
});
