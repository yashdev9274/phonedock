import type { Texture } from 'three';

import { LISTED_APPS } from '@/lib/apps';
import { surface, type Icons } from './paint';

/**
 * Phone Dock's real screens, drawn from the values in mobile/src. Sizes are in iPhone points, so keep
 * them the same as the app's styles.
 */
export const SCREEN = { width: 402, height: 874, corner: 62 };
const INSET = { top: 62, side: 62 };
const COLORS = { body: '#0E0F11', key: '#1A1C20', edge: '#2E3138', text: '#F2F3F5', quiet: '#9A9EA6', running: '#E6E8EB' };
const FONT = "-apple-system, 'SF Pro Text', system-ui, sans-serif";
/** Mac icons have a clear margin around them. Ours are cropped, so they are drawn this much smaller. */
const ICON_INSIDE = 206 / 256;

const DOCK = { gap: 12, columns: 4, rows: 2, corner: 24 };
export const DOCK_KEY = {
  width: (SCREEN.height - INSET.side * 2 - DOCK.gap * (DOCK.columns - 1)) / DOCK.columns,
  height: (SCREEN.width - DOCK.gap * 2 - DOCK.gap * (DOCK.rows - 1)) / DOCK.rows,
  corner: DOCK.corner,
};

/** The middle of a key, measured from the middle of the sideways screen. */
export function dockKeyCentre(index: number) {
  const column = index % DOCK.columns;
  const row = Math.floor(index / DOCK.columns);
  return {
    x: (column - (DOCK.columns - 1) / 2) * (DOCK_KEY.width + DOCK.gap),
    y: ((DOCK.rows - 1) / 2 - row) * (DOCK_KEY.height + DOCK.gap),
  };
}

type Pen = CanvasRenderingContext2D;

function box(pen: Pen, x: number, y: number, width: number, height: number, corner: number, fill: string) {
  pen.fillStyle = fill;
  pen.beginPath();
  pen.roundRect(x, y, width, height, corner);
  pen.fill();
}

function label(pen: Pen, text: string, x: number, y: number, size: number, weight: number, fill: string) {
  pen.fillStyle = fill;
  pen.font = `${weight} ${size}px ${FONT}`;
  pen.fillText(text, x, y);
}

/** The app list, as in mobile/src/app/index.tsx. */
export function paintAppList(icons: Icons) {
  const scale = 3;
  const { texture, pen } = surface(SCREEN.width * scale, SCREEN.height * scale);
  pen.scale(scale, scale);
  pen.fillStyle = COLORS.body;
  pen.fillRect(0, 0, SCREEN.width, SCREEN.height);
  pen.textBaseline = 'middle';

  const page = 12;
  const headerTop = INSET.top + 12;
  const button = (text: string, right: number) => {
    pen.font = `600 15px ${FONT}`;
    const width = pen.measureText(text).width + 36;
    box(pen, right - width, headerTop, width, 42, 12, COLORS.edge);
    label(pen, text, right - width + 18, headerTop + 21.5, 15, 600, COLORS.text);
    return right - width;
  };
  label(pen, 'Studio Mac', page + 8, headerTop + 11, 20, 600, COLORS.text);
  label(pen, 'Connected', page + 8, headerTop + 35, 15, 400, COLORS.quiet);
  const settingsLeft = button('Settings', SCREEN.width - page - 8);
  button('Dock', settingsLeft - 12);

  const searchTop = headerTop + 47 + 12;
  box(pen, page, searchTop, SCREEN.width - page * 2, 43, 12, COLORS.key);
  label(pen, 'Search apps', page + 16, searchTop + 22, 16, 400, COLORS.quiet);

  const listTop = searchTop + 43 + 12;
  const tile = { width: (SCREEN.width - page * 2) / 4, height: 112 };
  const side = 56 * ICON_INSIDE;
  pen.textAlign = 'center';
  LISTED_APPS.forEach(({ id, name, running }, index) => {
    const x = page + tile.width * ((index % 4) + 0.5);
    const top = listTop + Math.floor(index / 4) * tile.height + 12;
    pen.drawImage(icons.get(id)!, x - side / 2, top + (56 - side) / 2, side, side);
    label(pen, name, x, top + 56 + 6 + 7.5, 12, 400, COLORS.text);
    if (running) box(pen, x - 2.5, top + 56 + 6 + 15 + 6, 5, 5, 2.5, COLORS.running);
  });

  paintStatusBar(pen);
  box(pen, SCREEN.width / 2 - 70, SCREEN.height - 13, 140, 5, 2.5, COLORS.text);
  texture.needsUpdate = true;
  return texture;
}

/** The iPhone's own time, signal, Wi-Fi and battery. */
function paintStatusBar(pen: Pen) {
  const middle = 33;
  pen.textAlign = 'center';
  label(pen, '9:41', 71, middle, 17, 600, '#ffffff');
  [4, 6.5, 9, 12].forEach((height, index) => box(pen, 303 + index * 5, middle + 6 - height, 3.2, height, 1, '#ffffff'));

  pen.lineCap = 'butt';
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = 2.6;
  for (const radius of [10.5, 6.6]) {
    pen.beginPath();
    pen.arc(337.5, middle + 6, radius, -Math.PI * 0.75, -Math.PI * 0.25);
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(337.5, middle + 6);
  pen.arc(337.5, middle + 6, 3.6, -Math.PI * 0.75, -Math.PI * 0.25);
  pen.fill();

  pen.lineWidth = 1;
  pen.strokeStyle = 'rgb(255 255 255 / 0.4)';
  pen.beginPath();
  pen.roundRect(354.5, middle - 6, 24, 12, 3.8);
  pen.stroke();
  box(pen, 356.5, middle - 4, 20, 8, 2.4, '#ffffff');
  box(pen, 380, middle - 2, 1.5, 4, 1, 'rgb(255 255 255 / 0.4)');
}

export type KeySurface = { texture: Texture; pen: Pen };
const KEY_SCALE = 3;

export const keySurface = (): KeySurface => surface(DOCK_KEY.width * KEY_SCALE, DOCK_KEY.height * KEY_SCALE);

/** One dock key, as in mobile/src/components/DeckKey.tsx. */
export function paintKey({ texture, pen }: KeySurface, icon: HTMLImageElement, running: boolean, front: boolean) {
  const { width, height, corner } = DOCK_KEY;
  pen.setTransform(KEY_SCALE, 0, 0, KEY_SCALE, 0, 0);
  pen.clearRect(0, 0, width, height);
  box(pen, 0, 0, width, height, corner, COLORS.key);

  pen.save();
  pen.beginPath();
  pen.roundRect(0, 0, width, height, corner);
  pen.clip();
  pen.lineWidth = front ? 3 : 2;
  pen.strokeStyle = front ? COLORS.running : COLORS.edge;
  pen.beginPath();
  if (front) {
    pen.roundRect(0, 0, width, height, corner);
  } else {
    pen.arc(corner, corner, corner, Math.PI * 1.25, Math.PI * 1.5);
    pen.arc(width - corner, corner, corner, Math.PI * 1.5, Math.PI * 1.75);
  }
  pen.stroke();
  pen.restore();

  const slot = Math.round(height * 0.6);
  const side = slot * ICON_INSIDE;
  const top = (height - slot - 8 - 4) / 2;
  pen.drawImage(icon, (width - side) / 2, top + (slot - side) / 2, side, side);
  if (running) box(pen, width / 2 - 14, top + slot + 8, 28, 4, 2, COLORS.running);
  texture.needsUpdate = true;
}
