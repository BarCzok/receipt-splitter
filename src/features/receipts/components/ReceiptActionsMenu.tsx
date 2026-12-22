import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/constants/theme';

const destructiveColor = '#A52626';

type ReceiptActionsMenuProps = {
  onShare: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function ReceiptActionsMenu({ onShare, onEdit, onDelete }: ReceiptActionsMenuProps) {
  const shareAfterDismiss = useRef(false);
  const [open, setOpen] = useState(false);
  const confirming = useRef(false);

  function close() {
    confirming.current = false;
    setOpen(false);
  }

  function requestShare() {
    // On iOS wait until the modal releases its native view controller.
    shareAfterDismiss.current = Platform.OS === 'ios';
    close();
    if (!shareAfterDismiss.current) onShare();
  }

  function handleDismiss() {
    if (!shareAfterDismiss.current) return;
    shareAfterDismiss.current = false;
    onShare();
  }

  function confirmDelete() {
    if (confirming.current) return;
    confirming.current = true;
    Alert.alert(
      'Delete receipt?',
      'This receipt and its split will be permanently deleted. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel', onPress: close },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            close();
            onDelete();
          },
        },
      ],
    );
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Receipt actions"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={styles.trigger}
      >
        <SymbolView name={{ ios: 'ellipsis', android: 'more_horiz' }} tintColor={theme.colors.primary} />
      </Pressable>
      <Modal visible={open} transparent onRequestClose={close} onDismiss={handleDismiss}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.overlay}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.position} pointerEvents="box-none">
              <View style={styles.menu}>
                <Pressable accessibilityRole="button" onPress={requestShare} style={styles.action}>
                  <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share' }} size={20} tintColor={theme.colors.primary} />
                  <Text style={[styles.label, styles.primary]}>Share receipt</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    close();
                    onEdit();
                  }}
                  style={styles.action}
                >
                  <SymbolView name={{ ios: 'pencil', android: 'edit' }} size={20} tintColor={theme.colors.primary} />
                  <Text style={[styles.label, styles.primary]}>Edit receipt</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={confirmDelete} style={styles.action}>
                  <SymbolView name={{ ios: 'trash', android: 'delete' }} size={20} tintColor={destructiveColor} />
                  <Text style={styles.label}>Delete receipt</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(25, 35, 29, 0.35)' },
  position: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.lg + 48,
  },
  menu: { borderRadius: theme.radii.lg, backgroundColor: theme.colors.surface },
  primary: { color: theme.colors.primary },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.surface,
  },
  label: { color: destructiveColor, fontSize: theme.fontSizes.body, fontWeight: theme.fontWeights.semibold },
});
