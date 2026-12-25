import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, StyleSheet, Switch, Text } from 'react-native';

import { colors } from '@/theme';
import type AutoDock from '../../modules/auto-dock';
import { Button } from './Button';
import { SettingRow } from './SettingRow';

type Props = { autoDock: NonNullable<typeof AutoDock> };

export function AutoDockSettings({ autoDock }: Props) {
  const [status, setStatus] = useState(() => autoDock.getStatus());
  const refresh = useCallback(() => setStatus(autoDock.getStatus()), [autoDock]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', refresh);
    return () => subscription.remove();
  }, [refresh]);

  const toggle = async (on: boolean) => {
    await (on ? autoDock.start() : autoDock.stop());
    setStatus({ ...autoDock.getStatus(), running: on });
  };

  const askToNotify = async () => {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    refresh();
  };

  return (
    <>
      <SettingRow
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
      </SettingRow>
      <Permission
        name="Display over other apps"
        note="Needed to open the dock on top of another app"
        granted={status.canOpenOverApps}
        onAllow={() => void autoDock.openOverlaySettings()}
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
        onAllow={() => void autoDock.requestIgnoreBatteryLimits()}
      />
    </>
  );
}

type PermissionProps = { name: string; note: string; granted: boolean; onAllow: () => void };

function Permission({ name, note, granted, onAllow }: PermissionProps) {
  return (
    <SettingRow name={name} note={note}>
      {granted ? (
        <Text style={styles.allowed}>Allowed</Text>
      ) : (
        <Button label="Allow" accessibilityLabel={`Allow ${name}`} onPress={onAllow} />
      )}
    </SettingRow>
  );
}

const styles = StyleSheet.create({ allowed: { color: colors.quiet, fontSize: 14 } });
