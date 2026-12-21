import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { RecentReceiptCard } from '@/features/receipts/components/RecentReceiptCard';
import { useReceipts } from '@/features/receipts/hooks/useReceipts';
import { filterReceipts } from '@/features/receipts/utils/filterReceipts';

export default function ReceiptHistoryScreen() {
  const { receipts, retry } = useReceipts();
  const [query, setQuery] = useState('');
  const filtered = Array.isArray(receipts) ? filterReceipts(receipts, query) : [];

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <View style={styles.back}>
          <Button
            title="Back"
            variant="secondary"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
          />
        </View>
        <Text accessibilityRole="header" style={styles.title}>Receipt history</Text>
        <TextInput
          accessibilityLabel="Search receipts"
          placeholder="Search receipts"
          placeholderTextColor={theme.colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
        />
        {receipts === 'loading' ? (
          <Text style={styles.description}>Loading receipts…</Text>
        ) : receipts === 'error' ? (
          <>
            <Text accessibilityRole="alert" style={styles.description}>Couldn't load receipts.</Text>
            <Button title="Try again" variant="secondary" onPress={retry} />
          </>
        ) : (
          <>
            <Text style={styles.description}>{filtered.length} {filtered.length === 1 ? 'receipt' : 'receipts'}</Text>
            <FlatList
              data={filtered}
              keyExtractor={item => item.id}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                <Text style={styles.description}>
                  {receipts.length === 0 ? 'No receipts yet.' : 'No matching receipts.'}
                </Text>
              }
              renderItem={({ item }) => (
                <RecentReceiptCard
                  receipt={item}
                  onPress={() => router.push({ pathname: '/receipt/details/[id]', params: { id: item.id } })}
                />
              )}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  back: { alignSelf: 'flex-start' },
  title: {
    fontSize: theme.fontSizes.title,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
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
  description: { fontSize: theme.fontSizes.body, color: theme.colors.textSecondary },
  list: { gap: theme.spacing.md, paddingBottom: theme.spacing.xl },
});
