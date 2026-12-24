import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clearKey, dockWith, findKey, placeApp, visibleRows } from './dock.ts';

const dock = dockWith(['a', 'b', 'c', 'd', 'e']);

test('fills keys row by row and leaves the rest empty', () => {
  assert.deepEqual(visibleRows(dock), [
    ['a', 'b', 'c', 'd'],
    ['e', null, null, null],
  ]);
  assert.deepEqual(findKey(dock, (slot) => slot === null), { row: 1, column: 1 });
  assert.equal(findKey(dockWith([...'abcdefgh']), (slot) => slot === null), null);
});

test('replaces, swaps and removes apps', () => {
  assert.deepEqual(visibleRows(placeApp(dock, { row: 0, column: 0 }, 'z'))[0], ['z', 'b', 'c', 'd']);
  assert.deepEqual(visibleRows(placeApp(dock, { row: 0, column: 0 }, 'e')), [
    ['e', 'b', 'c', 'd'],
    ['a', null, null, null],
  ]);
  assert.deepEqual(visibleRows(placeApp(dock, { row: 1, column: 3 }, 'a')), [
    [null, 'b', 'c', 'd'],
    ['e', null, null, 'a'],
  ]);
  assert.deepEqual(placeApp(dock, { row: 0, column: 0 }, 'a'), dock);
  assert.deepEqual(visibleRows(clearKey(dock, { row: 0, column: 1 }))[0], ['a', null, 'c', 'd']);
  assert.deepEqual(visibleRows(dock)[0], ['a', 'b', 'c', 'd']);
});

test('fewer keys hide apps and more keys bring them back', () => {
  const narrow = { ...dock, perRow: 3 };
  assert.deepEqual(visibleRows(narrow)[0], ['a', 'b', 'c']);
  assert.equal(findKey(narrow, (slot) => slot === 'd'), null);
  assert.deepEqual(visibleRows({ ...narrow, perRow: 4 }), visibleRows(dock));
});

test('an app hidden by a narrow dock never appears twice', () => {
  const moved = placeApp({ ...dock, perRow: 3 }, { row: 0, column: 0 }, 'd');
  assert.deepEqual(visibleRows({ ...moved, perRow: 4 })[0], ['d', 'b', 'c', 'a']);
});
