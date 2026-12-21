import { Redirect, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ItemAssignmentCard } from '@/features/receipts/components/ItemAssignmentCard';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';

const unassignedParticipantIds: readonly string[] = [];

function returnToParticipants() {
  router.dismissTo('/receipt/participants');
}

export default function AssignItemsScreen() {
  const currencyCode = useReceiptDraftStore(state => state.draft?.currencyCode);
  const items = useReceiptDraftStore((state) => state.draft?.items);
  const participants = useReceiptDraftStore((state) => state.draft?.participants);
  const assignments = useReceiptDraftStore((state) => state.draft?.assignments);
  const toggleItemParticipant = useReceiptDraftStore((state) => state.toggleItemParticipant);
  const assignItemToAll = useReceiptDraftStore((state) => state.assignItemToAll);
  const clearItemAssignment = useReceiptDraftStore((state) => state.clearItemAssignment);
  const canAssign = Boolean(items?.length && participants && participants.length >= 2);

  useFocusEffect(useCallback(() => {
    if (!canAssign) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToParticipants();
      return true;
    });
    return () => subscription.remove();
  }, [canAssign]));

  if (!items?.length || !assignments) return <Redirect href="/receipt/manual-entry" />;
  if (!participants || participants.length < 2) return <Redirect href="/receipt/participants" />;

  const assignmentByItem = new Map(assignments.map(({ itemId, participantIds }) => [itemId, participantIds]));
  const assignedCount = items.filter((item) => (assignmentByItem.get(item.id)?.length ?? 0) > 0).length;
  const progress = assignedCount / items.length;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.backAction}>
          <Button title="Back" variant="secondary" onPress={returnToParticipants} />
        </View>

        <View style={styles.textGroup}>
          <Text accessibilityRole="header" style={styles.title}>Who had what?</Text>
          <Text style={styles.description}>Assign each item to the people sharing it.</Text>
        </View>

        <View style={styles.itemsSection}>
          <Text accessibilityRole="header" style={styles.heading}>Assign items</Text>
          <Text style={styles.description}>{assignedCount}/{items.length} assigned</Text>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Receipt assignment progress"
            accessibilityValue={{ min: 0, max: items.length, now: assignedCount }}
            style={styles.progressTrack}
          >
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          {items.map((item) => (
            <ItemAssignmentCard
              key={item.id}
              currencyCode={currencyCode}
              item={item}
              participants={participants}
              participantIds={assignmentByItem.get(item.id) ?? unassignedParticipantIds}
              onToggleParticipant={(participantId) => toggleItemParticipant(item.id, participantId)}
              onSelectAll={() => assignItemToAll(item.id)}
              onClear={() => clearItemAssignment(item.id)}
            />
          ))}
        </View>

        <View style={styles.continueAction}>
          <Button
            title="Continue"
            onPress={() => router.navigate('/receipt/summary')}
            disabled={assignedCount !== items.length}
          />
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
    flexGrow: 1,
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
  progressTrack: {
    height: theme.spacing.sm,
    overflow: 'hidden',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.border,
  },
  progressFill: {
    height: '100%',
    borderRadius: theme.radii.full,
    backgroundColor: theme.colors.primary,
  },
  continueAction: {
    marginTop: 'auto',
  },
});
