// AUR Desk — cloud sync with your own Firebase project.
//
// How it works
// • The phone stays the working copy (IndexedDB), so the app is fast and works offline.
// • Every save/delete is also written to Firestore at users/{your uid}/{store}/{id}.
//   Firestore keeps unsent changes on the phone and sends them when you're back online.
// • Changes made on another device arrive through live listeners and are saved on this phone.
// • Newest change wins (each record carries _syncAt, the time it was saved).
// • Deletes are sent as small "deleted" markers so other devices delete too.
// • Only your Google account can read or write this data (Firestore security rules).
import { db, setSyncHook, SYNC_KV } from './db.js';
import { FIREBASE_CONFIG, CLOUD_EMAIL } from './firebase-config.js';
import { isNative, googleIdToken, googleSignOut } from './native.js';

const STORES = ['clients', 'rates', 'docs', 'txns'];
const ALL = [...STORES, 'kv'];

let F = null;          // the Firebase module, loaded on demand
let app, auth, fs;
let user = null;
let unsubs = [];
const state = { phase: 'off', email: '', lastSynced: null, pending: false, error: '' };

export const cloudConfigured = () => !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
export function syncStatus() { return { ...state, configured: cloudConfigured() }; }
const emit = () => window.dispatchEvent(new CustomEvent('aurdesk:sync', { detail: syncStatus() }));
const set = (patch) => { Object.assign(state, patch); emit(); };

// Firestore can't store undefined; JSON round-trip also drops functions and keeps dates as strings
const clean = (v) => JSON.parse(JSON.stringify(v));
const at = (x) => (x && Number(x._syncAt)) || 0;

async function loadFirebase() {
  if (F) return F;
  F = await import('../vendor/firebase.js');
  app = F.initializeApp(FIREBASE_CONFIG);
  auth = F.initializeAuth(app, {
    persistence: F.indexedDBLocalPersistence,
    popupRedirectResolver: isNative ? undefined : F.browserPopupRedirectResolver,
  });
  fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentSingleTabManager() }) });
  return F;
}

const col = (store) => F.collection(fs, 'users', user.uid, store);
const ref = (store, id) => F.doc(fs, 'users', user.uid, store, String(id));

/* ---------- local → cloud ---------- */
function upload(store, id, value) {
  const t = Date.now();
  if (store === 'kv') markKV(id, t);
  if (!user) return; // not signed in: the first sync after sign-in sends it
  const data = value == null ? { _deleted: true, _syncAt: t }
    : store === 'kv' ? { value: clean(value), _syncAt: t }
    : clean(value);
  F.setDoc(ref(store, id), data).catch((e) => set({ error: e.code || e.message }));
}

// kv values have no room for a timestamp, so their times live in kv 'syncMeta'
async function kvTimes() { return (await db.getKV('syncMeta')) || {}; }
async function markKV(key, t) { const m = await kvTimes(); m[key] = t; await db.raw.setKV('syncMeta', m); }

/* ---------- cloud → local ---------- */
let refreshTimer;
const announce = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => window.dispatchEvent(new CustomEvent('aurdesk:remote')), 250); };

async function applyRemote(store, id, data) {
  if (store === 'kv') {
    if (!SYNC_KV.includes(id)) return false;
    const times = await kvTimes();
    if (at(data) <= (times[id] || 0)) return false;
    if (!data._deleted) await db.raw.setKV(id, data.value);
    times[id] = at(data);
    await db.raw.setKV('syncMeta', times);
    return true;
  }
  const local = await db.get(store, id);
  if (local && at(local) >= at(data)) return false;
  if (data._deleted) { if (local) await db.raw.del(store, id); return !!local; }
  await db.raw.put(store, data);
  return true;
}

