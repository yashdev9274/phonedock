import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useSidewaysDock } from '@/components/useSidewaysDock';
import { useMacLink } from '@/store/mac';
import { colors } from '@/theme';

export default function RootLayout() {
  useMacLink();
  useSidewaysDock();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.body } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="pair" />
        <Stack.Screen name="settings" />
        <Stack.Screen
          name="dock"
          options={({ route }) => ({
            animation: 'none',
            orientation: isTurned(route.params) ? 'default' : 'landscape',
            statusBarHidden: true,
            navigationBarHidden: true,
            autoHideHomeIndicator: true,
          })}
        />
      </Stack>
    </>
  );
}

/** A dock opened by turning the phone must be free to turn back. */
function isTurned(params: object | undefined) {
  return params !== undefined && 'turned' in params;
}
