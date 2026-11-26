import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import type { ItemUnit, ReceiptItem } from '@/types/receipt';
import { formatPriceMinor, parsePriceMinor, parseQuantity } from '@/utils/receiptInput';

const itemUnits: { value: ItemUnit; label: string }[] = [
  { value: 'pcs', label: 'Pieces' },
  { value: 'kg', label: 'Kilograms' },
  { value: 'g', label: 'Grams' },
  { value: 'l', label: 'Liters' },
  { value: 'ml', label: 'Milliliters' },
];

export default function ManualReceiptEntryScreen() {
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<ItemUnit>('pcs');
  const [price, setPrice] = useState('');
  const [error, setError] = useState('');
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const isFormOpen = useRef(false);

  const totalPriceMinor = items.reduce((total, item) => total + item.totalPriceMinor, 0);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !isFormVisible) return;

    const subscription = Keyboard.addListener('keyboardWillChangeFrame', (event) => {
      if (!isFormOpen.current) return;

      const screenHeight = Dimensions.get('screen').height;
      const { screenY, height } = event.endCoordinates;
      const overlap = screenY + height >= screenHeight - 1
        ? Math.max(0, screenHeight - screenY)
        : 0;

      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardOverlap(overlap);
    });

    return () => subscription.remove();
  }, [isFormVisible]);

  function openForm() {
    setName('');
    setQuantity('1');
    setUnit('pcs');
    setKeyboardOverlap(0);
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
    const itemQuantity = parseQuantity(quantity, unit);
    const itemPriceMinor = parsePriceMinor(price);

    if (!itemName) {
      setError('Enter an item name.');
      return;
    }
    if (itemQuantity === null) {
      setError(unit === 'pcs' ? 'Enter a positive whole number for pieces.' : 'Enter a quantity greater than zero.');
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
        unit,
        totalPriceMinor: itemPriceMinor,
      },
    ]);
    setUnit('pcs');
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
            <Text style={styles.description}>No items yet.</Text>
          ) : (
            items.map((item) => (
              <View key={item.id} style={[styles.card, styles.itemCard]}>
                <View style={styles.itemDetails}>
                  <Text style={styles.label}>{item.name}</Text>
                  <Text style={styles.description}>{String(item.quantity).replace('.', ',')} {item.unit}</Text>
                </View>
                <Text style={[styles.label, styles.itemPrice]}>{formatPriceMinor(item.totalPriceMinor)}</Text>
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
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              onPress={closeForm}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="box-none" style={[styles.sheetPosition, { marginBottom: keyboardOverlap }]}>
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
                  <View style={styles.quantityAndUnit}>
                    <View style={[styles.textGroup, styles.quantityField]}>
                      <Text style={styles.label}>Quantity</Text>
                      <TextInput
                        accessibilityLabel="Quantity"
                        value={quantity}
                        onChangeText={setQuantity}
                        inputMode="decimal"
                        style={styles.input}
                      />
                    </View>
                    <View style={[styles.textGroup, styles.unitField]}>
                      <Text style={styles.label}>Unit</Text>
                      <View style={styles.unitOptions}>
                        {itemUnits.map(({ value, label }) => {
                          const selected = value === unit;

                          return (
                            <Pressable
                              key={value}
                              accessibilityRole="button"
                              accessibilityLabel={label}
                              accessibilityState={{ selected }}
                              onPress={() => setUnit(value)}
                              style={({ pressed }) => [
                                styles.unitOption,
                                (selected || pressed) && styles.unitOptionHighlighted,
                              ]}
                            >
                              <Text style={[styles.unitLabel, selected && styles.unitLabelSelected]}>
                                {value}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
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
            </View>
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
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.md,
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
  quantityAndUnit: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  quantityField: {
    flexBasis: 76,
    flexGrow: 1,
  },
  unitField: {
    flexBasis: 236,
    flexGrow: 1,
    flexShrink: 1,
  },
  unitOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  unitOption: {
    minHeight: 48,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
  },
  unitOptionHighlighted: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primary,
  },
  unitLabel: {
    color: theme.colors.textPrimary,
    fontSize: theme.fontSizes.label,
  },
  unitLabelSelected: {
    color: theme.colors.primary,
    fontWeight: theme.fontWeights.semibold,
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
