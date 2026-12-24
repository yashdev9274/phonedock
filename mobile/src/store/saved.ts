import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import type { App } from '@/connection/messages';
import type { PairedMac } from '@/connection/pairing';
import type { Dock } from './dock';

const MAC = 'paired-mac';
const PHONE_ID = 'phone-id';
const appsFile = new File(Paths.document, 'apps.json');
const dockFile = new File(Paths.document, 'dock.json');

export function loadMac(): PairedMac | null {
  const saved = SecureStore.getItem(MAC);
  return saved ? JSON.parse(saved) : null;
}

export async function saveMac(mac: PairedMac | null) {
  if (mac) {
    await SecureStore.setItemAsync(MAC, JSON.stringify(mac));
  } else {
    await SecureStore.deleteItemAsync(MAC);
    if (appsFile.exists) appsFile.delete();
  }
}

export function phoneId(): string {
  const saved = SecureStore.getItem(PHONE_ID);
  if (saved) return saved;
  const id = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  SecureStore.setItem(PHONE_ID, id);
  return id;
}

function load<T>(file: File, otherwise: T): T {
  try {
    return file.exists ? JSON.parse(file.textSync()) : otherwise;
  } catch {
    return otherwise;
  }
}

export const loadApps = () => load<App[]>(appsFile, []);

/** The dock is kept after unpairing, so pairing with the same Mac again brings it back. */
export function loadDock(macId: string): Dock | null {
  const saved = load<{ macId?: string; dock?: Dock }>(dockFile, {});
  return saved.macId === macId ? (saved.dock ?? null) : null;
}

export function saveApps(apps: App[]) {
  appsFile.write(JSON.stringify(apps)).catch(() => {});
}

export function saveDock(macId: string, dock: Dock) {
  dockFile.writeSync(JSON.stringify({ macId, dock }));
}
