import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius } from '@/theme';

type Props = { label: string; accessibilityLabel?: string; quiet?: boolean; onPress: () => void };

export function Button({ label, accessibilityLabel, quiet, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, quiet && styles.quiet, pressed && styles.pressed]}
    >
      <Text style={[styles.label, quiet && styles.quietLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.control,
    alignItems: 'center',
    backgroundColor: colors.text,
  },
  quiet: { backgroundColor: colors.keyEdge },
  pressed: { opacity: 0.7 },
  label: { color: colors.body, fontSize: 15, fontWeight: '600' },
  quietLabel: { color: colors.text },
});
