import { CanvasTexture, SRGBColorSpace } from 'three';

import { DOCK_APPS, iconUrl, LISTED_APPS, type App } from '@/lib/apps';
import type { DockState } from '@/lib/useDock';
import { KEYBOARD, keyboardKeys } from './keyboard';

export type Icons = Map<string, HTMLImageElement>;

export async function loadIcons(): Promise<Icons> {
  const load = async (app: App) => {
    const image = new Image();
    image.src = iconUrl(app);
    await image.decode();
    return [app.id, image] as const;
  };
  const [icons] = await Promise.all([Promise.all(LISTED_APPS.map(load)), document.fonts.ready]);
  return new Map(icons);
}

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, pen: canvas.getContext('2d')! };
}

function family(kind: 'display' | 'sans') {
  return getComputedStyle(document.documentElement).getPropertyValue(`--font-funnel-${kind}`) || 'sans-serif';
}

const SCREEN = { width: 1600, height: 1026 };
const WINDOW = { width: 880, height: 560 };

type Look = { x: number; y: number; paper: string; ink: string; draw: (pen: CanvasRenderingContext2D) => void };

const lines = (...widths: number[]) => (pen: CanvasRenderingContext2D) => {
  pen.globalAlpha *= 0.14;
  widths.forEach((width, index) => {
    pen.beginPath();
    pen.roundRect(44, 116 + index * 62, width, 26, 13);
    pen.fill();
  });
};
const text = (...rows: string[]) => (pen: CanvasRenderingContext2D) => {
  pen.font = `400 34px ${family('sans')}`;
  rows.forEach((row, index) => pen.fillText(row, 44, 142 + index * 56));
};

const LOOKS: Record<string, Look> = {
  ghostty: {
    x: 80,
    y: 130,
    paper: '#1a1d21',
    ink: '#dfe3e6',
    draw: (pen) => {
      pen.font = '400 32px ui-monospace, Menlo, monospace';
      const prompt = '~/studio ';
      const row = (y: number, command: string) => {
        pen.fillStyle = '#7cf2a4';
        pen.fillText(prompt, 44, y);
        pen.fillStyle = '#dfe3e6';
        pen.fillText(command, 44 + pen.measureText(prompt).width, y);
      };
      row(146, 'npm run dev');
      pen.fillText('Ready in 214 ms', 44, 198);
      row(250, '');
      pen.fillRect(44 + pen.measureText(prompt).width, 224, 18, 34);
    },
  },
  chrome: { x: 600, y: 110, paper: '#ffffff', ink: '#15171a', draw: lines(380, 780, 720, 750, 510) },
  slack: {
    x: 330,
    y: 240,
    paper: '#ffffff',
    ink: '#15171a',
    draw: (pen) => {
      pen.fillStyle = '#4a154b';
      pen.beginPath();
      pen.roundRect(0, 80, 230, WINDOW.height - 80, [0, 0, 0, 22]);
      pen.fill();
      pen.fillStyle = '#ffffff';
      pen.font = `500 28px ${family('sans')}`;
      ['# general', '# design', '# releases'].forEach((channel, index) => pen.fillText(channel, 34, 136 + index * 54));
      const post = (y: number, name: string, message: string) => {
        pen.fillStyle = '#15171a';
        pen.font = `600 28px ${family('sans')}`;
        pen.fillText(name, 270, y);
        pen.font = `400 30px ${family('sans')}`;
        pen.fillText(message, 270, y + 42);
      };
      post(136, 'Mira', 'Is the new build up?');
      post(248, 'Theo', 'Two minutes');
      post(360, 'Mira', 'Perfect');
    },
  },
  whatsapp: {
    x: 620,
    y: 220,
    paper: '#efe7dd',
    ink: '#15171a',
    draw: (pen) => {
      pen.font = `400 32px ${family('sans')}`;
      const bubble = (y: number, message: string, mine: boolean) => {
        const width = pen.measureText(message).width + 60;
        const x = mine ? WINDOW.width - 44 - width : 44;
        pen.fillStyle = mine ? '#d9fdd3' : '#ffffff';
        pen.beginPath();
        pen.roundRect(x, y, width, 74, 20);
        pen.fill();
        pen.fillStyle = '#15171a';
        pen.fillText(message, x + 30, y + 48);
      };
      bubble(116, 'Dinner at eight?', false);
      bubble(212, 'See you there', true);
    },
  },
  notes: { x: 150, y: 290, paper: '#fff6d6', ink: '#3d2e00', draw: text('Things to pack', 'Charger, camera, book', 'Call the hotel') },
  music: { x: 480, y: 170, paper: '#3a0f1a', ink: '#ffdce3', draw: text('Side B', 'Third track, 2:14') },
  mail: { x: 230, y: 120, paper: '#ffffff', ink: '#15171a', draw: lines(560, 790, 430, 740, 640) },
  calendar: { x: 540, y: 290, paper: '#ffffff', ink: '#15171a', draw: text('10:30   Design review', '14:00   Dentist') },
};

