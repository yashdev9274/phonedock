import { useEffect } from 'react';
import { AppState as PhoneState } from 'react-native';
import { create } from 'zustand';

import {
  explainError,
  firstDock,
  updateApp,
  type App,
  type AppAction,
  type FromMac,
  type IconSize,
} from '@/connection/messages';
import type { PairedMac } from '@/connection/pairing';
import { RequestError, Requests } from '@/connection/requests';
import MacLink from '../../modules/mac-link';
import { dockWith, type Dock } from './dock';
import { savedIcon, saveIcon } from './icons';
import { loadApps, loadDock, loadMac, phoneId, saveApps, saveDock, saveMac } from './saved';

const ICONS_AT_ONCE = 3;
const FIRST_DOCK_KEYS = 8;

type MacStore = {
  mac: PairedMac | null;
  connected: boolean;
  apps: App[];
  dock: Dock | null;
  icons: Record<string, string>;
  busy: Record<string, AppAction>;
  notice: string | null;
};

const mac = loadMac();

export const useMac = create<MacStore>(() => ({
  mac,
  connected: false,
  apps: mac ? loadApps() : [],
  dock: mac ? loadDock(mac.id) : null,
  icons: {},
  busy: {},
  notice: null,
}));

const requests = new Requests((text) => MacLink.send(text));
const iconQueue: { app: App; size: IconSize }[] = [];
const iconsWanted = new Set<string>();
let iconsLoading = 0;
let listening = false;

export const iconKey = (app: App, size: IconSize) => `${app.id}:${size}:${app.iconHash}`;

export async function pair(next: PairedMac) {
  await saveMac(null);
  await saveMac(next);
  await stopListening();
  useMac.setState({
    mac: next,
    connected: false,
    apps: [],
    dock: loadDock(next.id),
    icons: {},
    busy: {},
    notice: null,
  });
  await listen();
}

export async function unpair() {
  await stopListening();
  await saveMac(null);
  useMac.setState({ mac: null, connected: false, apps: [], dock: null, icons: {}, busy: {}, notice: null });
}

export async function act(action: AppAction, app: App) {
  if (!useMac.getState().connected) {
    useMac.setState({ notice: 'Your Mac is not connected.' });
    return;
  }
  useMac.setState(({ busy }) => ({ busy: { ...busy, [app.id]: action }, notice: null }));
  try {
    await requests.send({ type: action, id: app.id });
  } catch (error) {
    const reason = error instanceof RequestError ? error.reason : 'failed';
    useMac.setState({ notice: explainError(action, app.name, reason) });
  } finally {
    useMac.setState(({ busy }) => {
      const { [app.id]: _done, ...rest } = busy;
      return { busy: rest };
    });
  }
}

export function setDock(dock: Dock) {
  const { mac } = useMac.getState();
  if (!mac) return;
  useMac.setState({ dock });
  saveDock(mac.id, dock);
}

export async function refreshApps() {
  try {
    const reply = await requests.send({ type: 'listApps' });
    if (reply.type !== 'apps') return;
    useMac.setState({ apps: reply.apps });
    saveApps(reply.apps);
    if (!useMac.getState().dock) {
      setDock(dockWith(firstDock(reply.apps, FIRST_DOCK_KEYS)));
    }
  } catch {
    useMac.setState({ notice: 'Could not load the apps on your Mac.' });
  }
}

export function useIcon(app: App, size: IconSize): string | undefined {
  const uri = useMac((state) => state.icons[iconKey(app, size)]);
  const connected = useMac((state) => state.connected);
  useEffect(() => {
    if (!uri) wantIcon(app, size);
  }, [app, size, uri, connected]);
  return uri;
}

function wantIcon(app: App, size: IconSize) {
  const key = iconKey(app, size);
  const saved = savedIcon(app, size);
  if (saved) {
    showIcon(key, saved);
  } else if (useMac.getState().connected && !iconsWanted.has(key)) {
    iconsWanted.add(key);
    iconQueue.push({ app, size });
    void loadNextIcon();
  }
}

async function loadNextIcon() {
  if (iconsLoading >= ICONS_AT_ONCE) return;
  const next = iconQueue.shift();
  if (!next) return;
  const { app, size } = next;
  iconsLoading += 1;
  try {
    const reply = await requests.send({ type: 'getIcon', id: app.id, size });
    if (reply.type === 'icon') showIcon(iconKey(app, size), await saveIcon(app, size, reply.png));
  } catch {
    iconsWanted.delete(iconKey(app, size));
  } finally {
    iconsLoading -= 1;
    void loadNextIcon();
  }
}

function showIcon(key: string, uri: string) {
  useMac.setState(({ icons }) => ({ icons: { ...icons, [key]: uri } }));
}

function receive(message: FromMac) {
  if (message.type === 'state') {
    const { type: _type, ...change } = message;
    useMac.setState(({ apps }) => ({ apps: updateApp(apps, change) }));
  } else {
    requests.settle(message);
  }
}

async function listen() {
  const { mac } = useMac.getState();
  if (!mac || listening) return;
  listening = true;
  await MacLink.start(phoneId(), MacLink.deviceName, mac.id, mac.key);
}

async function stopListening() {
  listening = false;
  await MacLink.stop();
  disconnected();
}

function disconnected() {
  iconQueue.length = 0;
  iconsWanted.clear();
  requests.failAll();
  useMac.setState({ connected: false });
  saveApps(useMac.getState().apps);
}

/** Listens for the Mac only while the app is on screen. */
export function useMacLink() {
  useEffect(() => {
    const subscriptions = [
      MacLink.addListener('onConnected', () => {
        useMac.setState({ connected: true, notice: null });
        void refreshApps();
      }),
      MacLink.addListener('onMessage', ({ text }) => receive(JSON.parse(text))),
      MacLink.addListener('onDisconnected', disconnected),
      MacLink.addListener('onBlocked', () =>
        useMac.setState({
          notice: 'Allow Local Network for Phone Dock in iPhone Settings, so your Mac can connect.',
        }),
      ),
      PhoneState.addEventListener('change', (state) => {
        if (state === 'active') void listen();
        else if (state === 'background') void stopListening();
      }),
    ];
    void listen();
    return () => {
      for (const subscription of subscriptions) subscription.remove();
      void stopListening();
    };
  }, []);
}
