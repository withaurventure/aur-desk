// AUR Desk — a downloadable copy of all your data, and restoring from one.
//
// Cloud sync (sync.js) keeps everything in Firebase as you work. This file is the extra safety net:
// Settings → Privacy & Security → "Download a copy of all my data" saves one encrypted file you keep.
// • The copy is encrypted on the phone (AES-256-GCM, key made from your backup password with
//   PBKDF2-SHA-256). Without the password it cannot be read.
// • Older copies made by the Google Drive backup (removed in 1.0.8) still restore the same way.
import { db } from './db.js';

const DATA_STORES = ['clients', 'rates', 'docs', 'txns'];
export const BACKUP_KEYS = ['profiles', 'owner', 'counters', 'profitPlan'];
const ITER = 250000;

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function status() {
  const key = await db.getKV('backupKey');
  return { hasPassword: !!key, setAt: key ? key.setAt : null };
}

/* =================== encryption =================== */
async function deriveKey(password, salt, extractable = false) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt'],
  );
}

// The key is stored on this phone as a non-exportable key, so a copy can be made without typing it.
export async function setPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  await db.setKV('backupKey', { salt: b64(salt), key, setAt: new Date().toISOString() });
}

async function encryptPayload(payload) {
  const k = await db.getKV('backupKey');
  if (!k) throw new Error('no-password');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, enc.encode(JSON.stringify(payload)));
  return {
    app: 'aur-desk', kind: 'backup-encrypted', v: 1, exportedAt: payload.exportedAt,
    kdf: { name: 'PBKDF2-SHA256', iterations: ITER, salt: k.salt }, iv: b64(iv), data: b64(data),
  };
}

export async function decryptFile(file, password) {
  if (file.kind === 'backup') return file; // older, unencrypted backup
  if (file.kind !== 'backup-encrypted') throw new Error('not-backup');
  const key = await deriveKey(password, unb64(file.kdf.salt));
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.data));
    return JSON.parse(dec.decode(plain));
  } catch { throw new Error('wrong-password'); }
}

/* =================== what goes into a backup =================== */
export async function buildPayload() {
  const out = { app: 'aur-desk', kind: 'backup', version: 2, exportedAt: new Date().toISOString() };
  for (const s of DATA_STORES) out[s] = await db.all(s);
  out.kv = Object.fromEntries(await Promise.all(BACKUP_KEYS.map(async (k) => [k, await db.getKV(k)])));
  return out;
}

export async function restorePayload(data) {
  for (const s of DATA_STORES) await db.clear(s);
  for (const s of DATA_STORES) for (const row of data[s] || []) await db.put(s, row);
  for (const k of BACKUP_KEYS) if (data.kv && k in data.kv) await db.setKV(k, data.kv[k]);
  await db.setKV('dirtySince', null);
}

export const summary = (d) => `${(d.clients || []).length} clients, ${(d.docs || []).length} documents, ${(d.txns || []).length} money entries, ${(d.rates || []).length} prices`;

// one encrypted file with everything in AUR Desk
export async function encryptedFileForPhone() {
  const sealed = await encryptPayload(await buildPayload());
  return new File([JSON.stringify(sealed)], `aur-desk-copy-${new Date().toLocaleDateString('en-CA')}.aurdesk.txt`, { type: 'text/plain' });
}


/* =================== messages people can read =================== */
export function explain(err) {
  const m = (err && err.message) || String(err);
  return ({
    'no-password': 'Set a backup password first. It locks the copy so only you can open it.',
    'wrong-password': "That password doesn't open this copy.",
    'not-backup': "That isn't an AUR Desk copy.",
  })[m] || 'Something went wrong: ' + m;
}
