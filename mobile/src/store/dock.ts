export type Slot = string | null;
export type Position = { row: number; column: number };

/** Each row remembers the widest layout, so choosing fewer keys hides apps instead of losing them. */
export type Dock = { perRow: number; rows: Slot[][] };

export const ROWS = 2;
export const KEYS_PER_ROW = [3, 4, 5, 6];
const WIDEST = Math.max(...KEYS_PER_ROW);

export function dockWith(ids: string[], perRow = 4): Dock {
  const row = (index: number) =>
    Array.from({ length: WIDEST }, (_, column) =>
      column < perRow ? (ids[index * perRow + column] ?? null) : null,
    );
  return { perRow, rows: Array.from({ length: ROWS }, (_, index) => row(index)) };
}

export function visibleRows(dock: Dock): Slot[][] {
  return dock.rows.map((row) => row.slice(0, dock.perRow));
}

export function findKey(dock: Dock, matches: (slot: Slot) => boolean): Position | null {
  for (const [row, slots] of visibleRows(dock).entries()) {
    const column = slots.findIndex(matches);
    if (column >= 0) return { row, column };
  }
  return null;
}

/** Puts an app on a key. If the app is already on another key, the two keys swap. */
export function placeApp(dock: Dock, { row, column }: Position, id: string): Dock {
  const replaced = dock.rows[row][column];
  const rows = dock.rows.map((slots) => slots.map((slot) => (slot === id ? replaced : slot)));
  rows[row][column] = id;
  return { ...dock, rows };
}

export function clearKey(dock: Dock, { row, column }: Position): Dock {
  const rows = dock.rows.map((slots) => [...slots]);
  rows[row][column] = null;
  return { ...dock, rows };
}
