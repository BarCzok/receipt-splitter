import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { theme } from '@/constants/theme';
import type { ReceiptSplit } from '../utils/calculateReceiptSplit';
import { receiptShareData } from '../utils/receiptShareData';

export type ShareContent = {
  name: string;
  createdAt?: string;
  itemCount: number;
  split: ReceiptSplit;
};

type Props = ShareContent & {
  imageRef: Ref<ComponentRef<typeof View>>;
  onLayout: (event: LayoutChangeEvent) => void;
};

export function ReceiptShareImage({ name, createdAt, itemCount, split, imageRef, onLayout }: Props) {
  const receipt = receiptShareData(name, split);
  return (
    <View ref={imageRef} collapsable={false} onLayout={onLayout} style={styles.page}>
      <Text style={styles.brand}>split<Text style={styles.green}>It</Text></Text>
      <View style={styles.group}>
        <Text style={styles.title}>{receipt.name}</Text>
        {createdAt && (
          <Text style={styles.muted}>
            {new Date(createdAt).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' })}
          </Text>
        )}
      </View>
      <View style={styles.total}>
        <Text style={styles.label}>Receipt total</Text>
        <Text style={[styles.title, styles.green]}>{receipt.total}</Text>
        <Text style={styles.muted}>
          {itemCount} {itemCount === 1 ? 'item' : 'items'} · {receipt.participants.length} participants
        </Text>
      </View>
      {receipt.participants.map(person => (
        <View key={person.id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.avatar}>
              <Text style={[styles.label, styles.green]}>{Array.from(person.name)[0]?.toUpperCase()}</Text>
            </View>
            <Text style={[styles.label, styles.name]}>{person.name}</Text>
            <Text style={[styles.label, styles.amount]}>{person.total}</Text>
          </View>
          {person.items.length === 0 && <Text style={styles.muted}>No assigned items.</Text>}
          {person.items.map(item => (
            <View key={item.id} style={styles.row}>
              <Text style={[styles.muted, styles.name]}>{item.name}</Text>
              <Text style={[styles.muted, styles.amount]}>{item.amount}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={styles.footer}>Split with splitIt</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    width: 400,
    padding: theme.spacing.xl,
    gap: theme.spacing.lg,
    backgroundColor: theme.colors.background,
  },
  brand: { color: theme.colors.textPrimary, fontSize: theme.fontSizes.heading, fontWeight: theme.fontWeights.bold },
  green: { color: theme.colors.primary },
  group: { gap: theme.spacing.xs },
  title: { color: theme.colors.textPrimary, fontSize: theme.fontSizes.title, fontWeight: theme.fontWeights.bold },
  label: { color: theme.colors.textPrimary, fontSize: theme.fontSizes.body, fontWeight: theme.fontWeights.semibold },
  muted: { color: theme.colors.textSecondary, fontSize: theme.fontSizes.label },
  total: {
    padding: theme.spacing.xl,
    gap: theme.spacing.sm,
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.primarySoft,
  },
  card: {
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  row: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' },
  avatar: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primarySoft,
  },
  name: { flex: 1 },
  amount: { maxWidth: '48%', textAlign: 'right' },
  footer: { textAlign: 'center', color: theme.colors.textSecondary, fontSize: theme.fontSizes.caption },
});
