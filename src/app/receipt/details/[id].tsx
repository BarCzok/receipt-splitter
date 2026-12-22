import { router, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ParticipantSummaryCard } from '@/features/receipts/components/ParticipantSummaryCard';
import { ReceiptActionsMenu } from '@/features/receipts/components/ReceiptActionsMenu';
import { ReceiptItemDetailsCard } from '@/features/receipts/components/ReceiptItemDetailsCard';
import { deleteReceipt, getReceiptById } from '@/features/receipts/repositories/receiptRepository';
import { calculateReceiptSplit, type ReceiptSplit } from '@/features/receipts/utils/calculateReceiptSplit';
import { isValidId } from '@/features/receipts/utils/receiptValidation';
import { ShareReceiptForm } from '@/features/receipts/components/ShareReceiptForm';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';
import type { Participant, Receipt } from '@/types/receipt';
import { formatPriceMinor } from '@/utils/receiptInput';

const messages = {
  loading: 'Loading receipt…',
  invalid: 'Invalid receipt ID.',
  missing: 'Receipt not found.',
  corrupted: 'This receipt contains damaged or inconsistent data.',
  failed: "Couldn't load this receipt.",
};

type Details = { receipt: Receipt; split: ReceiptSplit; peopleByItem: Map<string, Participant[]> };

async function loadDetails(id: string): Promise<Details | keyof typeof messages> {
  if (!isValidId(id)) return 'invalid';
  try {
    const receipt = await getReceiptById(id);
    if (!receipt) return 'missing';
    const result = calculateReceiptSplit(receipt);
    if (!result.ok) return 'corrupted';

    const peopleByItem = new Map<string, Participant[]>();
    for (const assignment of receipt.assignments) {
      const ids = new Set(assignment.participantIds);
      peopleByItem.set(assignment.itemId, receipt.participants.filter(person => ids.has(person.id)));
    }
    return { receipt, split: result.split, peopleByItem };
  } catch (error) {
    if (error instanceof Error && error.message === 'CORRUPTED_RECEIPT') return 'corrupted';
    return 'failed';
  }
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
  return true;
}

export default function ReceiptDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const receiptId = typeof id === 'string' ? id : '';
  return <ReceiptDetails key={receiptId} id={receiptId} />;
}

