import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';
import { formatPriceMinor } from '@/utils/receiptInput';

import type { ReceiptSplitParticipant } from '../utils/calculateReceiptSplit';

type ParticipantSummaryCardProps = {
  participant: ReceiptSplitParticipant;
  currencyCode: string;
};

export function ParticipantSummaryCard({ participant, currencyCode }: ParticipantSummaryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { participantName, totalMinor, items } = participant;
  const itemCount = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  const total = formatPriceMinor(totalMinor, currencyCode);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${participantName}, ${itemCount}, ${total}`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((previous) => !previous)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          <Text style={styles.initial}>{Array.from(participantName)[0]?.toUpperCase()}</Text>
        </View>
        <View style={styles.identity}>
          <Text style={styles.label}>{participantName}</Text>
          <Text style={styles.description}>{itemCount}</Text>
        </View>
        <Text style={[styles.label, styles.amount]}>{total}</Text>
        <Text style={styles.description}>{expanded ? '⌄' : '›'}</Text>
      </Pressable>

      {expanded && (
        <View style={styles.details}>
          {items.length === 0 ? (
            <Text style={styles.description}>No assigned items.</Text>
          ) : items.map(({ itemId, itemName, shareMinor }) => (
            <View key={itemId} style={styles.itemRow}>
              <Text style={[styles.description, styles.identity]}>{itemName}</Text>
              <Text style={[styles.label, styles.amount]}>{formatPriceMinor(shareMinor, currencyCode)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
    minHeight: 48,
  },
  pressed: { backgroundColor: theme.colors.primarySoft },
  avatar: {
    minWidth: 40,
    minHeight: 40,
    padding: theme.spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primarySoft,
  },
  initial: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  identity: { flex: 1, gap: theme.spacing.xs },
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  description: { fontSize: theme.fontSizes.body, color: theme.colors.textSecondary },
  amount: { flexShrink: 1, maxWidth: '40%', textAlign: 'right' },
  details: {
    gap: theme.spacing.md,
    padding: theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  itemRow: { flexDirection: 'row', gap: theme.spacing.md },
});
