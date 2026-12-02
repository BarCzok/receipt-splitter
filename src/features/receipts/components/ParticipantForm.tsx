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
import type { Participant } from '@/types/receipt';

type ParticipantFormProps = {
  visible: boolean;
  initialParticipant: Participant | null;
  onSave: (name: string) => string | null;
  onDelete: (participantId: Participant['id']) => string | null;
  onClose: () => void;
};

export function ParticipantForm({
  visible,
  initialParticipant,
  onSave,
  onDelete,
  onClose,
}: ParticipantFormProps) {
  const [name, setName] = useState(initialParticipant?.name ?? '');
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

  function saveParticipant() {
    if (isClosing.current) return;

    const saveError = onSave(name);
    if (saveError !== null) {
      setError(saveError);
      return;
    }

    closeForm();
  }

  function confirmDeleteParticipant() {
    if (initialParticipant === null || isClosing.current) return;

    Alert.alert('Delete participant?', 'This participant will be removed from the receipt.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete participant',
        style: 'destructive',
        onPress: () => {
          if (isClosing.current) return;

          const deleteError = onDelete(initialParticipant.id);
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
                  {initialParticipant === null ? 'Add participant' : 'Edit participant'}
                </Text>

                <View style={styles.textGroup}>
                  <Text style={styles.label}>Name</Text>
                  <TextInput
                    accessibilityLabel="Name"
                    value={name}
                    onChangeText={setName}
                    style={styles.input}
                  />
                </View>
                {error ? (
                  <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.label}>
                    {error}
                  </Text>
                ) : null}

                <Button title="Save" onPress={saveParticipant} />
                <Button title="Cancel" variant="secondary" onPress={closeForm} />
                {initialParticipant !== null && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={confirmDeleteParticipant}
                    style={({ pressed }) => [styles.deleteAction, pressed && styles.deleteActionPressed]}
                  >
                    <Text style={[styles.label, styles.deleteLabel]}>Delete participant</Text>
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
