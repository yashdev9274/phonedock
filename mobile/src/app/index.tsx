import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet } from '@/components/ActionSheet';
import { AppTile } from '@/components/AppTile';
import { Button } from '@/components/Button';
import { searchApps, type App } from '@/connection/messages';
import { refreshApps, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';

export default function Index() {
  const insets = useSafeAreaInsets();
  const { mac, connected, apps, notice } = useMac();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<App | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  if (!mac) {
    return (
      <View style={[styles.welcome, { paddingBottom: insets.bottom }]}>
        <Text style={styles.title}>Phone Dock</Text>
        <Text style={styles.text}>
          Open DockHelper on your Mac, choose Pair a Phone, then scan the code it shows.
        </Text>
        <Button label="Scan code" onPress={() => router.push('/pair')} />
        <Button quiet label="Settings" onPress={() => router.push('/settings')} />
      </View>
    );
  }

  const refresh = async () => {
    setRefreshing(true);
    await refreshApps();
    setRefreshing(false);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.gap }]}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text numberOfLines={1} style={styles.name}>
            {mac.name}
          </Text>
          <Text style={styles.text}>{connected ? 'Connected' : 'Looking for your Mac…'}</Text>
        </View>
        <Button quiet label="Dock" accessibilityLabel="Show the dock" onPress={() => router.push('/dock')} />
        <Button quiet label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <TextInput
        accessibilityLabel="Search apps"
        placeholder="Search apps"
        placeholderTextColor={colors.quiet}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        style={styles.search}
      />
      {notice && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}
      <FlatList
        data={searchApps(apps, query)}
        keyExtractor={(app) => app.id}
        numColumns={4}
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={connected ? refresh : undefined}
        renderItem={({ item }) => <AppTile app={item} onLongPress={setSelected} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.page }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {query ? 'No apps match.' : 'Your apps appear here once your Mac connects.'}
          </Text>
        }
      />
      <ActionSheet app={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, justifyContent: 'center', gap: space.page, paddingHorizontal: 32 },
  screen: { flex: 1, gap: space.gap, paddingHorizontal: space.gap },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.gap, paddingHorizontal: space.small },
  heading: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 28, fontWeight: '600' },
  name: { color: colors.text, fontSize: 20, fontWeight: '600' },
  text: { color: colors.quiet, fontSize: 15, lineHeight: 21 },
  search: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.control,
    backgroundColor: colors.key,
    color: colors.text,
    fontSize: 16,
  },
  notice: { color: colors.danger, fontSize: 14, paddingHorizontal: space.small },
  empty: { color: colors.quiet, fontSize: 15, textAlign: 'center', padding: 32 },
});
