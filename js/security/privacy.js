// AUR Desk — Settings → Privacy & Security.
// Everything about protecting the app and your data is gathered on this one page.
// Future privacy and security features go here too.
import { db } from '../db.js';
import { esc, icon, pageHeader, toast } from '../ui.js';
import { downloadFile } from '../pdf.js';
import { runLock, lockInfo, LOCK_TYPES, bioAvailable, bioEnabled, enableBio, disableBio } from './lock.js';
import { status as backupStatus, encryptedFileForPhone, explain } from '../backup.js';
import { changeBackupPassword, restoreFromInput } from '../settings.js';

export const AUTO_LOCK = { 0: 'Immediately', 30000: 'After 30 seconds', 60000: 'After 1 minute', 300000: 'After 5 minutes' };
export async function getAutoLockMs() {
  const v = await db.getKV('autoLockMs');
  return v == null ? 60000 : Number(v);
}

export async function renderSecurity(ctx, view) {
  const [info, bioOk, bioOn, autoMs, bk] = await Promise.all([lockInfo(), bioAvailable(), bioEnabled(), getAutoLockMs(), backupStatus()]);
  const lockLabel = info ? `${LOCK_TYPES[info.type].label} · ${info.length} ${info.type === 'digits' ? 'digits' : 'characters'}` : 'Not set';

  view.innerHTML = `
    ${pageHeader('Privacy & Security', 'Lock, fingerprint and a copy of your data')}

    <section class="section">
      <div class="section-head"><h2>App lock</h2></div>
      <div class="card settings-list">
        <button class="set-row" data-change-lock>
          ${icon('lock')}<span class="set-text"><strong>Password</strong><small>${esc(lockLabel)}</small></span>${icon('right', 'row-arrow')}
        </button>
        ${bioOk ? `
        <label class="set-row">
          ${icon('finger')}<span class="set-text"><strong>Unlock with fingerprint</strong><small>Works with any password type</small></span>
          <input type="checkbox" class="switch" id="bio-toggle" ${bioOn ? 'checked' : ''}>
        </label>` : `<div class="set-row muted">${icon('finger')}<span>Fingerprint needs a screen lock on this phone</span></div>`}
        <div class="set-row">
          ${icon('clock')}
          <span class="set-text"><label for="auto-lock"><strong>Lock automatically</strong></label><small>When AUR Desk has been in the background</small></span>
          <select id="auto-lock" class="mini-select">
            ${Object.entries(AUTO_LOCK).map(([ms, l]) => `<option value="${ms}" ${Number(ms) === autoMs ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <button class="set-row" data-lock-now>${icon('lock')}<span class="set-text"><strong>Lock now</strong></span>${icon('right', 'row-arrow')}</button>
      </div>
      <p class="hint">Forgot your app password? The lock screen has "Forgot password?". It erases AUR Desk on this phone; sign in to the cloud afterwards to get everything back.</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>A copy of your data</h2></div>
      <div class="card settings-list">
        <button class="set-row" data-download-copy>
          ${icon('backup')}<span class="set-text"><strong>Download a copy of all my data</strong><small>One encrypted file with every client, document, money entry and price</small></span>${icon('right', 'row-arrow')}
        </button>
        <label class="set-row file-row">
          ${icon('restore')}<span class="set-text"><strong>Restore from a copy</strong><small>Replaces everything with a copy you downloaded</small></span>${icon('right', 'row-arrow')}
          <input type="file" id="restore-file" class="sr-only" accept=".aurdesk,.txt,.json,application/json,text/plain,application/octet-stream">
        </label>
        <button class="set-row" data-backup-pw>
          ${icon('key')}<span class="set-text"><strong>Backup password</strong><small>${bk.hasPassword ? 'Set · every copy is locked with it' : 'Not set yet · needed for a copy'}</small></span>${icon('right', 'row-arrow')}
        </button>
      </div>
      <p class="hint">Cloud sync already saves every change. A downloaded copy is an extra safety net you keep yourself, for example once a month. Without the backup password, a copy can't be opened by anyone, including you.</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>Where your data lives</h2></div>
      <div class="card privacy-facts">
        <p>${icon('check')}<span>Clients, prices, documents and money entries are kept on this phone and in your own cloud (Firebase, Mumbai).</span></p>
        <p>${icon('check')}<span>Only withaurventure@gmail.com can open the cloud copy.</span></p>
        <p>${icon('check')}<span>A downloaded copy is encrypted on the phone with your backup password.</span></p>
        <p>${icon('check')}<span>The app's code on GitHub holds no prices, clients or payment details.</span></p>
      </div>
    </section>
  `;

  view.querySelector('[data-change-lock]').onclick = async () => {
    await runLock(info ? 'change' : 'setup');
    toast('App lock updated');
    ctx.render();
  };
  const bio = view.querySelector('#bio-toggle');
  if (bio) bio.onchange = async () => {
    if (bio.checked) {
      try { await enableBio(); toast('Fingerprint unlock is on'); }
      catch { bio.checked = false; toast('Fingerprint was not set up'); }
    } else { await disableBio(); toast('Fingerprint unlock is off'); }
  };
  view.querySelector('#auto-lock').onchange = async (e) => {
    await db.setKV('autoLockMs', Number(e.target.value));
    await ctx.setAutoLock();
    toast('Locks ' + AUTO_LOCK[e.target.value].toLowerCase());
  };
  view.querySelector('[data-lock-now]').onclick = () => ctx.lockNow();
  view.querySelector('[data-backup-pw]').onclick = async () => { if (await changeBackupPassword(bk.hasPassword)) ctx.render(); };
  view.querySelector('[data-download-copy]').onclick = async (e) => {
    const btn = e.currentTarget;
    if (!(await backupStatus()).hasPassword) {
      toast(explain(new Error('no-password')));
      if (!(await changeBackupPassword(false))) return;
    }
    btn.disabled = true;
    try {
      const where = await downloadFile(await encryptedFileForPhone());
      if (where !== null) toast(typeof where === 'string' ? `Copy saved to ${where}` : 'Copy downloaded');
    } catch (err) { toast(explain(err)); }
    btn.disabled = false;
    ctx.render();
  };
  const fileIn = view.querySelector('#restore-file');
  fileIn.onchange = () => restoreFromInput(ctx, fileIn);
}
