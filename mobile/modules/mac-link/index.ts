import { NativeModule, requireNativeModule } from 'expo';

type MacLinkEvents = {
  onConnected: (event: { name: string }) => void;
  onMessage: (event: { text: string }) => void;
  onDisconnected: () => void;
  /** iPhone only: the app is not allowed to use the local network. */
  onBlocked: () => void;
};

declare class MacLinkModule extends NativeModule<MacLinkEvents> {
  readonly deviceName: string;
  start(phoneId: string, phoneName: string, macId: string, key: string): Promise<void>;
  stop(): Promise<void>;
  send(text: string): void;
}

export default requireNativeModule<MacLinkModule>('MacLink');
