import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionSheet } from '@/components/ActionSheet';
import { AppPicker } from '@/components/AppPicker';
import { DeckKey } from '@/components/DeckKey';
import type { App } from '@/connection/messages';
import { dockWith, visibleRows, type Position } from '@/store/dock';
import { act, useMac } from '@/store/mac';
import { colors, space } from '@/theme';
import AutoDock from '../../modules/auto-dock';

const NO_DOCK = dockWith([]);

export default function Dock() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { mac, connected, apps, dock, notice } = useMac();
  const [selected, setSelected] = useState<App | null>(null);
  const [editing, setEditing] = useState<Position | null>(null);
  const message = notice ?? (!mac ? 'Pair your Mac to use the dock' : !connected ? 'Looking for your Mac…' : null);

  useEffect(() => {
    if (!AutoDock) return;
    const hidden = AutoDock.addListener('onHide', () => router.replace('/'));
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      void AutoDock?.hide();
      return true;
    });
    return () => {
      hidden.remove();
      back.remove();
    };
  }, []);

  return (
    <View
      style={[
        styles.body,
        {
          paddingLeft: Math.max(insets.left, space.gap),
          paddingRight: Math.max(insets.right, space.gap),
        },
      ]}
    >
      {visibleRows(dock ?? NO_DOCK).map((slots, row) => (
        <View key={row} style={styles.row}>
          {slots.map((id, column) => {
            const app = apps.find((other) => other.id === id);
            return (
              <DeckKey
                key={column}
                app={app}
                hint={app ? 'Opens it on your Mac. Hold for more.' : 'Chooses an app for this key'}
                onPress={() => (app ? void act('open', app) : setEditing({ row, column }))}
                onLongPress={app && (() => setSelected(app))}
              />
            );
          })}
        </View>
      ))}
      {message && (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {message}
        </Text>
      )}
      <ActionSheet app={selected} onClose={() => setSelected(null)} />
      <AppPicker position={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: space.gap, paddingVertical: space.gap, backgroundColor: colors.body },
  row: { flex: 1, flexDirection: 'row', gap: space.gap },
  message: { color: colors.quiet, fontSize: 13, textAlign: 'center' },
});
