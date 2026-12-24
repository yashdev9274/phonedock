import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { App, IconSize } from '@/connection/messages';
import { useIcon } from '@/store/mac';
import { colors } from '@/theme';

type Props = { app: App; size: IconSize; side: number };

export function AppIcon({ app, size, side }: Props) {
  const uri = useIcon(app, size);
  const box = { width: side, height: side };
  if (uri) return <Image source={{ uri }} style={box} contentFit="contain" />;
  return (
    <View style={[styles.placeholder, box, { borderRadius: side / 4 }]}>
      <Text style={[styles.letter, { fontSize: side / 2.5 }]}>{app.name.slice(0, 1)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.keyEdge },
  letter: { color: colors.quiet, fontWeight: '600' },
});
