import { NativeModule, requireNativeModule } from 'expo';

export type AutoDockStatus = {
  running: boolean;
  paused: boolean;
  canOpenOverApps: boolean;
  canNotify: boolean;
  ignoresBatteryLimits: boolean;
};

declare class AutoDockModule extends NativeModule<{ onHide: () => void }> {
  getStatus(): AutoDockStatus;
  start(): Promise<void>;
  stop(): Promise<void>;
  hide(): Promise<void>;
  openOverlaySettings(): Promise<void>;
  requestIgnoreBatteryLimits(): Promise<void>;
}

export default requireNativeModule<AutoDockModule>('AutoDock');
