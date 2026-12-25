import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { useWindowDimensions } from 'react-native';

import { useMac } from '@/store/mac';
import AutoDock from '../../modules/auto-dock';

/**
 * Shows the dock while the open app is held sideways, on phones without the automatic dock service.
 * A dock that was closed by hand stays away until the phone has been upright again.
 */
export function useSidewaysDock() {
  const { width, height } = useWindowDimensions();
  const sideways = width > height;
  const path = usePathname();
  const { turned } = useGlobalSearchParams<{ turned?: string }>();
  const paired = useMac((state) => state.mac !== null);

  const turn = useEffectEvent((isSideways: boolean) => {
    if (AutoDock) return;
    if (isSideways && paired && path === '/') {
      router.push({ pathname: '/dock', params: { turned: 'yes' } });
    } else if (!isSideways && path === '/dock' && turned) {
      router.replace('/');
    }
  });
  useEffect(() => turn(sideways), [sideways]);
}
