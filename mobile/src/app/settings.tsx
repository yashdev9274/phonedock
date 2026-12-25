import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AutoDockSettings } from '@/components/AutoDockSettings';
import { Button } from '@/components/Button';
import { DeckEditor } from '@/components/DeckEditor';
import { SettingRow } from '@/components/SettingRow';
import { unpair, useMac } from '@/store/mac';
import { colors, space } from '@/theme';
import AutoDock from '../../modules/auto-dock';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const mac = useMac((state) => state.mac);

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
      <SettingRow name={mac?.name ?? 'No Mac paired'} note={mac ? 'Paired Mac' : 'Scan the code on your Mac'}>
        {mac ? (
          <Button quiet label="Unpair" onPress={() => confirmUnpair(mac.name)} />
        ) : (
          <Button label="Scan" onPress={() => router.push('/pair')} />
        )}
      </SettingRow>
      {mac && (
        <>
          <Text style={styles.section}>Dock</Text>
          <DeckEditor />
        </>
      )}
      <Text style={styles.section}>When it appears</Text>
      {AutoDock ? (
        <AutoDockSettings autoDock={AutoDock} />
      ) : (
        <SettingRow
          name="Turn your iPhone sideways"
          note="The dock shows while Phone Dock is open. If the screen does not turn, switch off Portrait Orientation Lock or tap Dock on the main screen."
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.gap, paddingHorizontal: space.page },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 28, fontWeight: '600' },
  section: { color: colors.text, fontSize: 18, fontWeight: '600', marginTop: space.gap },
});
