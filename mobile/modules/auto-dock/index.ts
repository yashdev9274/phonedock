import { NativeModule, requireOptionalNativeModule } from 'expo';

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

/** Null on iPhone, where an app cannot open itself from the background. */
export default requireOptionalNativeModule<AutoDockModule>('AutoDock');
