import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Modal, PixelRatio, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { canRenderReceipt, fitsBitmap } from '../utils/receiptShareData';
import { shareReceipt } from '../utils/shareReceipt';
import { shareReceiptImage } from '../utils/shareReceiptImage';
import { ReceiptShareImage, type ShareContent } from './ReceiptShareImage';

type Props = ShareContent & { onClose: () => void };
const tooLarge = 'This receipt is too large to share as an image. You can still share it as text.';

export function ShareReceiptForm({ onClose, ...content }: Props) {
  const [format, setFormat] = useState<'Image' | 'Text'>('Image');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const image = useRef<ComponentRef<typeof View>>(null);
  const locked = useRef(false);
  const capturing = useRef(false);

  function close() {
    if (!locked.current) onClose();
  }

  function fail(message: string) {
    setError(message);
    setBusy(false);
    setSize(null);
    capturing.current = false;
    locked.current = false;
  }

  async function submit() {
    if (locked.current) return;
    locked.current = true;
    setError('');
    if (format === 'Image' && !canRenderReceipt(content.name, content.split)) {
      fail(tooLarge);
      return;
    }
    setBusy(true);
    if (format === 'Text') {
      try {
        await shareReceipt(content.name, content.split);
        onClose();
      } catch {
        fail("Couldn't share receipt. Please try again.");
      }
    }
  }

  useEffect(() => {
    if (!busy || format !== 'Image' || capturing.current) return;
    if (!size) {
      const timeout = setTimeout(() => fail("Couldn't prepare image. Try again or share as text."), 8000);
      return () => clearTimeout(timeout);
    }
    if (!fitsBitmap(size.width, size.height, PixelRatio.get())) {
      fail(tooLarge);
      return;
    }

    // Wait for native text layout and a complete paint after the last size change.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (!image.current) {
          fail("Couldn't prepare image. Try again or share as text.");
          return;
        }
        capturing.current = true;
        shareReceiptImage(image.current).then(onClose, () => {
          fail("Couldn't share image. Try again or share as text.");
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [busy, format, size, onClose]);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.backdrop} edges={['top']}>
          <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
          <SafeAreaView style={styles.sheet} edges={['bottom', 'left', 'right']} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={styles.form}>
              <Text accessibilityRole="header" style={styles.heading}>Share receipt</Text>
              <View style={styles.tabs}>
                {(['Image', 'Text'] as const).map(option => (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: format === option, disabled: busy }}
                    disabled={busy}
                    onPress={() => { setError(''); setFormat(option); }}
                    style={[styles.tab, format === option && styles.selected]}
                  >
                    <Text style={[styles.label, format === option && styles.active]}>{option}</Text>
                  </Pressable>
                ))}
              </View>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Button
                title={busy ? 'Sharing…' : format === 'Image' ? 'Share image' : 'Share text'}
                disabled={busy}
                onPress={submit}
              />
              <Button title="Cancel" variant="secondary" disabled={busy} onPress={close} />
            </ScrollView>
          </SafeAreaView>
          {busy && format === 'Image' && (
            <View
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              collapsable={false}
              style={styles.exportHost}
            >
              <ReceiptShareImage
                {...content}
                imageRef={image}
                onLayout={({ nativeEvent: { layout } }) => setSize(layout)}
              />
            </View>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  exportHost: { position: 'absolute', top: 0, left: 0, opacity: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(25, 35, 29, 0.35)' },
  sheet: {
    maxHeight: '100%',
    borderTopLeftRadius: theme.radii.xl,
    borderTopRightRadius: theme.radii.xl,
    backgroundColor: theme.colors.surface,
  },
  form: { alignSelf: 'center', width: '100%', maxWidth: 560, gap: theme.spacing.md, padding: theme.spacing.xl },
  heading: { color: theme.colors.textPrimary, fontSize: theme.fontSizes.heading, fontWeight: theme.fontWeights.semibold },
  tabs: { flexDirection: 'row', padding: theme.spacing.xs, borderRadius: theme.radii.lg, backgroundColor: theme.colors.primarySoft },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radii.md },
  selected: { backgroundColor: theme.colors.primary },
  label: { fontSize: theme.fontSizes.body, fontWeight: theme.fontWeights.semibold, color: theme.colors.primary },
  active: { color: theme.colors.surface },
  error: { fontSize: theme.fontSizes.body, color: theme.colors.textPrimary },
});
