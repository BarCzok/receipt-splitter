import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { useReceiptAnalysis } from '@/features/receipts/hooks/useReceiptAnalysis';
import { useReceiptPhoto } from '@/features/receipts/hooks/useReceiptPhoto';

function exitScan() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function ScanReceiptScreen() {
  const { uri, busy, error, showSettings, openSettings, pick, previewFailed } = useReceiptPhoto();
  const analysis = useReceiptAnalysis();
  const { height } = useWindowDimensions();

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
        <View style={styles.back}>
          <Button title="Back" variant="secondary" onPress={exitScan} />
        </View>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>Scan receipt</Text>
          <Text style={styles.description}>
            {uri
              ? 'Make sure the entire receipt is visible and easy to read.'
              : 'Take a clear photo of your receipt or choose one from your gallery.'}
          </Text>
        </View>

        {uri ? (
          <View style={[styles.preview, { height: Math.max(240, height * 0.4) }]}>
            <Image
              key={uri}
              source={{ uri }}
              style={styles.image}
              accessible
              accessibilityLabel="Receipt photo"
              contentFit="contain"
              cachePolicy="none"
              allowDownscaling
              enforceEarlyResizing
              onError={previewFailed}
            />
          </View>
        ) : (
          <View style={styles.illustration} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <SymbolView
              name={{ ios: 'doc.viewfinder', android: 'document_scanner' }}
              size={80}
              tintColor={theme.colors.primary}
            />
          </View>
        )}

        <View style={styles.actions}>
          {busy && <Text accessibilityLiveRegion="polite" style={styles.description}>Opening photo…</Text>}
          {error ? <Text accessibilityRole="alert" style={styles.description}>{error}</Text> : null}
          {showSettings && <Button title="Open settings" variant="secondary" onPress={openSettings} />}
          {uri && (
            <>
              <Text style={styles.description}>
                Analyzing sends this photo to an external AI service. Canceling stops waiting only.
              </Text>
              {analysis.error && <Text accessibilityRole="alert" style={styles.description}>{analysis.error}</Text>}
              {analysis.loading ? (
                <>
                  <ActivityIndicator accessibilityLabel="Analyzing receipt" color={theme.colors.primary} />
                  <Button title="Cancel analysis" variant="secondary" onPress={analysis.cancel} />
                </>
              ) : (
                <Button title="Analyze receipt" disabled={busy} onPress={() => analysis.analyze(uri)} />
              )}
            </>
          )}
          <Button
            title="Take photo"
            variant={uri ? 'secondary' : 'primary'}
            disabled={busy || analysis.loading}
            onPress={() => { analysis.clearError(); pick('camera'); }}
          />
          <Button title="Choose from gallery" variant="secondary" disabled={busy || analysis.loading} onPress={() => { analysis.clearError(); pick('gallery'); }} />
          {uri && !analysis.loading && <Button title="Cancel" variant="secondary" onPress={exitScan} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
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
  back: { alignSelf: 'flex-start' },
  intro: { gap: theme.spacing.xs },
  title: { fontSize: theme.fontSizes.title, fontWeight: theme.fontWeights.bold, color: theme.colors.textPrimary },
  description: { fontSize: theme.fontSizes.body, color: theme.colors.textSecondary },
  illustration: {
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.primarySoft,
  },
  preview: { padding: theme.spacing.sm, backgroundColor: theme.colors.surface, borderRadius: theme.radii.xl },
  image: { flex: 1 },
  actions: { gap: theme.spacing.md },
});
