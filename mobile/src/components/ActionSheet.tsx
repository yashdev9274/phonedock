import { router } from 'expo-router';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { App, AppAction } from '@/connection/messages';
import { findKey, placeApp } from '@/store/dock';
import { act, setDock, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';

type Props = { app: App | null; onClose: () => void };

export function ActionSheet({ app, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const dock = useMac((state) => state.dock);
  if (!app) return null;

  const canAdd = dock && !findKey(dock, (slot) => slot === app.id);
  const addToDock = () => {
    if (!dock) return;
    onClose();
    const free = findKey(dock, (slot) => slot === null);
    if (free) setDock(placeApp(dock, free, app.id));
    else router.push('/settings');
  };

  const run = (action: AppAction) => {
    onClose();
    void act(action, app);
  };
  const confirmForceQuit = () => {
    onClose();
    Alert.alert(`Force quit ${app.name}?`, 'Any unsaved work in it will be lost.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Force Quit', style: 'destructive', onPress: () => void act('forceQuit', app) },
    ]);
  };

  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['portrait', 'landscape']}
    >
      <Pressable accessibilityLabel="Close menu" style={styles.scrim} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.gap }]}>
        <Text style={styles.title}>{app.name}</Text>
        <Action label={app.running ? 'Bring to Front' : 'Open'} onPress={() => run('open')} />
        {canAdd && <Action label="Put on Dock" onPress={addToDock} />}
        {app.running && !app.hidden && <Action label="Hide" onPress={() => run('hide')} />}
        {app.running && app.canQuit && (
          <>
            <Action label="Quit" onPress={() => run('quit')} />
            <Action danger label="Force Quit…" onPress={confirmForceQuit} />
          </>
        )}
      </View>
    </Modal>
  );
}

type ActionProps = { label: string; danger?: boolean; onPress: () => void };

function Action({ label, danger, onPress }: ActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', inset: 0, backgroundColor: colors.scrim },
  sheet: {
    marginTop: 'auto',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    padding: space.gap,
    borderTopLeftRadius: radius.key,
    borderTopRightRadius: radius.key,
    backgroundColor: colors.key,
  },
  title: { padding: space.gap, color: colors.quiet, fontSize: 14 },
  action: { padding: space.gap, paddingVertical: 14, borderRadius: radius.control },
  pressed: { backgroundColor: colors.keyEdge },
  label: { color: colors.text, fontSize: 17 },
  danger: { color: colors.danger },
});
