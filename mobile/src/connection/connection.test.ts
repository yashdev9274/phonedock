import assert from 'node:assert/strict';
import { test } from 'node:test';

import { explainError, firstDock, searchApps, updateApp, type App } from './messages.ts';
import { readPairingCode } from './pairing.ts';
import { RequestError, Requests } from './requests.ts';

const app = (id: string, name: string): App => ({
  id,
  name,
  iconHash: 'a',
  canQuit: true,
  running: false,
  active: false,
  hidden: false,
  lastUsed: null,
});
const key = 'A'.repeat(43);

test('reads a pairing code', () => {
  assert.deepEqual(
    readPairingCode(`phonedock://pair?v=1&id=0011223344556677&name=yash%E2%80%99s%20Mac%20%26%20co&key=${key}`),
    { ok: true, mac: { id: '0011223344556677', name: 'yash’s Mac & co', key } },
  );
});

test('refuses other codes', () => {
  const refused = [
    'https://example.com',
    'phonedock://pair?',
    `phonedock://pair?id=0011223344556677&key=${key}`,
    'phonedock://pair?v=1&id=0011223344556677&key=short',
    `phonedock://pair?v=1&id=../../etc&key=${key}`,
    `phonedock://pair?v=1&id=0011223344556677&name=%&key=${key}`,
  ];
  for (const text of refused) {
    assert.deepEqual(readPairingCode(text), { ok: false, reason: 'notPhoneDock' }, text);
  }
  assert.deepEqual(readPairingCode(`phonedock://pair?v=2&id=0011223344556677&key=${key}`), {
    ok: false,
    reason: 'otherVersion',
  });
});

test('matches replies to requests in any order', async () => {
  const sent: string[] = [];
  const requests = new Requests((text) => sent.push(text));
  const open = requests.send({ type: 'open', id: 'a' });
  const quit = requests.send({ type: 'quit', id: 'b' });
  assert.deepEqual(sent.map((text) => JSON.parse(text)), [
    { type: 'open', id: 'a', requestId: 1 },
    { type: 'quit', id: 'b', requestId: 2 },
  ]);
  requests.settle({ type: 'result', requestId: 2, ok: false, error: 'stillRunning' });
  requests.settle({ type: 'result', requestId: 1, ok: true, error: null });
  requests.settle({ type: 'result', requestId: 1, ok: true, error: null });
  assert.equal((await open).type, 'result');
  await assert.rejects(quit, (error: RequestError) => error.reason === 'stillRunning');
});

test('fails waiting requests on disconnect and timeout', async () => {
  const requests = new Requests(() => {}, 10);
  const lost = requests.send({ type: 'open', id: 'a' });
  requests.failAll();
  await assert.rejects(lost, (error: RequestError) => error.reason === 'disconnected');
  await assert.rejects(requests.send({ type: 'open', id: 'a' }), (error: RequestError) => error.reason === 'timeout');
});

test('updates one app and searches by name', () => {
  const apps = [app('a', 'Ghostty'), app('b', 'Google Chrome')];
  const updated = updateApp(apps, { id: 'a', running: true, active: true, hidden: false, lastUsed: 5 });
  assert.deepEqual([updated[0].running, updated[0].name, updated[1]], [true, 'Ghostty', apps[1]]);
  assert.deepEqual(searchApps(apps, ' CHR ').map(({ id }) => id), ['b']);
  assert.equal(searchApps(apps, '').length, 2);
});

test('starts the dock with running apps', () => {
  const apps = [
    app('closed', 'Closed'),
    { ...app('old', 'Old'), running: true, lastUsed: 1 },
    { ...app('new', 'New'), running: true, lastUsed: 2 },
    { ...app('front', 'Front'), running: true, active: true },
  ];
  assert.deepEqual(firstDock(apps, 8), ['front', 'new', 'old']);
  assert.deepEqual(firstDock(apps, 1), ['front']);
});

test('explains a refused quit', () => {
  assert.match(explainError('quit', 'TextEdit', 'stillRunning'), /still open/);
});
