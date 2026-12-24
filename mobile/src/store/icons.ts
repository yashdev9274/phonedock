import { Directory, File, Paths } from 'expo-file-system';

import type { App, IconSize } from '@/connection/messages';

const folder = new Directory(Paths.cache, 'icons');

function iconFile(app: App, size: IconSize) {
  const name = `${app.id}-${size}-${app.iconHash}`.replace(/[^A-Za-z0-9.-]/g, '_');
  return new File(folder, `${name}.png`);
}

export function savedIcon(app: App, size: IconSize): string | null {
  const file = iconFile(app, size);
  return file.exists ? file.uri : null;
}

export async function saveIcon(app: App, size: IconSize, png: string): Promise<string> {
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  const file = iconFile(app, size);
  await file.write(png, { encoding: 'base64' });
  return file.uri;
}
