import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { App } from '@/connection/messages';
import { act, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';
import { AppIcon } from './AppIcon';

type Props = { app: App; onLongPress: (app: App) => void };

export function AppTile({ app, onLongPress }: Props) {
  const connected = useMac((state) => state.connected);
  const busy = useMac((state) => app.id in state.busy);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${app.name}, ${app.running ? 'running' : 'not running'}`}
      accessibilityHint="Opens it on your Mac. Hold for more."
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        void act('open', app);
      }}
      onLongPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onLongPress(app);
      }}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed, !connected && styles.offline]}
    >
      <View style={busy && styles.busy}>
        <AppIcon app={app} size={128} side={56} />
      </View>
      <Text numberOfLines={1} style={styles.name}>
        {app.name}
      </Text>
      <View style={[styles.dot, app.running && styles.running]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    maxWidth: '25%',
    alignItems: 'center',
    gap: 6,
    paddingVertical: space.gap,
    paddingHorizontal: 4,
    borderRadius: radius.card,
  },
  pressed: { backgroundColor: colors.key },
  offline: { opacity: 0.4 },
  busy: { opacity: 0.5 },
  name: { color: colors.text, fontSize: 12 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  running: { backgroundColor: colors.running },
});