/** How visible each window is, from 0 to 1. */
export type WindowFade = Map<string, number>;

type Surface = ReturnType<typeof surface>;

export function paintMacScreen({ pen, texture }: Surface, { windows }: DockState, fades: WindowFade) {
  texture.needsUpdate = true;
  pen.fillStyle = '#ff5a1f';
  pen.fillRect(0, 0, SCREEN.width, SCREEN.height);
  for (const [radius, colour] of [
    [900, '#ff6d29'],
    [640, '#ff8a3c'],
    [390, '#ffb547'],
  ] as const) {
    pen.fillStyle = colour;
    pen.beginPath();
    pen.arc(1250, 1120, radius, 0, Math.PI * 2);
    pen.fill();
  }

  const closing = [...fades.keys()].filter((id) => !windows.includes(id));
  for (const id of [...closing, ...windows]) {
    const shown = fades.get(id) ?? 0;
    if (shown > 0) paintWindow(pen, id, shown);
  }

  pen.fillStyle = 'rgb(21 23 26 / 0.36)';
  pen.fillRect(0, 0, SCREEN.width, 58);
  pen.fillStyle = '#ffffff';
  const front = DOCK_APPS.find(({ id }) => id === windows.at(-1))?.name ?? 'Finder';
  pen.font = `600 28px ${family('sans')}`;
  pen.fillText(front, 40, 39);
  const next = 40 + pen.measureText(front).width + 44;
  pen.font = `400 28px ${family('sans')}`;
  ['File', 'Edit', 'View'].forEach((item, index) => pen.fillText(item, next + index * 96, 39));
  paintNotch(pen);
}

function paintWindow(pen: CanvasRenderingContext2D, id: string, shown: number) {
  const { x, y, paper, ink, draw } = LOOKS[id];
  const scale = 0.95 + shown * 0.05;
  pen.save();
  pen.globalAlpha = shown;
  pen.translate(x + WINDOW.width / 2, y + WINDOW.height / 2 + (1 - shown) * 14);
  pen.scale(scale, scale);
  pen.translate(-WINDOW.width / 2, -WINDOW.height / 2);
  pen.save();
  pen.shadowColor = 'rgb(60 15 0 / 0.42)';
  pen.shadowBlur = 60;
  pen.shadowOffsetY = 22;
  pen.fillStyle = paper;
  pen.beginPath();
  pen.roundRect(0, 0, WINDOW.width, WINDOW.height, 22);
  pen.fill();
  pen.restore();

  pen.fillStyle = ink;
  pen.save();
  pen.globalAlpha *= 0.24;
  for (const dot of [34, 66, 98]) {
    pen.beginPath();
    pen.arc(dot, 40, 11, 0, Math.PI * 2);
    pen.fill();
  }
  pen.restore();
  pen.font = `600 30px ${family('sans')}`;
  pen.fillText(DOCK_APPS.find((app) => app.id === id)!.name, 132, 50);
  pen.save();
  draw(pen);
  pen.restore();
  pen.restore();
}

/** The notch hides the middle of the menu bar, as on a real MacBook. */
function paintNotch(pen: CanvasRenderingContext2D) {
  pen.fillStyle = '#050506';
  pen.beginPath();
  pen.roundRect(SCREEN.width / 2 - 95, -20, 190, 66, 14);
  pen.fill();
}

/** A soft diagonal shine, white fading to nothing. */
export function paintShine() {
  const { texture, pen } = surface(512, 256);
  const shine = pen.createLinearGradient(120, 0, 392, 256);
  shine.addColorStop(0, 'rgb(255 255 255 / 0)');
  shine.addColorStop(0.38, 'rgb(255 255 255 / 0.13)');
  shine.addColorStop(0.6, 'rgb(255 255 255 / 0.05)');
  shine.addColorStop(1, 'rgb(255 255 255 / 0)');
  pen.fillStyle = shine;
  pen.fillRect(0, 0, 512, 256);
  return texture;
}

/** The letters on the keyboard, on a clear background. */
export function paintLegends() {
  const scale = 270;
  const { texture, pen } = surface(KEYBOARD.width * scale, KEYBOARD.height * scale);
  pen.fillStyle = '#d9dde1';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (const { x, y, label } of keyboardKeys()) {
    pen.font = `500 ${label.length > 1 ? 24 : 40}px ${family('sans')}`;
    pen.fillText(label, (x + KEYBOARD.width / 2) * scale, (KEYBOARD.height / 2 - y) * scale);
  }
  return texture;
}

export const macSurface = () => surface(SCREEN.width, SCREEN.height);
