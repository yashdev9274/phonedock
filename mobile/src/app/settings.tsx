import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, PermissionsAndroid, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { DeckEditor } from '@/components/DeckEditor';
import { unpair, useMac } from '@/store/mac';
import { colors, radius, space } from '@/theme';
import AutoDock from '../../modules/auto-dock';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const mac = useMac((state) => state.mac);
  const [status, setStatus] = useState(() => AutoDock.getStatus());
  const refresh = useCallback(() => setStatus(AutoDock.getStatus()), []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', refresh);
    return () => subscription.remove();
  }, [refresh]);

  const toggle = async (on: boolean) => {
    await (on ? AutoDock.start() : AutoDock.stop());
    setStatus({ ...AutoDock.getStatus(), running: on });
  };

  const askToNotify = async () => {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    refresh();
  };

  const confirmUnpair = (name: string) =>
    Alert.alert(`Unpair ${name}?`, 'You will need to scan a new code to connect again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unpair', style: 'destructive', onPress: () => void unpair() },
    ]);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + space.gap, paddingBottom: insets.bottom + space.page },
      ]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <Button quiet label="Done" onPress={() => router.replace('/')} />
      </View>
      <Row name={mac?.name ?? 'No Mac paired'} note={mac ? 'Paired Mac' : 'Scan the code on your Mac'}>
        {mac ? (
          <Button quiet label="Unpair" onPress={() => confirmUnpair(mac.name)} />
        ) : (
          <Button label="Scan" onPress={() => router.push('/pair')} />
        )}
      </Row>
      {mac && (
        <>
          <Text style={styles.section}>Dock</Text>
          <DeckEditor />
        </>
      )}
      <Text style={styles.section}>When it appears</Text>
      <Row
        name="Automatic dock"
        note={
          status.running && status.paused
            ? 'Paused from the notification'
            : 'Shows when you turn the phone sideways'
        }
      >
        <Switch
          accessibilityLabel="Automatic dock"
          value={status.running}
          onValueChange={toggle}
          disabled={!status.canOpenOverApps && !status.running}
        />
      </Row>
      <Permission
        name="Display over other apps"
        note="Needed to open the dock on top of another app"
        granted={status.canOpenOverApps}
        onAllow={() => void AutoDock.openOverlaySettings()}
      />
      <Permission
        name="Notifications"
        note="Shows a quiet notification with a Pause button"
        granted={status.canNotify}
        onAllow={() => void askToNotify()}
      />
      <Permission
        name="Unrestricted battery"
        note="Stops Android from closing the dock service"
        granted={status.ignoresBatteryLimits}
        onAllow={() => void AutoDock.requestIgnoreBatteryLimits()}
      />
    </ScrollView>
  );
}

type RowProps = { name: string; note: string; children: React.ReactNode };

function Row({ name, note, children }: RowProps) {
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

type PermissionProps = { name: string; note: string; granted: boolean; onAllow: () => void };

function Permission({ name, note, granted, onAllow }: PermissionProps) {
  return (
    <Row name={name} note={note}>
      {granted ? (
        <Text style={styles.note}>Allowed</Text>
      ) : (
        <Button label="Allow" accessibilityLabel={`Allow ${name}`} onPress={onAllow} />
      )}
    </Row>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.gap, paddingHorizontal: space.page },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 28, fontWeight: '600' },
  section: { color: colors.text, fontSize: 18, fontWeight: '600', marginTop: space.gap },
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
