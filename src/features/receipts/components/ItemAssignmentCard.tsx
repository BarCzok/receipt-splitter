import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/constants/theme';
import type { Participant, ReceiptItem } from '@/types/receipt';
import { formatPriceMinor } from '@/utils/receiptInput';

type ItemAssignmentCardProps = {
  item: ReceiptItem;
  currencyCode?: string;
  participants: readonly Participant[];
  participantIds: readonly Participant['id'][];
  onToggleParticipant: (participantId: Participant['id']) => string | null;
  onSelectAll: () => string | null;
  onClear: () => string | null;
};

export function ItemAssignmentCard({
  item, currencyCode, participants, participantIds, onToggleParticipant, onSelectAll, onClear,
}: ItemAssignmentCardProps) {
  const [error, setError] = useState<string | null>(null);
  const allSelected = participantIds.length === participants.length;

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
        {participants.map((participant) => {
          const checked = participantIds.includes(participant.id);
          return (
            <Pressable
              key={participant.id}
              accessibilityRole="checkbox"
              accessibilityLabel={participant.name}
              accessibilityState={{ checked }}
              onPress={() => setError(onToggleParticipant(participant.id))}
              style={({ pressed }) => [styles.chip, checked && styles.checkedChip, pressed && styles.pressed]}
            >
              <Text style={[styles.chipLabel, checked && styles.accent]}>{participant.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.row, styles.statusRow]}>
        <Text style={styles.description}>
          {participantIds.length === 0 ? 'Unassigned' : `${participantIds.length}/${participants.length} people assigned`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={allSelected ? `Clear assignment for ${item.name}` : `Select all for ${item.name}`}
          onPress={() => setError(allSelected ? onClear() : onSelectAll())}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={[styles.label, styles.accent]}>{allSelected ? 'Clear' : 'Select all'}</Text>
        </Pressable>
      </View>
      {error !== null && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.label}>{error}</Text>
      )}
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
  row: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  details: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  label: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  description: {
    fontSize: theme.fontSizes.body,
    color: theme.colors.textSecondary,
  },
  price: {
    maxWidth: '50%',
    textAlign: 'right',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    minWidth: 48,
    maxWidth: '100%',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderRadius: theme.radii.full,
    borderColor: theme.colors.border,
  },
  checkedChip: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  chipLabel: { flexShrink: 1, fontSize: theme.fontSizes.label, color: theme.colors.textPrimary },
  accent: { color: theme.colors.primary },
  pressed: { opacity: 0.7 },
  statusRow: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: theme.spacing.md, rowGap: 0 },
  action: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
});
