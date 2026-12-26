export const KEYBOARD = { width: 7.35, height: 2.62 };

const UNITS = 14.5;
const GAP = 0.065;
const LETTER = 1;

type Row = { height: number; keys: [label: string, units: number][] };

const letters = (text: string): Row['keys'] => text.split(' ').map((label) => [label, LETTER]);

const ROWS: Row[] = [
  { height: 0.62, keys: [['esc', 1.5], ...letters('F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12'), ['', 1]] },
  { height: 1, keys: [...letters('` 1 2 3 4 5 6 7 8 9 0 - ='), ['delete', 1.5]] },
  { height: 1, keys: [['tab', 1.5], ...letters('Q W E R T Y U I O P [ ] \\')] },
  { height: 1, keys: [['caps', 1.75], ...letters("A S D F G H J K L ; '"), ['return', 1.75]] },
  { height: 1, keys: [['shift', 2.25], ...letters('Z X C V B N M , . /'), ['shift', 2.25]] },
  {
    height: 1,
    keys: [['fn', 1], ['ctrl', 1], ['opt', 1], ['cmd', 1.25], ['', 5], ['cmd', 1.25], ['opt', 1], ['←', 1], ['↓', 1], ['→', 1]],
  },
];

export type KeyboardKey = { x: number; y: number; width: number; height: number; label: string };

/** Every key, placed around the middle of the keyboard. */
export function keyboardKeys(): KeyboardKey[] {
  const unit = KEYBOARD.width / UNITS;
  const rowUnit = KEYBOARD.height / ROWS.reduce((total, row) => total + row.height, 0);
  let top = KEYBOARD.height / 2;
  return ROWS.flatMap(({ height, keys }) => {
    let left = -KEYBOARD.width / 2;
    const rowHeight = height * rowUnit;
    const placed = keys.map(([label, units]) => {
      const width = units * unit;
      const key = { x: left + width / 2, y: top - rowHeight / 2, width: width - GAP, height: rowHeight - GAP, label };
      left += width;
      return key;
    });
    top -= rowHeight;
    return placed;
  });
}
