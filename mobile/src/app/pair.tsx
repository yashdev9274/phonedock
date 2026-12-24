import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { readPairingCode, type PairedMac } from '@/connection/pairing';
import { pair } from '@/store/mac';
import { colors, radius, space } from '@/theme';

const PROBLEMS = {
  notPhoneDock: 'That is not a Phone Dock code.',
  otherVersion: 'Your Mac and phone have different versions. Update both, then try again.',
};

/** A code opened from outside the app, such as with the phone's own camera. */
function useOpenedCode(): PairedMac | null {
  const { v, id, name, key } = useLocalSearchParams<Record<'v' | 'id' | 'name' | 'key', string>>();
  if (!key) return null;
  const code = readPairingCode(`phonedock://pair?v=${v}&id=${id}&name=${encodeURIComponent(name ?? '')}&key=${key}`);
  return code.ok ? code.mac : null;
}

export default function Pair() {
  const insets = useSafeAreaInsets();
  const opened = useOpenedCode();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<PairedMac | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mac = scanned ?? opened;

  const read = ({ data }: { data: string }) => {
    const code = readPairingCode(data);
    if (code.ok) setScanned(code.mac);
    setProblem(code.ok ? null : PROBLEMS[code.reason]);
  };

  const confirm = async (next: PairedMac) => {
    if (saving) return;
    setSaving(true);
    try {
      await pair(next);
      router.replace('/');
    } catch {
      setSaving(false);
      setProblem('Could not save the pairing. Try again.');
    }
  };

  const padding = { paddingTop: insets.top + space.page, paddingBottom: insets.bottom + space.page };

  if (mac) {
    return (
      <View style={[styles.screen, styles.centred, padding]}>
        <Text style={styles.title}>Pair with {mac.name}?</Text>
        <Text style={styles.text}>This phone will be able to open and close apps on that Mac.</Text>
        {problem && <Text style={styles.problem}>{problem}</Text>}
        <Button label={saving ? 'Pairing…' : 'Pair'} onPress={() => void confirm(mac)} />
        <Button quiet label="Cancel" onPress={() => router.replace('/')} />
      </View>
    );
  }

  if (!permission?.granted) {
    const blocked = permission && !permission.canAskAgain;
    return (
      <View style={[styles.screen, styles.centred, padding]}>
        <Text style={styles.title}>Scan the code on your Mac</Text>
        <Text style={styles.text}>Phone Dock needs the camera once, to read the pairing code.</Text>
        <Button
          label={blocked ? 'Open phone settings' : 'Allow camera'}
          onPress={() => void (blocked ? Linking.openSettings() : requestPermission())}
        />
        <Button quiet label="Back" onPress={() => router.replace('/')} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, padding]}>
      <Text style={styles.title}>Scan the code on your Mac</Text>
      <Text style={styles.text}>Choose Pair a Phone from the DockHelper menu. Use the same Wi-Fi on both.</Text>
      <View style={styles.camera}>
        <CameraView
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={read}
        />
      </View>
      {problem && <Text style={styles.problem}>{problem}</Text>}
      <Button quiet label="Cancel" onPress={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: space.page, paddingHorizontal: 24 },
  centred: { justifyContent: 'center' },
  title: { color: colors.text, fontSize: 24, fontWeight: '600' },
  text: { color: colors.quiet, fontSize: 15, lineHeight: 21 },
  problem: { color: colors.danger, fontSize: 15 },
  camera: { flex: 1, overflow: 'hidden', borderRadius: radius.key, backgroundColor: colors.key },
});