function ReceiptDetails({ id }: { id: string }) {
  const [details, setDetails] = useState<Details | keyof typeof messages>('loading');
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const [tab, setTab] = useState<'Split' | 'Items'>('Split');
  const [retry, setRetry] = useState(0);

  const [editError, setEditError] = useState('');
  const [openingEdit, setOpeningEdit] = useState(false);
  const editLocked = useRef(false);
  const focused = useRef(false);
  const [deletion, setDeletion] = useState<'idle' | 'pending' | 'done' | 'failed'>('idle');
  const deleteLocked = useRef(false);
  const busy = openingEdit || deletion === 'pending' || deletion === 'done';

  usePreventRemove(openingEdit || deletion === 'pending', () => {});

  useEffect(() => {
    if (deletion === 'done') goBack();
  }, [deletion]);

  async function handleEdit() {
    if (editLocked.current || deleteLocked.current) return;
    editLocked.current = true;
    setOpeningEdit(true);
    setEditError('');
    try {
      const receipt = await getReceiptById(id);
      if (!focused.current) return;
      if (!receipt) {
        setDetails('missing');
        return;
      }
      const error = useReceiptDraftStore.getState().startEditing(receipt);
      if (error) {
        setEditError(error);
        return;
      }
      router.push('/receipt/manual-entry');
    } catch {
      setEditError("Couldn't open this receipt for editing. Please try again.");
    } finally {
      editLocked.current = false;
      setOpeningEdit(false);
    }
  }

  async function handleDelete() {
    if (editLocked.current || deleteLocked.current || typeof details === 'string') return;
    deleteLocked.current = true;
    setDeletion('pending');
    try {
      // A missing row is already in the requested final state.
      await deleteReceipt(id);
      setDeletion('done');
    } catch {
      deleteLocked.current = false;
      setDeletion('failed');
    }
  }

  useFocusEffect(useCallback(() => {
    if (deleteLocked.current) return;

    focused.current = true;
    let active = true;
    const back = BackHandler.addEventListener('hardwareBackPress', () => editLocked.current || deleteLocked.current || goBack());
    setDetails('loading');
    loadDetails(id).then(value => {
      if (active) setDetails(value);
    });
    return () => {
      focused.current = false;
      active = false;
      back.remove();
    };
  }, [id, retry]));

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.backAction}>
          <Button title="Back" variant="secondary" disabled={busy} onPress={goBack} />
          {busy ? (
            <Text accessibilityLiveRegion="polite" style={styles.description}>{openingEdit ? 'Loading…' : 'Deleting…'}</Text>
          ) : typeof details !== 'string' && (
            <ReceiptActionsMenu
              onShare={() => setShareOpen(true)}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          )}
        </View>
        {editError ? <Text accessibilityRole="alert" style={styles.description}>{editError}</Text> : null}
        {deletion === 'failed' && (
          <Text accessibilityRole="alert" style={styles.description}>
            Couldn't delete this receipt. Open the actions menu to try again.
          </Text>
        )}
        {typeof details === 'string' ? (
          <View style={styles.section}>
            <Text accessibilityLiveRegion="polite" style={styles.description}>{messages[details]}</Text>
            {details === 'failed' && (
              <Button title="Try again" onPress={() => setRetry(value => value + 1)} />
            )}
          </View>
        ) : (
          <>
            <View style={styles.textGroup}>
              <Text accessibilityRole="header" style={styles.title}>
                {details.receipt.name.trim() || 'Untitled receipt'}
              </Text>
              <Text style={styles.description}>
                {new Date(details.receipt.createdAt).toLocaleDateString('pl-PL', {
                  day: '2-digit', month: '2-digit', year: 'numeric',
                })}
              </Text>
              {details.receipt.updatedAt && (
                <Text style={styles.edited}>
                  Edited {new Date(details.receipt.updatedAt).toLocaleString('en-GB', {
                    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                  })}
                </Text>
              )}
            </View>
            <View style={styles.totalCard}>
              <Text accessibilityRole="header" style={styles.heading}>Receipt total</Text>
              <Text style={[styles.title, styles.accent]}>
                {formatPriceMinor(details.split.totalMinor, details.split.currencyCode)}
              </Text>
              <Text style={styles.description}>
                {details.receipt.items.length} {details.receipt.items.length === 1 ? 'item' : 'items'} · {details.receipt.participants.length} participants
              </Text>
            </View>
            <View style={styles.tabs}>
              {(['Split', 'Items'] as const).map(label => (
                <Pressable
                  key={label}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === label }}
                  onPress={() => setTab(label)}
                  style={[styles.tab, tab === label && styles.selected]}
                >
                  <Text style={[styles.tabLabel, tab === label && styles.selectedLabel]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.section}>
              {tab === 'Split' ? details.split.participants.map(participant => (
                <ParticipantSummaryCard
                  key={participant.participantId}
                  participant={participant}
                  currencyCode={details.split.currencyCode}
                />
              )) : details.receipt.items.map(item => (
                <ReceiptItemDetailsCard
                  key={item.id}
                  item={item}
                  participants={details.peopleByItem.get(item.id) ?? []}
                  currencyCode={details.receipt.currencyCode}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>
      {shareOpen && typeof details !== 'string' && (
        <ShareReceiptForm
          name={details.receipt.name}
          createdAt={details.receipt.createdAt}
          itemCount={details.receipt.items.length}
          split={details.split}
          onClose={closeShare}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  edited: { fontSize: theme.fontSizes.caption, color: theme.colors.textSecondary },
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
  section: { gap: theme.spacing.md },
  tabs: {
    flexDirection: 'row',
    padding: theme.spacing.xs,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.primarySoft,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.md,
  },
  selected: { backgroundColor: theme.colors.primary },
  tabLabel: {
    color: theme.colors.primary,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
  },
  selectedLabel: { color: theme.colors.surface },
});
