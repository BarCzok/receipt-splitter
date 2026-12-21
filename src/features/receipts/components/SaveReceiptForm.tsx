import { useEffect, useRef, useState } from 'react';
import {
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

type SaveReceiptFormProps = {
  editing: boolean;
  initialName: string;
  total: string;
  itemCount: number;
  participantCount: number;
  saving: boolean;
  error: string;
  onSave: (name: string) => void;
  onClose: () => boolean;
};

export function SaveReceiptForm({
  editing, initialName, total, itemCount, participantCount, saving, error, onSave, onClose,
}: SaveReceiptFormProps) {
  const title = editing ? 'Save changes' : 'Save receipt';
  const [name, setName] = useState(initialName);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const isClosing = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;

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
  }, []);

  function closeForm() {
    if (saving || isClosing.current || !onClose()) return;

    isClosing.current = true;
    Keyboard.dismiss();
  }

  function submit() {
    if (saving || isClosing.current) return;
    Keyboard.dismiss();
    onSave(name);
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={closeForm}>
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
                <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
                <View style={styles.textGroup}>
                  <Text style={styles.label}>Receipt name</Text>
                  <TextInput
                    accessibilityLabel="Receipt name"
                    placeholder="Untitled receipt"
                    value={name}
                    onChangeText={setName}
                    editable={!saving}
                    style={styles.input}
                  />
                </View>
                <View style={styles.textGroup}>
                  <Text style={styles.label}>Receipt total</Text>
                  <Text style={[styles.heading, styles.total]}>{total}</Text>
                  <Text style={styles.description}>
                    {itemCount} {itemCount === 1 ? 'item' : 'items'} · {participantCount} participants
                  </Text>
                </View>
                {error ? (
                  <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.label}>
                    {error}
                  </Text>
                ) : null}
                <Button title={saving ? 'Saving…' : title} onPress={submit} disabled={saving} />
                <Button title="Cancel" variant="secondary" onPress={closeForm} disabled={saving} />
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
  total: { color: theme.colors.primary },
  description: { fontSize: theme.fontSizes.body, color: theme.colors.textSecondary },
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
