// Writes vectors.json with Node's own crypto, so the examples do not come from the code they test.
import { createCipheriv, createHash, hkdfSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest();
const key = Buffer.from(Array.from({ length: 32 }, (_, index) => index));
const nonce = (fill) => Buffer.alloc(32, fill).toString('base64');
const macHello = JSON.stringify({ v: 1, id: '00112233aabbccdd', nonce: nonce(1) });
const phoneHello = JSON.stringify({ v: 1, id: 'ddccbbaa33221100', nonce: nonce(2) });
const salt = sha256(Buffer.concat([sha256(macHello), sha256(phoneHello)]));
const counters = {};

const seal = (direction, message) => {
  const plaintext = JSON.stringify(message);
  const directionKey = Buffer.from(hkdfSync('sha256', key, salt, `phonedock/1 ${direction}`, 32));
  const iv = Buffer.alloc(12);
  iv.writeBigUInt64BE(BigInt((counters[direction] ??= 0)), 4);
  counters[direction] += 1;
  const cipher = createCipheriv('chacha20-poly1305', directionKey, iv, { authTagLength: 16 });
  const sealed = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return { direction, plaintext, sealed: sealed.toString('base64') };
};

const vectors = {
  key: key.toString('base64'),
  macHello,
  phoneHello,
  frames: [
    seal('mac-to-phone', { type: 'ready', name: 'yash’s MacBook Air' }),
    seal('phone-to-mac', { type: 'ready', name: 'Pixel 7' }),
    seal('phone-to-mac', { type: 'open', requestId: 1, id: 'com.mitchellh.ghostty' }),
    seal('mac-to-phone', { type: 'result', requestId: 1, ok: true, error: null }),
  ],
};
writeFileSync(new URL('vectors.json', import.meta.url), `${JSON.stringify(vectors, null, 2)}\n`);
