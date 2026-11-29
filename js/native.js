// AUR Desk — bridges to Android when the app runs as an installed app (Capacitor).
// In the browser (GitHub Pages) every function falls back to the web way, so one code base serves both.

const Cap = window.Capacitor;
export const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
// vendor/capacitor.js (loaded before the app) adds registerPlugin; never let a missing bridge stop the app
const plugin = (name) => {
  if (!isNative) return null;
  try { return Cap.registerPlugin ? Cap.registerPlugin(name) : (Cap.Plugins && Cap.Plugins[name]) || null; }
  catch { return null; }
};

export const App = plugin('App');
const Filesystem = plugin('Filesystem');
const Share = plugin('Share');
const StatusBar = plugin('StatusBar');
const Browser = plugin('Browser');
const AppLauncher = plugin('AppLauncher');
const Biometric = plugin('NativeBiometric');
const SocialLogin = plugin('SocialLogin');

const REPO = 'withaurventure/aur-desk';

/* ---------- files: share or save ---------- */
function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
async function cacheFile(file) {
  const safe = file.name.replace(/[^\w.\-]+/g, '_');
  const { uri } = await Filesystem.writeFile({ path: safe, data: await toBase64(file), directory: 'CACHE' });
  return uri;
}
const cancelled = (e) => /cancel/i.test((e && (e.message || e.errorMessage)) || '');

/** Opens Android's share sheet with the file (WhatsApp, Gmail, Drive, Files …). Returns 'shared' | 'cancelled'. */
export async function shareFile(file, text, title) {
  const uri = await cacheFile(file);
  try { await Share.share({ title, text, files: [uri], dialogTitle: title }); return 'shared'; }
  catch (e) { if (cancelled(e)) return 'cancelled'; throw e; }
}
/** Saves a copy in the phone's Documents/AUR Desk folder. Returns where it went. */
export async function saveFile(file) {
  const path = `AUR Desk/${file.name.replace(/[^\w.\-]+/g, '_')}`;
  try {
    await Filesystem.writeFile({ path, data: await toBase64(file), directory: 'DOCUMENTS', recursive: true });
    return 'Documents › AUR Desk';
  } catch {
    // some phones block the shared Documents folder: offer the share sheet instead ("Save to Files" / Drive)
    await shareFile(file, '', file.name);
    return null;
  }
}
export async function shareText(text, title) {
  try { await Share.share({ title, text, dialogTitle: title }); return 'shared'; }
  catch (e) { if (cancelled(e)) return 'cancelled'; throw e; }
}

/* ---------- look and feel ---------- */
export async function setBarColor(hex) {
  if (!StatusBar) return;
  const n = parseInt(hex.replace('#', ''), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  try {
    await StatusBar.setBackgroundColor({ color: hex });
    // 'DARK' = light icons for a dark bar; 'LIGHT' = dark icons for a light bar
    await StatusBar.setStyle({ style: lum < 140 ? 'DARK' : 'LIGHT' });
  } catch { /* older phones */ }
}

/* ---------- Android back button ---------- */
export function onBackButton(handler) {
  if (App) App.addListener('backButton', handler);
}
export function exitApp() { if (App) App.minimizeApp().catch(() => App.exitApp()); }

/* ---------- fingerprint ---------- */
export async function bioAvailableNative() {
  try { const r = await Biometric.isAvailable({ useFallback: false }); return !!r.isAvailable; } catch { return false; }
}
export async function bioVerifyNative(reason = 'Unlock AUR Desk') {
  try {
    await Biometric.verifyIdentity({ reason, title: 'AUR Desk', subtitle: reason, negativeButtonText: 'Use password', useFallback: false });
    return true;
  } catch { return false; }
}

/* ---------- Google sign-in for Drive backups ---------- */
let initFor = '';
async function initGoogle(clientId) {
  if (initFor === clientId) return;
  await SocialLogin.initialize({ google: { webClientId: clientId, mode: 'online' } });
  initFor = clientId;
}
const tokenOf = (r) => {
  const a = r && (r.result || r).accessToken;
  return a ? (typeof a === 'string' ? a : a.token) : null;
};
/** interactive: shows Google's account sheet. Otherwise tries quietly and returns null if Google needs a tap. */
export async function googleDriveToken(clientId, scope, interactive) {
  await initGoogle(clientId);
  if (!interactive) {
    try {
      await SocialLogin.refresh({ provider: 'google', options: { scopes: [scope] } });
      const r = await SocialLogin.getAuthorizationCode({ provider: 'google' });
      return r && r.accessToken ? r.accessToken : null;
    } catch { return null; }
  }
  try {
    const r = await SocialLogin.login({ provider: 'google', options: { scopes: [scope], forceRefreshToken: true } });
    const t = tokenOf(r);
    if (!t) throw new Error('denied');
    return t;
  } catch (e) {
    const m = (e && e.message) || '';
    if (/cancel/i.test(m)) throw new Error('cancelled');
    if (/developer console|28444|not set up/i.test(m)) throw new Error('android-client');
    if (/no credentials|no account/i.test(m)) throw new Error('no-google-account');
    throw e instanceof Error && ['denied'].includes(e.message) ? e : new Error(m || 'denied');
  }
}
/** Google ID token for signing in to Firebase (no extra permissions asked) */
export async function googleIdToken(clientId) {
  await initGoogle(clientId);
  try {
    const r = await SocialLogin.login({ provider: 'google', options: {} });
    const res = (r && r.result) || r || {};
    if (!res.idToken) throw new Error('denied');
    return res.idToken;
  } catch (e) {
    const m = (e && e.message) || '';
    if (/cancel/i.test(m)) throw new Error('cancelled');
    if (/developer console|28444|not set up/i.test(m)) throw new Error('android-client');
    if (/no credentials|no account/i.test(m)) throw new Error('no-google-account');
    throw e;
  }
}
export async function googleSignOut() {
  try { await SocialLogin.logout({ provider: 'google' }); } catch { /* not signed in */ }
}

/* ---------- app updates from GitHub releases ---------- */
export async function appVersion() {
  if (!App) return null;
  try { const i = await App.getInfo(); return { name: i.version, build: Number(i.build) || 0 }; } catch { return null; }
}
/** { available, version, url } — newest APK published by the GitHub build */
export async function checkAppUpdate() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  if (!res.ok) throw new Error('offline');
  const rel = await res.json();
  const build = Number(((rel.tag_name || '').match(/(\d+)$/) || [])[1]) || 0;
  const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
  const mine = await appVersion();
  return { available: !!(apk && mine && build > mine.build), version: rel.name || rel.tag_name, url: apk && apk.browser_download_url, notes: rel.body || '' };
}
/** Opens a link in the phone's real browser (Chrome), which handles downloads such as app updates. */
export async function openUrl(url) {
  if (!isNative) { window.open(url, '_blank', 'noopener'); return; }
  try { const r = await AppLauncher.openUrl({ url }); if (r && r.completed === false) throw new Error('not-opened'); return; }
  catch { /* fall back below */ }
  if (Browser) await Browser.open({ url });
}
