import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { App } from '@/connection/messages';
import { useMac } from '@/store/mac';
import { colors, radius } from '@/theme';
import { AppIcon } from './AppIcon';

type Props = {
  app: App | undefined;
  hint: string;
  /** The small copy in settings: always bright, and without running marks. */
  preview?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

export function DeckKey({ app, hint, preview, onPress, onLongPress }: Props) {
  const connected = useMac((state) => state.connected);
  const busy = useMac((state) => app !== undefined && app.id in state.busy);
  const [height, setHeight] = useState(0);
  const live = connected && !preview;
  const label = !app ? 'Empty key' : preview ? app.name : `${app.name}, ${app.running ? 'running' : 'not running'}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onLongPress={
        onLongPress &&
        (() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onLongPress();
        })
      }
      style={({ pressed }) => [
        styles.key,
        preview && styles.preview,
        !app && styles.empty,
        live && app?.active && styles.front,
        busy && styles.busy,
        pressed && styles.pressed,
      ]}
    >
      {!app && <Text style={[styles.plus, preview && styles.smallPlus]}>+</Text>}
      {app && height > 0 && (
        <View style={!live && !preview && styles.offline}>
          <AppIcon app={app} size={preview ? 128 : 384} side={Math.round(height * 0.6)} />
        </View>
      )}
      {app && !preview && <View style={[styles.bar, live && app.running && styles.running]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  key: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.key,
    borderWidth: 1,
    borderColor: 'transparent',
    borderTopColor: colors.keyEdge,
    backgroundColor: colors.key,
  },
  preview: { borderRadius: radius.control },
  empty: { backgroundColor: 'transparent', borderColor: colors.keyEdge },
  front: { borderColor: colors.running, borderTopColor: colors.running },
  busy: { borderColor: colors.quiet, borderTopColor: colors.quiet },
  pressed: { transform: [{ scale: 0.96 }] },
  offline: { opacity: 0.35 },
  plus: { color: colors.quiet, fontSize: 32, fontWeight: '300' },
  smallPlus: { fontSize: 20 },
  bar: { width: 28, height: 4, borderRadius: 2 },
  running: { backgroundColor: colors.running },
});
