import { StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';
import type { Participant, ReceiptItem } from '@/types/receipt';
import { formatPriceMinor } from '@/utils/receiptInput';

type Props = {
  item: ReceiptItem;
  currencyCode: string;
  participants: Participant[];
};

export function ReceiptItemDetailsCard({ item, currencyCode, participants }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.details}>
          <Text accessibilityRole="header" style={styles.label}>{item.name}</Text>
          <Text style={styles.description}>{String(item.quantity).replace('.', ',')} {item.unit}</Text>
        </View>
        <Text style={[styles.label, styles.price]}>{formatPriceMinor(item.totalPriceMinor, currencyCode)}</Text>
      </View>
      <View style={styles.chips}>
        {participants.map(person => (
          <Text key={person.id} style={styles.chip}>{person.name}</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  row: { flexDirection: 'row', gap: theme.spacing.md },
  details: { flex: 1, gap: theme.spacing.xs },
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  description: { fontSize: theme.fontSizes.body, color: theme.colors.textSecondary },
  price: { maxWidth: '50%', textAlign: 'right' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  chip: {
    maxWidth: '100%',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primarySoft,
    fontSize: theme.fontSizes.label,
    color: theme.colors.primary,
  },
});
