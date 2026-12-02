import { Redirect, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { ParticipantForm } from '@/features/receipts/components/ParticipantForm';
import { useReceiptDraftStore } from '@/store/receiptDraftStore';
import type { Participant } from '@/types/receipt';

function returnToManualEntry() {
  if (router.canGoBack()) {
    router.dismissTo('/receipt/manual-entry');
    return;
  }

  router.replace('/receipt/manual-entry');
}

export default function ParticipantsScreen() {
  const hasItems = useReceiptDraftStore((state) => Boolean(state.draft?.items.length));
  const participants = useReceiptDraftStore((state) => state.draft?.participants);
  const addParticipant = useReceiptDraftStore((state) => state.addParticipant);
  const updateParticipant = useReceiptDraftStore((state) => state.updateParticipant);
  const removeParticipant = useReceiptDraftStore((state) => state.removeParticipant);
  const [formSession, setFormSession] = useState<{
    id: number;
    visible: boolean;
    participant: Participant | null;
  }>({ id: 0, visible: false, participant: null });

  useFocusEffect(useCallback(() => {
    if (!hasItems) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToManualEntry();
      return true;
    });
    return () => subscription.remove();
  }, [hasItems]));

  function openForm(participant: Participant | null = null) {
    setFormSession((previous) => ({ id: previous.id + 1, visible: true, participant }));
  }

  if (!hasItems || !participants) return <Redirect href="/receipt/manual-entry" />;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.backAction}>
          <Button title="Back" variant="secondary" onPress={returnToManualEntry} />
        </View>

        <View style={styles.textGroup}>
          <Text accessibilityRole="header" style={styles.title}>{"Who's splitting?"}</Text>
          <Text style={styles.description}>Add everyone who shares this receipt.</Text>
        </View>

        <View style={styles.participantsSection}>
          <Text accessibilityRole="header" style={styles.heading}>Participants ({participants.length})</Text>
          {participants.length === 0 && <Text style={styles.description}>No participants yet.</Text>}
          {participants.map((participant) => (
            <Pressable
              key={participant.id}
              accessibilityRole="button"
              accessibilityLabel={participant.name}
              accessibilityHint="Opens the participant editor."
              onPress={() => openForm(participant)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            >
              <View style={styles.avatar}>
                <Text style={styles.initial}>{Array.from(participant.name)[0]?.toUpperCase()}</Text>
              </View>
              <Text style={styles.name}>{participant.name}</Text>
              <Text style={styles.description}>›</Text>
            </Pressable>
          ))}
          <Button title="Add participant" onPress={() => openForm()} />
        </View>

        <View style={styles.continueAction}>
          <Button
            title="Continue"
            onPress={() => router.navigate('/receipt/assign-items')}
            disabled={participants.length < 2}
          />
        </View>
      </ScrollView>

      <ParticipantForm
        key={formSession.id}
        visible={formSession.visible}
        initialParticipant={formSession.participant}
        onSave={(name) => formSession.participant
          ? updateParticipant(formSession.participant.id, name)
          : addParticipant(name)}
        onDelete={removeParticipant}
        onClose={() => setFormSession((previous) => ({ ...previous, visible: false }))}
      />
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
  participantsSection: {
    gap: theme.spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  cardPressed: {
    backgroundColor: theme.colors.primarySoft,
  },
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
  name: {
    flex: 1,
    fontSize: theme.fontSizes.body,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textPrimary,
  },
  continueAction: {
    marginTop: 'auto',
  },
});
