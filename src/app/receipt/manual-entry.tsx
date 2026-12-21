import { router, useFocusEffect, useNavigation, usePreventRemove } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ReceiptItemForm } from '@/features/receipts/components/ReceiptItemForm';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';
import type { ReceiptItem } from '@/types/receipt';
import { formatPriceMinor } from '@/utils/receiptInput';

const emptyItems: readonly ReceiptItem[] = [];

export default function ManualReceiptEntryScreen() {
  const currencyCode = useReceiptDraftStore(state => state.draft?.currencyCode);
  const editing = useReceiptDraftStore(state => state.editingReceipt !== null);
  const changed = useReceiptDraftStore(state => state.hasEditChanges());
  const draftItems = useReceiptDraftStore((state) => state.draft?.items);
  const startDraft = useReceiptDraftStore((state) => state.startDraft);
  const resetDraft = useReceiptDraftStore((state) => state.resetDraft);
  const addItem = useReceiptDraftStore((state) => state.addItem);
  const updateItem = useReceiptDraftStore((state) => state.updateItem);
  const removeItem = useReceiptDraftStore((state) => state.removeItem);
  const navigation = useNavigation();
  const [formSession, setFormSession] = useState<{
    id: number;
    visible: boolean;
    item: ReceiptItem | null;
  }>({ id: 0, visible: false, item: null });
  const isDiscardPromptOpen = useRef(false);

  const items = draftItems ?? emptyItems;
  const totalPriceMinor = items.reduce((total, item) => total + item.totalPriceMinor, 0);

  useEffect(() => {
    if (useReceiptDraftStore.getState().draft === null) startDraft();
  }, [startDraft]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      const { draft, editingReceipt } = useReceiptDraftStore.getState();
      if (draft && (editingReceipt || draft.items.length === 0)) resetDraft();
    });

    // Expo Router emits `removed` after the component's effect cleanup.
    return () => queueMicrotask(unsubscribe);
  }, [navigation, resetDraft]);

  usePreventRemove(editing ? changed : items.length > 0, ({ repeat }) => {
    if (isDiscardPromptOpen.current) return;

    function discardDraft() {
      isDiscardPromptOpen.current = false;
      resetDraft();
      repeat();
    }

    const currentDraft = useReceiptDraftStore.getState().draft;
    if (!currentDraft || (!editing && !currentDraft.items.length)) {
      discardDraft();
      return;
    }

    isDiscardPromptOpen.current = true;
    Alert.alert(
      editing ? 'Discard changes?' : 'Discard receipt?',
      editing ? "Your changes won't be saved." : 'Your added items will be lost.',
      [
        { text: 'Keep editing', style: 'cancel', onPress: () => { isDiscardPromptOpen.current = false; } },
        { text: 'Discard', style: 'destructive', onPress: discardDraft },
      ],
      { cancelable: false },
    );
  });

  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;

      router.replace('/');
      return true;
    });
    return () => subscription.remove();
  }, []));

  function openForm(item: ReceiptItem | null = null) {
    setFormSession((previous) => ({ id: previous.id + 1, visible: true, item }));
  }

  function closeForm() {
    setFormSession((previous) => ({ ...previous, visible: false }));
  }

  function saveItem(input: Omit<ReceiptItem, 'id'>): string | null {
    return formSession.item ? updateItem(formSession.item.id, input) : addItem(input);
  }

  function handleBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.backAction}>
          <Button title="Back" variant="secondary" onPress={handleBack} />
        </View>

        <View style={styles.textGroup}>
          <Text accessibilityRole="header" style={styles.title}>
            New receipt
          </Text>
          <Text style={styles.description}>{"Let's get this bill splitted."}</Text>
        </View>

        <View style={styles.itemsSection}>
          <Text accessibilityRole="header" style={styles.heading}>
            Items
          </Text>
          {items.length === 0 ? (
            <Text style={styles.description}>No items yet.</Text>
          ) : (
            items.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityHint="Opens the item editor."
                onPress={() => openForm(item)}
                style={({ pressed }) => [styles.card, styles.itemCard, pressed && styles.itemCardPressed]}
              >
                <View style={styles.itemDetails}>
                  <Text style={styles.label}>{item.name}</Text>
                  <Text style={styles.description}>{String(item.quantity).replace('.', ',')} {item.unit}</Text>
                </View>
                <Text style={[styles.label, styles.itemPrice]}>{formatPriceMinor(item.totalPriceMinor, currencyCode)}</Text>
                <Text style={styles.itemChevron} accessible={false} importantForAccessibility="no">›</Text>
              </Pressable>
            ))
          )}
          <Button title="Add item" onPress={() => openForm()} />
        </View>

        <View style={styles.card} accessible accessibilityLiveRegion="polite">
          <Text style={styles.label}>Total: {formatPriceMinor(totalPriceMinor, currencyCode)}</Text>
          <Text style={styles.description}>
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>

        <Button
          title="Continue"
          onPress={() => router.navigate('/receipt/participants')}
          disabled={items.length === 0}
        />
      </ScrollView>

      <ReceiptItemForm
        key={formSession.id}
        visible={formSession.visible}
        currencyCode={currencyCode}
        initialItem={formSession.item}
        onSave={saveItem}
        onDelete={removeItem}
        onClose={closeForm}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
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
  itemsSection: {
    gap: theme.spacing.md,
  },
  card: {
    gap: theme.spacing.xs,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.md,
  },
  itemCardPressed: {
    backgroundColor: theme.colors.primarySoft,
  },
  itemChevron: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSizes.body,
  },
  itemDetails: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  itemPrice: {
    flexShrink: 1,
    maxWidth: '50%',
    textAlign: 'right',
  },
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
});
