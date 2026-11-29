// AUR Desk — on-phone database (IndexedDB). The app always reads and writes here first, so it works offline.
// When you sign in to cloud sync, js/sync.js copies every change to your own Firebase database.
const DB_NAME = 'aur-desk';
const DB_VERSION = 3; // v2 adds quotations and invoices ('docs'), v3 adds money in/out ('txns')
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const store of ['clients', 'rates', 'docs', 'txns']) {
          if (!d.objectStoreNames.contains(store)) d.createObjectStore(store, { keyPath: 'id' });
        }
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// Tell the auto-backup and cloud sync when your business data changes (not for app housekeeping).
export const SYNC_KV = ['profiles', 'owner', 'counters', 'profitPlan', 'checklists'];
const changed = (r) => { window.dispatchEvent(new CustomEvent('aurdesk:changed')); return r; };

// cloud sync (js/sync.js) listens here: (store, id, value|null). Set once sync starts.
let syncHook = null;
export function setSyncHook(fn) { syncHook = fn; }
const tell = (store, id, value) => { if (syncHook) try { syncHook(store, id, value); } catch { /* never block a save */ } };

export const db = {
  all: (store) => run(store, 'readonly', (s) => s.getAll()),
  get: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  put(store, value) {
    value._syncAt = Date.now();
    return run(store, 'readwrite', (s) => s.put(value)).then((r) => { tell(store, value.id, value); return changed(r); });
  },
  async del(store, id) {
    const r = await run(store, 'readwrite', (s) => s.delete(id));
    tell(store, id, null);
    return changed(r);
  },
  async clear(store) {
    const ids = (await db.all(store)).map((x) => x.id);
    const r = await run(store, 'readwrite', (s) => s.clear());
    ids.forEach((id) => tell(store, id, null));
    return changed(r);
  },
  getKV: (key) => run('kv', 'readonly', (s) => s.get(key)),
  async setKV(key, value) {
    const r = await run('kv', 'readwrite', (s) => s.put(value, key));
    if (!SYNC_KV.includes(key)) return r;
    tell('kv', key, value);
    return changed(r);
  },

  // writes that came FROM the cloud: saved on the phone, not sent back up
  raw: {
    put: (store, value) => run(store, 'readwrite', (s) => s.put(value)),
    del: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
    setKV: (key, value) => run('kv', 'readwrite', (s) => s.put(value, key)),
  },

  // Erase everything (used by "Forgot PIN").
  async wipe() {
    const d = await open();
    d.close();
    dbPromise = null;
    await new Promise((resolve) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  },
};

// Ask Android not to clear our data when storage runs low.
export function keepDataSafe() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
