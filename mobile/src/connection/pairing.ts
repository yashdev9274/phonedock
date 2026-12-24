export const PROTOCOL_VERSION = 1;

export type PairedMac = { id: string; name: string; key: string };
export type PairingCode =
  | { ok: true; mac: PairedMac }
  | { ok: false; reason: 'notPhoneDock' | 'otherVersion' };

const PREFIX = 'phonedock://pair?';

export function readPairingCode(text: string): PairingCode {
  if (!text.startsWith(PREFIX)) return { ok: false, reason: 'notPhoneDock' };
  const fields = new Map<string, string>();
  for (const part of text.slice(PREFIX.length).split('&')) {
    const split = part.indexOf('=');
    try {
      fields.set(part.slice(0, split), decodeURIComponent(part.slice(split + 1)));
    } catch {
      return { ok: false, reason: 'notPhoneDock' };
    }
  }
  const version = fields.get('v') ?? '';
  if (/^\d+$/.test(version) && Number(version) !== PROTOCOL_VERSION) {
    return { ok: false, reason: 'otherVersion' };
  }
  const id = fields.get('id') ?? '';
  const key = fields.get('key') ?? '';
  const name = fields.get('name')?.trim() || 'Mac';
  const valid = version !== '' && /^[0-9a-f]{16}$/.test(id) && /^[A-Za-z0-9_-]{43}$/.test(key);
  return valid ? { ok: true, mac: { id, name, key } } : { ok: false, reason: 'notPhoneDock' };
}
