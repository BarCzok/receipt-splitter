import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { RecentReceiptCard } from '@/features/receipts/components/RecentReceiptCard';
import { useResumeReceiptScan } from '@/features/receipts/hooks/useReceiptPhoto';
import { useReceipts } from '@/features/receipts/hooks/useReceipts';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';

export default function HomeScreen() {
  useResumeReceiptScan();
  const startDraft = useReceiptDraftStore((state) => state.startDraft);
  const { receipts: recent, retry } = useReceipts(5);

  function handleAddManually() {
    startDraft();
    router.navigate('/receipt/manual-entry');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <Text style={styles.wordmark} accessibilityLabel="splitIt">
          split<Text style={styles.accent}>It</Text>
        </Text>

        <View style={styles.textGroup}>
          <Text accessibilityRole="header" style={styles.title}>
            Split it bruh.
          </Text>
          <Text style={styles.description}>{"Don't split on it. Just splitIt"}</Text>
        </View>

        <View style={styles.receiptSection}>
          <View style={styles.receiptCard}>
            <View
              style={styles.receiptIcon}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.receiptLine} />
              <View style={styles.receiptLine} />
              <View style={[styles.receiptLine, styles.receiptLineShort]} />
            </View>
            <View style={styles.textGroup}>
              <Text accessibilityRole="header" style={[styles.heading, styles.centered]}>
                New receipt
              </Text>
              <Text style={[styles.description, styles.centered]}>Scan, assign and split.</Text>
            </View>
          </View>

          <Button
            title="Scan receipt"
            onPress={() => router.navigate('/receipt/scan')}
          />

          <Pressable
            accessibilityRole="button"
            onPress={handleAddManually}
            style={({ pressed }) => [styles.manualAction, pressed && styles.manualActionPressed]}
          >
            <Text style={styles.manualLabel}>Add manually</Text>
          </Pressable>
        </View>

        <View style={styles.recentSection}>
          <View style={styles.recentHeader}>
            <Text accessibilityRole="header" style={styles.heading}>Recent receipts</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/receipt/history')}
              style={styles.viewAll}
            >
              <Text style={styles.manualLabel}>View all</Text>
            </Pressable>
          </View>
          {recent === 'loading' ? (
            <Text style={styles.description}>Loading receipts…</Text>
          ) : recent === 'error' ? (
            <View style={styles.emptyCard}>
              <Text accessibilityRole="alert" style={styles.description}>Couldn't load receipts.</Text>
              <Button title="Try again" variant="secondary" onPress={retry} />
            </View>
          ) : recent.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No receipts yet.</Text>
              <Text style={styles.description}>Your receipts will appear here.</Text>
            </View>
          ) : (
            recent.map(receipt => (
              <RecentReceiptCard
                key={receipt.id}
                receipt={receipt}
                onPress={() => router.push({
                  pathname: '/receipt/details/[id]',
                  params: { id: receipt.id },
                })}
              />
            ))
          )}
        </View>
      </ScrollView>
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
  wordmark: {
    fontSize: theme.fontSizes.heading,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
  },
  accent: {
    color: theme.colors.primary,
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
  centered: {
    textAlign: 'center',
  },
  receiptSection: {
    gap: theme.spacing.sm,
  },
  receiptCard: {
    alignItems: 'center',
    gap: theme.spacing.lg,
    padding: theme.spacing.xl,
    marginBottom: theme.spacing.xs,
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.primarySoft,
  },
  receiptIcon: {
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.md,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surface,
  },
  receiptLine: {
    width: theme.spacing.xl,
    height: 2,
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primary,
  },
  receiptLineShort: {
    width: theme.spacing.md,
  },
  manualAction: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.sm,
    borderRadius: theme.radii.md,
  },
  manualActionPressed: {
    backgroundColor: theme.colors.primarySoft,
  },
  manualLabel: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
    textAlign: 'center',
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  viewAll: { minHeight: 48, justifyContent: 'center' },
  recentSection: {
    gap: theme.spacing.md,
  },
  emptyCard: {
    gap: theme.spacing.xs,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  emptyTitle: {
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
});
