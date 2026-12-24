import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useMacLink } from '@/store/mac';
import { colors } from '@/theme';

export default function RootLayout() {
  useMacLink();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.body } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="pair" />
        <Stack.Screen name="settings" />
        <Stack.Screen
          name="dock"
          options={{
            animation: 'none',
            orientation: 'landscape',
            statusBarHidden: true,
            navigationBarHidden: true,
          }}
        />
      </Stack>
    </>
  );
}
