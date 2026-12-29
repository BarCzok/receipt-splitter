import { StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '@/constants/theme';
import { validCurrency, type Review } from '../utils/receiptReview';

type Props = { review: Review; code: string; onChange: (code: string) => void };

export function ReceiptReviewSummary({ review, code, onChange }: Props) {
  const valid = validCurrency(code);
  return (
    <View style={styles.group}>
      {review.merchantName && <Text style={styles.title}>{review.merchantName}</Text>}
      <Text style={styles.title}>Currency</Text>
      <TextInput
        accessibilityLabel="Currency code"
        placeholder="e.g. PLN"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={3}
        style={styles.input}
        value={code}
        onChangeText={value => onChange(value.trim().toUpperCase())}
      />
      {!valid && <Text style={styles.note}>Enter a valid three-letter currency code to edit items.</Text>}
      {valid && code !== review.currencyCode && (
        <Text style={styles.note}>Check every price. Changing currency keeps minor units and may move the decimal point.</Text>
      )}
      {review.warnings.length > 0 && <Text style={styles.title}>Original scan notes</Text>}
      {review.warnings.map((w, index) => (
        <Text key={index} style={styles.note}>
          {w.itemIndex !== undefined ? 'Item ' + (w.itemIndex + 1) + ': ' : '• '}{w.message}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.spacing.sm },
  title: { color: theme.colors.textPrimary, fontSize: theme.fontSizes.body, fontWeight: theme.fontWeights.semibold },
  note: { color: theme.colors.textSecondary, fontSize: theme.fontSizes.body },
  input: {
    borderRadius: theme.radii.lg, padding: theme.spacing.md, color: theme.colors.textPrimary,
    fontSize: theme.fontSizes.body, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border,
  },
});
