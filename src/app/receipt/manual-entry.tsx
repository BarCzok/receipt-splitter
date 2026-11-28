import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ReceiptItemForm } from '@/features/receipts/components/ReceiptItemForm';
import type { ReceiptItem } from '@/types/receipt';
import { formatPriceMinor } from '@/utils/receiptInput';

export default function ManualReceiptEntryScreen() {
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [formSession, setFormSession] = useState<{
    id: number;
    visible: boolean;
    item: ReceiptItem | null;
  }>({ id: 0, visible: false, item: null });
  const nextItemNumber = useRef(1);

  const totalPriceMinor = items.reduce((total, item) => total + item.totalPriceMinor, 0);

  function openForm(item: ReceiptItem | null = null) {
    setFormSession((previous) => ({ id: previous.id + 1, visible: true, item }));
  }

  function closeForm() {
    setFormSession((previous) => ({ ...previous, visible: false }));
  }

  function saveItem(draft: Omit<ReceiptItem, 'id'>): string | null {
    const originalItem = formSession.item;
    const remainingTotal = totalPriceMinor - (originalItem?.totalPriceMinor ?? 0);
    if (!Number.isSafeInteger(remainingTotal + draft.totalPriceMinor)) {
      return 'The receipt total is too large.';
    }

    const savedItem: ReceiptItem = {
      ...draft,
      id: originalItem?.id ?? `item-${nextItemNumber.current++}`,
    };
    setItems((previousItems) => originalItem
      ? previousItems.map((item) => item.id === savedItem.id ? savedItem : item)
      : [...previousItems, savedItem]);
    return null;
  }

  function deleteItem(itemId: ReceiptItem['id']) {
    setItems((previousItems) => previousItems.filter((item) => item.id !== itemId));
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
                <Text style={[styles.label, styles.itemPrice]}>{formatPriceMinor(item.totalPriceMinor)}</Text>
                <Text style={styles.itemChevron} accessible={false} importantForAccessibility="no">›</Text>
              </Pressable>
            ))
          )}
          <Button title="Add item" onPress={() => openForm()} />
        </View>

        <View style={styles.card} accessible accessibilityLiveRegion="polite">
          <Text style={styles.label}>Total: {formatPriceMinor(totalPriceMinor)}</Text>
          <Text style={styles.description}>
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>

        <Button title="Continue" onPress={() => {}} disabled />
      </ScrollView>

      <ReceiptItemForm
        key={formSession.id}
        visible={formSession.visible}
        initialItem={formSession.item}
        onSave={saveItem}
        onDelete={deleteItem}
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
