import { useEffect, useRef, useState } from 'react';
import {
  Alert,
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
import { currencyDigits, formatPriceMinor, parsePriceMinor, parseQuantity } from '@/utils/receiptInput';

import type { ReviewItem } from '../utils/receiptReview';

type ReceiptItemFormProps = {
  visible: boolean;
  currencyCode?: string;
  initialItem: ReviewItem | null;
  onSave: (item: Omit<ReceiptItem, 'id'>) => string | null;
  onDelete: (itemId: ReceiptItem['id']) => string | null;
  onClose: () => void;
};

const itemUnits: { value: ItemUnit; label: string }[] = [
  { value: 'pcs', label: 'Pieces' },
  { value: 'kg', label: 'Kilograms' },
  { value: 'g', label: 'Grams' },
  { value: 'l', label: 'Liters' },
  { value: 'ml', label: 'Milliliters' },
];

export function ReceiptItemForm({
  visible,
  currencyCode = 'PLN',
  initialItem,
  onSave,
  onDelete,
  onClose,
}: ReceiptItemFormProps) {
  const [name, setName] = useState(initialItem?.name ?? '');
  const [quantity, setQuantity] = useState(() => initialItem
    ? initialItem.quantity?.toLocaleString('pl-PL', {
      useGrouping: false,
      maximumSignificantDigits: 17,
    }) ?? ''
    : '1');
  const [unit, setUnit] = useState<ItemUnit | null>(initialItem ? initialItem.unit : 'pcs');
  const [price, setPrice] = useState(() => initialItem?.totalPriceMinor != null
    ? formatPriceMinor(initialItem.totalPriceMinor, currencyCode).split(' ')[0]
    : '');
  const [error, setError] = useState('');
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const isClosing = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !visible) return;

    const subscription = Keyboard.addListener('keyboardWillChangeFrame', (event) => {
      if (isClosing.current) return;

      const screenHeight = Dimensions.get('screen').height;
      const { screenY, height } = event.endCoordinates;
      const overlap = screenY + height >= screenHeight - 1
        ? Math.max(0, screenHeight - screenY)
        : 0;

      Keyboard.scheduleLayoutAnimation(event);
      setKeyboardOverlap(overlap);
    });

    return () => subscription.remove();
  }, [visible]);

  function closeForm() {
    if (isClosing.current) return;

    isClosing.current = true;
    Keyboard.dismiss();
    onClose();
  }

  function saveItem() {
    if (isClosing.current) return;

    const itemName = name.trim();
    if (!unit) {
      setError('Select a unit.');
      return;
    }
    const itemQuantity = parseQuantity(quantity, unit);
    const itemPriceMinor = parsePriceMinor(price, currencyCode);

    if (!itemName) {
      setError('Enter an item name.');
      return;
    }
    if (itemQuantity === null) {
      setError(unit === 'pcs' ? 'Enter a positive whole number for pieces.' : 'Enter a quantity greater than zero.');
      return;
    }
    if (itemPriceMinor === null) {
      setError(currencyCode === 'PLN'
        ? 'Enter a non-negative price with up to two decimal places in the supported range.'
        : `Enter a non-negative price with up to ${currencyDigits(currencyCode)} decimal places.`);
      return;
    }
    const saveError = onSave({
      name: itemName,
      quantity: itemQuantity,
      unit,
      totalPriceMinor: itemPriceMinor,
    });
    if (saveError !== null) {
      setError(saveError);
      return;
    }

    closeForm();
  }

  function confirmDeleteItem() {
    if (initialItem === null || isClosing.current) return;

    Alert.alert('Delete item?', 'This item will be removed from the receipt.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete item',
        style: 'destructive',
        onPress: () => {
          if (isClosing.current) return;

          const deleteError = onDelete(initialItem.id);
          if (deleteError !== null) {
            setError(deleteError);
            return;
          }

          closeForm();
        },
      },
    ]);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={closeForm}>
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
                <Text accessibilityRole="header" style={styles.heading}>
                  {initialItem === null ? 'Add item' : 'Edit item'}
                </Text>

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
                  <Text style={styles.label}>Total price ({currencyCode})</Text>
                  <TextInput
                    accessibilityLabel={`Total price (${currencyCode})`}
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

                <Button title={initialItem === null ? 'Save item' : 'Save changes'} onPress={saveItem} />
                <Button title="Cancel" variant="secondary" onPress={closeForm} />
                {initialItem !== null && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={confirmDeleteItem}
                    style={({ pressed }) => [styles.deleteAction, pressed && styles.deleteActionPressed]}
                  >
                    <Text style={[styles.label, styles.deleteLabel]}>Delete item</Text>
                  </Pressable>
                )}
              </ScrollView>
            </SafeAreaView>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  textGroup: {
    gap: theme.spacing.xs,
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
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  deleteAction: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteActionPressed: {
    opacity: 0.7,
  },
  deleteLabel: {
    color: '#A52626',
    textAlign: 'center',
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