/* ---------- first sync after sign-in: merge both sides ---------- */
async function merge() {
  set({ phase: 'syncing' });
  let changedHere = false;
  for (const store of ALL) {
    const snap = await F.getDocs(col(store));
    const remote = new Map(snap.docs.map((d) => [d.id, d.data()]));
    for (const [id, data] of remote) if (await applyRemote(store, id, data)) changedHere = true;
    if (store === 'kv') {
      const times = await kvTimes();
      for (const key of SYNC_KV) {
        const v = await db.getKV(key);
        if (v == null) continue;
        const r = remote.get(key);
        if (!r || (times[key] || 0) > at(r)) upload('kv', key, v);
      }
    } else {
      for (const item of await db.all(store)) {
        const r = remote.get(String(item.id));
        if (!r || at(item) > at(r)) {
          if (!item._syncAt) { item._syncAt = Date.now(); await db.raw.put(store, item); }
          upload(store, item.id, item);
        }
      }
    }
  }
  if (changedHere) announce();
}

function listen() {
  unsubs.forEach((u) => u());
  unsubs = ALL.map((store) => F.onSnapshot(col(store), { includeMetadataChanges: true }, async (snap) => {
    let changedHere = false;
    for (const ch of snap.docChanges()) {
      if (ch.doc.metadata.hasPendingWrites || ch.type === 'removed') continue;
      if (await applyRemote(store, ch.doc.id, ch.doc.data())) changedHere = true;
    }
    if (changedHere) announce();
    const pending = snap.metadata.hasPendingWrites;
    set({ pending, lastSynced: !snap.metadata.fromCache && !pending ? new Date().toISOString() : state.lastSynced, phase: 'on', error: '' });
  }, (e) => set({ phase: 'error', error: e.code || e.message })));
}

/* ---------- start, sign in, sign out ---------- */
export async function startSync() {
  if (!cloudConfigured()) { set({ phase: 'off' }); return; }
  setSyncHook(upload);
  try { await loadFirebase(); } catch (e) { set({ phase: 'error', error: 'load-failed' }); return; }
  F.onAuthStateChanged(auth, async (u) => {
    user = u;
    if (!u) { unsubs.forEach((x) => x()); unsubs = []; set({ phase: 'signed-out', email: '' }); return; }
    set({ phase: 'syncing', email: u.email || '' });
    try { await merge(); listen(); }
    catch (e) { set({ phase: 'error', error: e.code || e.message }); }
  });
}

export async function signIn(webClientId) {
  await loadFirebase();
  let cred;
  if (isNative) {
    if (!webClientId) throw new Error('no-client-id');
    const idToken = await googleIdToken(webClientId);
    cred = await F.signInWithCredential(auth, F.GoogleAuthProvider.credential(idToken));
  } else {
    const p = new F.GoogleAuthProvider();
    p.setCustomParameters({ login_hint: CLOUD_EMAIL, prompt: 'select_account' });
    cred = await F.signInWithPopup(auth, p);
  }
  if (CLOUD_EMAIL && cred.user.email !== CLOUD_EMAIL) {
    await F.signOut(auth);
    throw new Error('wrong-account');
  }
  return cred.user.email;
}

export async function signOutCloud() {
  if (!auth) return;
  await F.signOut(auth);
  if (isNative) await googleSignOut();
}

export async function syncNow() {
  if (!user) throw new Error('signed-out');
  await merge();
}

export function explainSync(err) {
  const m = (err && (err.code || err.message)) || String(err);
  return ({
    'no-client-id': 'Paste your Google Web Client ID first (Settings → Backup → Google Client ID).',
    'wrong-account': `Please sign in with ${CLOUD_EMAIL}.`,
    cancelled: 'Sign-in was closed before finishing.',
    'android-client': 'Google has not approved this app yet. Check the Android client in Google Cloud.',
    'no-google-account': 'Add a Google account to this phone first (Android Settings → Accounts).',
    'auth/popup-closed-by-user': 'Sign-in was closed before finishing.',
    'auth/unauthorized-domain': 'Add withaurventure.github.io to Firebase → Authentication → Settings → Authorized domains.',
    'auth/invalid-credential': 'Firebase did not accept the Google sign-in. Check that Google sign-in is turned on in Firebase.',
    'auth/network-request-failed': "You're offline. Connect and try again.",
    'permission-denied': 'Firebase refused access. Check the Firestore rules.',
  })[m] || 'Something went wrong: ' + m;
}
