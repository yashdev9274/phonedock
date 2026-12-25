import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/theme';

type Props = { name: string; note: string; children?: ReactNode };

export function SettingRow({ name, note, children }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.note}>{note}</Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.key,
  },
  label: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 16, fontWeight: '500' },
  note: { color: colors.quiet, fontSize: 14 },
});
