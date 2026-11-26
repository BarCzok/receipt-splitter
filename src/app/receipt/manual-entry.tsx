import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import type { ReceiptItem } from '@/types/receipt';
import { formatPriceMinor, parsePriceMinor, parseQuantity } from '@/utils/receiptInput';

export default function ManualReceiptEntryScreen() {
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const isFormOpen = useRef(false);

  const totalPriceMinor = items.reduce((total, item) => total + item.totalPriceMinor, 0);

  function openForm() {
    setName('');
    setQuantity('1');
    setPrice('');
    setError('');
    isFormOpen.current = true;
    setIsFormVisible(true);
  }

  function closeForm() {
    isFormOpen.current = false;
    Keyboard.dismiss();
    setIsFormVisible(false);
  }

  function addItem() {
    if (!isFormOpen.current) return;

    const itemName = name.trim();
    const itemQuantity = parseQuantity(quantity);
    const itemPriceMinor = parsePriceMinor(price);

    if (!itemName) {
      setError('Enter an item name.');
      return;
    }
    if (itemQuantity === null) {
      setError('Enter a quantity greater than zero.');
      return;
    }
    if (itemPriceMinor === null) {
      setError('Enter a non-negative price with up to two decimal places in the supported range.');
      return;
    }
    if (!Number.isSafeInteger(totalPriceMinor + itemPriceMinor)) {
      setError('The receipt total is too large.');
      return;
    }

    setItems((previousItems) => [
      ...previousItems,
      {
        id: `item-${previousItems.length + 1}`,
        name: itemName,
        quantity: itemQuantity,
        totalPriceMinor: itemPriceMinor,
      },
    ]);
    closeForm();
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
            <View style={styles.card}>
              <Text style={styles.description}>No items yet.</Text>
            </View>
          ) : (
            items.map((item) => (
              <View key={item.id} style={styles.card}>
                <Text style={styles.label}>{item.name}</Text>
                <Text style={styles.description}>Quantity: {item.quantity}</Text>
                <Text style={styles.label}>{formatPriceMinor(item.totalPriceMinor)}</Text>
              </View>
            ))
          )}
          <Button title="Add item" onPress={openForm} />
        </View>

        <View style={styles.card} accessible accessibilityLiveRegion="polite">
          <Text style={styles.label}>Total: {formatPriceMinor(totalPriceMinor)}</Text>
          <Text style={styles.description}>
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>

        <Button title="Continue" onPress={() => {}} disabled />
      </ScrollView>

      <Modal visible={isFormVisible} transparent animationType="slide" onRequestClose={closeForm}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalBackdrop} edges={['top']}>
            <KeyboardAvoidingView
              style={styles.sheetPosition}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <SafeAreaView
                style={styles.sheet}
                edges={['bottom', 'left', 'right']}
                accessibilityViewIsModal
              >
                <ScrollView
                  contentContainerStyle={styles.form}
                  keyboardShouldPersistTaps="handled"
                  contentInsetAdjustmentBehavior="never"
                >
                  <Text accessibilityRole="header" style={styles.heading}>Add item</Text>

                  <View style={styles.textGroup}>
                    <Text style={styles.label}>Item name</Text>
                    <TextInput
                      accessibilityLabel="Item name"
                      value={name}
                      onChangeText={setName}
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.textGroup}>
                    <Text style={styles.label}>Quantity</Text>
                    <TextInput
                      accessibilityLabel="Quantity"
                      value={quantity}
                      onChangeText={setQuantity}
                      inputMode="decimal"
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.textGroup}>
                    <Text style={styles.label}>Total price (PLN)</Text>
                    <TextInput
                      accessibilityLabel="Total price (PLN)"
                      accessibilityHint="Enter the final price for the whole line."
                      value={price}
                      onChangeText={setPrice}
                      inputMode="decimal"
                      style={styles.input}
                    />
                    <Text style={styles.description}>Final price for the whole line.</Text>
                  </View>

                  {error ? (
                    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.label}>
                      {error}
                    </Text>
                  ) : null}

                  <Button title="Save item" onPress={addItem} />
                  <Button title="Cancel" variant="secondary" onPress={closeForm} />
                </ScrollView>
              </SafeAreaView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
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
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(25, 35, 29, 0.35)',
  },
  sheetPosition: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '100%',
    borderTopLeftRadius: theme.radii.xl,
    borderTopRightRadius: theme.radii.xl,
    backgroundColor: theme.colors.surface,
  },
  form: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    padding: theme.spacing.xl,
    gap: theme.spacing.md,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.textSecondary,
    borderRadius: theme.radii.md,
    fontSize: theme.fontSizes.body,
    color: theme.colors.textPrimary,
    backgroundColor: theme.colors.surface,
  },
});
