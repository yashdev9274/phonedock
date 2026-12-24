import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { KEYS_PER_ROW, visibleRows, type Position } from '@/store/dock';
import { setDock, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';
import { AppPicker } from './AppPicker';
import { DeckKey } from './DeckKey';

export function DeckEditor() {
  const apps = useMac((state) => state.apps);
  const dock = useMac((state) => state.dock);
  const [position, setPosition] = useState<Position | null>(null);

  if (!dock) return <Text style={styles.note}>Connect to your Mac once to set up the dock.</Text>;

  return (
    <View style={styles.editor}>
      <View style={styles.deck}>
        {visibleRows(dock).map((slots, row) => (
          <View key={row} style={styles.row}>
            {slots.map((id, column) => (
              <DeckKey
                key={column}
                preview
                app={apps.find((app) => app.id === id)}
                hint="Changes the app on this key"
                onPress={() => setPosition({ row, column })}
              />
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.note}>Tap a key to choose, change or remove its app.</Text>
      <View style={styles.perRow}>
        <Text style={styles.name}>Keys per row</Text>
        {KEYS_PER_ROW.map((count) => {
          const selected = count === dock.perRow;
          return (
            <Pressable
              key={count}
              accessibilityRole="radio"
              accessibilityLabel={`${count} keys per row`}
              accessibilityState={{ selected }}
              onPress={() => setDock({ ...dock, perRow: count })}
              style={[styles.count, selected && styles.selected]}
            >
              <Text style={[styles.countLabel, selected && styles.selectedLabel]}>{count}</Text>
            </Pressable>
          );
        })}
      </View>
      <AppPicker position={position} onClose={() => setPosition(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { gap: space.gap },
  deck: {
    width: '100%',
    maxWidth: 520,
    aspectRatio: 20 / 9,
    alignSelf: 'center',
    gap: 6,
    padding: 8,
    borderRadius: radius.key,
    borderWidth: 1,
    borderColor: colors.keyEdge,
  },
  row: { flex: 1, flexDirection: 'row', gap: 6 },
  perRow: { flexDirection: 'row', alignItems: 'center', gap: space.small },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '500' },
  note: { color: colors.quiet, fontSize: 14 },
  count: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.key,
  },
  selected: { backgroundColor: colors.text },
  countLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  selectedLabel: { color: colors.body },
});
