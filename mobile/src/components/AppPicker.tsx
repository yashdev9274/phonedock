import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchApps, type App } from '@/connection/messages';
import { clearKey, findKey, placeApp, type Position } from '@/store/dock';
import { setDock, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';
import { AppIcon } from './AppIcon';
import { Button } from './Button';

type Props = { position: Position | null; onClose: () => void };

export function AppPicker({ position, onClose }: Props) {
  if (!position) return null;
  return <Picker position={position} onClose={onClose} />;
}

function Picker({ position, onClose }: { position: Position; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const apps = useMac((state) => state.apps);
  const dock = useMac((state) => state.dock);
  const [query, setQuery] = useState('');
  if (!dock) return null;

  const current = apps.find((app) => app.id === dock.rows[position.row][position.column]);
  const choose = (app: App) => {
    setDock(placeApp(dock, position, app.id));
    onClose();
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={[
          styles.page,
          {
            paddingTop: insets.top + space.gap,
            paddingLeft: insets.left + space.page,
            paddingRight: insets.right + space.page,
          },
        ]}
      >
        <View style={styles.header}>
          <Text numberOfLines={1} style={styles.title}>
            {current ? `Change ${current.name}` : 'Choose an app'}
          </Text>
          {current && (
            <Button
              quiet
              label="Remove"
              accessibilityLabel={`Remove ${current.name} from the dock`}
              onPress={() => {
                setDock(clearKey(dock, position));
                onClose();
              }}
            />
          )}
          <Button quiet label="Cancel" onPress={onClose} />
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
        <FlatList
          data={searchApps(apps, query)}
          keyExtractor={(app) => app.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + space.page }}
          renderItem={({ item }) => (
            <Choice
              app={item}
              note={
                item.id === current?.id
                  ? 'On this key'
                  : findKey(dock, (slot) => slot === item.id)
                    ? 'On the dock, will swap'
                    : null
              }
              onPress={() => choose(item)}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>No apps match.</Text>}
        />
      </View>
    </Modal>
  );
}

function Choice({ app, note, onPress }: { app: App; note: string | null; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={note ? `${app.name}, ${note}` : app.name}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      <AppIcon app={app} size={128} side={40} />
      <Text numberOfLines={1} style={styles.name}>
        {app.name}
      </Text>
      {note && <Text style={styles.note}>{note}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: space.gap, backgroundColor: colors.body },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.small },
  title: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '600' },
  search: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.control,
    backgroundColor: colors.key,
    color: colors.text,
    fontSize: 16,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    padding: space.small,
    borderRadius: radius.control,
  },
  pressed: { backgroundColor: colors.key },
  name: { flex: 1, color: colors.text, fontSize: 16 },
  note: { color: colors.quiet, fontSize: 13 },
  empty: { color: colors.quiet, fontSize: 15, textAlign: 'center', padding: 32 },
});
