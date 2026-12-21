import { Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';
import type { ReceiptListItem } from '@/features/receipts/repositories/receiptRepository';
import { formatPriceMinor } from '@/utils/receiptInput';

const dateFormatter = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function RecentReceiptCard({ receipt, onPress }: { receipt: ReceiptListItem; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.line} />
        <View style={styles.line} />
        <View style={[styles.line, styles.shortLine]} />
      </View>
      <View style={styles.details}>
        <Text style={styles.name} numberOfLines={1}>
          {receipt.name.trim() || 'Untitled receipt'}
        </Text>
        <Text style={styles.date}>{dateFormatter.format(new Date(receipt.createdAt))}</Text>
      </View>
      <Text style={styles.amount}>
        {formatPriceMinor(receipt.totalMinor, receipt.currencyCode)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  icon: {
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderRadius: theme.radii.sm,
  },
  line: {
    width: theme.spacing.lg,
    height: 2,
    backgroundColor: theme.colors.primary,
  },
  shortLine: { width: theme.spacing.sm },
  details: { flex: 1, gap: theme.spacing.xs },
  name: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  date: { fontSize: theme.fontSizes.label, color: theme.colors.textSecondary },
  amount: {
    maxWidth: '48%',
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
    textAlign: 'right',
  },
});
