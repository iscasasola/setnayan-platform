// Builds auth_mfa_biometric_2026-12-08.html: a script-free drawing (Proposed · Now · Notes), every phone frame
// drawn light AND dark from one template. Run from the repo root:
//   node build-sessions/auth-mfa-biometric-2026-12-08/gen/gen.mjs <lucide-react/dist/esm/icons dir> <out.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , ICONS, OUT] = process.argv;
const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'app.css'), 'utf8');

// ── Real Lucide shapes, inlined (the build uses lucide-react; the drawing must not load a script) ──
const iconCache = new Map();
function icon(name, cls = 'i') {
  if (!iconCache.has(name)) {
    const src = readFileSync(join(ICONS, `${name}.mjs`), 'utf8');
    const body = src.slice(src.indexOf('__iconNode = ['), src.indexOf('];'));
    const parts = [...body.matchAll(/\[\s*"(\w+)",\s*\{([^}]*)\}\s*\]/g)].map(([, tag, attrs]) => {
      const a = [...attrs.matchAll(/(\w+):\s*"([^"]*)"/g)]
        .filter(([, k]) => k !== 'key')
        .map(([, k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<${tag} ${a}/>`;
    });
    iconCache.set(name, parts.join(''));
  }
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${iconCache.get(name)}</svg>`;
}

// ── Small pieces (each names the shipped piece it stands for) ──
const status = () => `<div class="sb"><span>9:41</span><span class="sb-r"><i></i><i></i><i class="bat"></i></span></div>`;
const btn = (label, ic, tone = 'neutral', extra = '') =>
  `<span class="ab ab-${tone} ${extra}">${ic ? icon(ic) : ''}<span>${label}</span></span>`;
const row = ({ ic, title, line, right = '', badge = '', danger = false }) => `
  <div class="row${danger ? ' row-danger' : ''}">
    ${ic ? `<span class="row-lead">${icon(ic)}</span>` : ''}
    <span class="row-txt"><b>${title}</b>${line ? `<small>${line}</small>` : ''}</span>
    ${badge ? `<span class="badge badge-${badge[0]}">${badge[1]}</span>` : ''}
    ${right || icon('chevron-right', 'i chev')}
  </div>`;
const boxes = (digits = '', focus = -1, bad = false) =>
  `<div class="otp${bad ? ' otp-bad' : ''}">${[0, 1, 2, 3, 4, 5]
    .map((i) => `<span class="${i === focus ? 'f' : ''}">${digits[i] ?? ''}</span>`)
    .join('')}</div>`;
const keyboard = () => `<div class="kb"><div class="kb-bar">${'123'.split('').map((d) => `<span>${d}</span>`).join('')}</div>
  <div class="kb-grid">${'123456789'.split('').map((d) => `<span>${d}</span>`).join('')}<span class="kb-e"></span><span>0</span><span class="kb-e">⌫</span></div></div>`;
const qr = () => {
  // A drawn QR-like grid (not a real code): 21 × 21 from a fixed seed.
  let s = 7, cells = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (a, b) => a < 7 && b < 7 && (a === 0 || a === 6 || b === 0 || b === 6 || (a > 1 && a < 5 && b > 1 && b < 5));
    let on = finder(x, y) || finder(20 - x, y) || finder(x, 20 - y);
    if (!on && !(x < 8 && y < 8) && !(x > 12 && y < 8) && !(x < 8 && y > 12)) { s = (s * 9301 + 49297) % 233280; on = s / 233280 > 0.52; }
    if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg class="qr" viewBox="-1 -1 23 23" aria-label="QR code (drawn, not real)"><rect x="-1" y="-1" width="23" height="23" class="qr-bg"/>${cells}</svg>`;
};

// A phone frame, drawn twice (light + dark). fam: ev (events/couple) · sup (supplier) · adm (admin, monochrome).
function phone({ id, fam = 'ev', label, kind, motion, body }) {
  const one = (t) => `<figure class="ph fam-${fam} t-${t}" data-frame="${id}-${t}"><div class="scr">${status()}${body(t)}</div></figure>`;
  return `<section class="pair" id="${id}">
    <header class="pair-h"><span class="pair-n">${id}</span><h3>${label}</h3></header>
    <div class="pair-row">${one('light')}${one('dark')}</div>
    <dl class="pair-notes"><dt>Controls</dt><dd>${kind}</dd><dt>Motion</dt><dd>${motion}</dd></dl>
  </section>`;
}

// Page heads
const masthead = (title, back = true) => `<div class="mast">${back ? `<span class="mast-back">${icon('chevron-left')}</span>` : ''}<h1>${title}</h1></div>`;
const group = (eyebrow, title) => `<div class="grp"><small>${eyebrow}</small><h2>${title}</h2></div>`;
const scrim = () => `<div class="scrim"></div>`;
const sheet = (inner, cls = '') => `<div class="sheet ${cls}"><span class="grab"></span>${inner}</div>`;

// ── The security pane, shared by Now and Proposed ──
const emailTile = `<div class="tile"><div class="tile-row"><span><b>Email</b><small>bea@example.com</small></span></div></div>`;
const pwTile = `<div class="tile"><b>Change password</b><small>Use at least 8 characters.</small>
  <div class="fld"><label>Current password</label><span class="inp">••••••••</span></div>
  <div class="fld"><label>New password</label><span class="inp ph-txt">New password</span></div>
  ${btn('Save password', 'check', 'neutral', 'ab-wide')}</div>`;
const signOutTile = `<div class="tile"><b>Sign out other devices</b><small>Keeps you signed in here.</small>${btn('Sign out other devices', 'log-out', 'neutral', 'ab-wide')}</div>`;

const twoStepOff = `<div class="tile tile-new"><div class="tile-row"><span class="tile-ic">${icon('shield-check')}</span><span><b>Two-step sign-in</b><small>Off · a 6-digit code from an authenticator app</small></span>${btn('Turn on', 'shield-check', 'brand')}</div></div>`;
const quickOff = `<div class="tile tile-new"><div class="tile-row"><span class="tile-ic">${icon('scan-face')}</span><span><b>Quick sign-in</b><small>Off · Face ID on this phone</small></span>${btn('Turn on', 'scan-face')}</div></div>`;
const twoStepOn = `<div class="tile tile-new"><div class="tile-row"><span class="tile-ic ok">${icon('shield-check')}</span><span><b>Two-step sign-in</b><small><em class="okw">On</em> · since 8 Dec</small></span></div>
  <div class="sub-rows">${row({ ic: 'smartphone', title: 'Authenticator', line: 'Setnayan · bea@example.com · added 8 Dec', right: `<span class="tag">Remove</span>` })}
  ${row({ ic: 'key-round', title: 'Backup codes', line: '9 of 10 left', right: `<span class="tag">New codes</span>` })}</div></div>`;
const quickOn = `<div class="tile tile-new"><div class="tile-row"><span class="tile-ic ok">${icon('scan-face')}</span><span><b>Quick sign-in</b><small><em class="okw">On</em> · Face ID</small></span></div>
  <div class="sub-rows">${row({ ic: 'smartphone', title: 'iCloud Keychain', line: 'This iPhone · last used today', right: '<span class="swipe-hint">swipe ←</span>' })}
  ${row({ ic: 'monitor-smartphone', title: 'Google Password Manager', line: 'Added 2 Dec · last used 5 Dec', right: '<span class="swipe-hint">swipe ←</span>' })}
  <div class="add-row">${btn('Add this device', 'scan-face')}</div></div></div>`;

const profileTop = `${masthead('Profile &amp; settings')}<div class="pad">${group('Keeping your account yours', 'Sign-in &amp; security')}`;

// ── The sign-in card (app/login/_components/sign-in-card.tsx) ──
const brandMark = `<div class="wm">SETNAYAN</div>`;
const signInNow = (faceId) => `<div class="si">${brandMark}<h2 class="si-t">Sign in</h2>
  ${faceId ? `<span class="ab ab-brand ab-wide ab-tall">${icon('scan-face')}<span>Sign in with Face ID</span></span>` : ''}
  <span class="ab ab-neutral ab-wide ab-tall"><span class="g">G</span><span>Continue with Google</span></span>
  <span class="ab ab-neutral ab-wide ab-tall"><span class="g"></span><span>Continue with Apple</span></span>
  <div class="use-email">${icon('mail')}<span>Use email</span></div>
  ${faceId ? `<p class="fine">Face ID shows only on a phone or computer that has it.</p>` : ''}</div>`;

// ── Frames ──
const frames = {
  now: [
    phone({ id: 'N1', label: 'Now · Profile › Sign-in &amp; security (the shipped pane)', kind: 'sn-tile ×3 · ActionButton neutral', motion: '—',
      body: () => `${profileTop}${emailTile}${pwTile}${signOutTile}</div>` }),
    phone({ id: 'N2', label: 'Now · the sign-in card', kind: 'Provider buttons · "Use email" fold (UseEmailFold)', motion: '—',
      body: () => `<div class="pad pad-top">${signInNow(false)}</div>` }),
    phone({ id: 'N3', fam: 'adm', label: 'Now · Admin › Accounts › a person › ⋯', kind: 'PersonMore Sheet · ConfirmForm rows', motion: 'Sheet: Move 320 Spring, dim Quick 200',
      body: () => `${masthead('Accounts', false)}<div class="pad dim-list">${row({ ic: 'user-round', title: 'Bea Santos', line: 'Supplier · Bea Florals' })}${row({ ic: 'user-round', title: 'Paolo Reyes', line: 'Host' })}</div>${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Bea Santos</b><small>Supplier · bea@example.com · S89USR-4K7Q9M2XWA</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        ${row({ ic: 'log-out', title: 'Force sign-out', line: 'Every device, now' })}${row({ ic: 'lock', title: 'Suspend', line: 'They can\'t sign in until you lift it' })}${row({ ic: 'triangle-alert', title: 'Delete account', line: 'Two admins', danger: true })}`)}` }),
  ],
  proposed: [
    phone({ id: 'P1', label: 'Profile › Sign-in &amp; security: two new rows (both off)', kind: 'sn-tile · ActionButton: brand "Turn on" (the one main button) · neutral "Turn on"', motion: 'Rows arrive with the page; no new motion',
      body: () => `${profileTop}${emailTile}${twoStepOff}${quickOff}${signOutTile}<p class="cap">Change password sits above, unchanged (folded here to fit).</p></div>` }),
    phone({ id: 'P2', label: 'Enrol: one sheet, phone first (QR for another device)', kind: 'Sheet · ActionButton neutral ×2 · code boxes (one-time-code) · ActionButton brand', motion: 'Sheet rises from "Turn on": Move 320 Spring; scrim Quick 200',
      body: () => `${profileTop}${emailTile}</div>${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Add Setnayan to your authenticator</b><small>Google Authenticator, 1Password or the iPhone's Passwords app.</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        <div class="two">${btn('Open authenticator app', 'smartphone', 'neutral', 'ab-wide')}</div>
        <div class="key"><span><small>Or type this key</small><code>JBSW Y3DP EHPK 3PXP</code></span>${btn('Copy', 'copy', 'neutral')}</div>
        <div class="qr-row">${qr()}<small>On another device? Scan this.</small></div>
        <div class="fld"><label>Enter the 6-digit code</label>${boxes('')}</div>
        <p class="warnline">${icon('triangle-alert')}Your other devices will sign out.</p>
        ${btn('Turn on', 'shield-check', 'brand', 'ab-wide ab-tall ab-dim')}`, 'sheet-tall')}` }),
    phone({ id: 'P2k', label: 'Enrol, keyboard up: the code box scrolls into view, the sheet slims', kind: 'code boxes · numeric keyboard · sends at the 6th digit', motion: 'Sheet follows the keyboard (no extra motion)',
      body: () => `${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Enter the 6-digit code</b><small>From the app you just added Setnayan to.</small></span></div>
        ${boxes('4821', 4)}
        <p class="warnline">${icon('triangle-alert')}Your other devices will sign out.</p>
        ${btn('Turn on', 'shield-check', 'brand', 'ab-wide ab-tall ab-dim')}${keyboard()}`, 'sheet-kb')}` }),
    phone({ id: 'P3', label: 'Backup codes (shown once; only if Supabase recovery codes are on)', kind: 'Sheet · code grid · ActionButton neutral Copy / Download · brand "I saved them"', motion: 'The sheet swaps content in place: Move 320, 8 px travel. Done ✓ pop Quick 200',
      body: () => `${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Save your backup codes</b><small>Each works once if you lose your phone. We show them only now.</small></span></div>
        <div class="codes">${['4k7q-9m2x', 'b3tz-81pe', 'w6rn-q4d2', 'h9cv-7yfa', 'm2pk-3xe8', 'r5jd-6tq1', 'f8ls-2nwb', 'z4ag-9hc7', 'p1ue-5vkr', 'y7xm-8db3'].map((c) => `<code>${c}</code>`).join('')}</div>
        <div class="two">${btn('Copy', 'copy')}${btn('Download', 'download')}</div>
        ${btn('I saved them', 'check', 'brand', 'ab-wide ab-tall')}`)}` }),
    phone({ id: 'P1b', label: 'After: both on (Quick sign-in lists each passkey)', kind: 'sn-tile with sn-row list · swipe left to remove (Undo toast) · Toast', motion: 'Toast from the bottom: Move 320 Spring, out Quick 200',
      body: () => `${profileTop}${twoStepOn}${quickOn}</div><div class="toast">${icon('check')}Two-step sign-in is on.</div>` }),
    phone({ id: 'P4', label: 'Sign-in: the code step, in the same card', kind: 'the sign-in card · code boxes · ActionButton neutral "Use Face ID instead" · text links', motion: 'Card content swaps in place: old out Tap 100, new in Move 320',
      body: () => `<div class="pad pad-top"><div class="si">${brandMark}<h2 class="si-t">Enter your code</h2><p class="si-s">From your authenticator app</p>
        ${boxes('', 0)}${btn('Continue', 'chevron-right', 'brand', 'ab-wide ab-tall ab-dim')}
        ${btn('Use Face ID instead', 'scan-face', 'neutral', 'ab-wide')}
        <div class="links"><span>Use a backup code</span><span>Lost your phone?</span></div></div></div>` }),
    phone({ id: 'P4e', label: 'Sign-in: a wrong code (said in words, never a silent shake only)', kind: 'error banner (hr-si-banner--error) · boxes keep the digits', motion: 'Invalid box shakes once (Tap 100), then stays still',
      body: () => `<div class="pad pad-top"><div class="si">${brandMark}<h2 class="si-t">Enter your code</h2><p class="si-s">From your authenticator app</p>
        <p class="err">${icon('triangle-alert')}That code didn't work. Codes change every 30 seconds. Try the newest one.</p>
        ${boxes('739204', -1, true)}${btn('Continue', 'chevron-right', 'brand', 'ab-wide ab-tall')}
        <div class="links"><span>Use a backup code</span><span>Lost your phone?</span></div></div></div>` }),
    phone({ id: 'P5', label: 'Lost your phone? (backup code, or ask Setnayan)', kind: 'Sheet · form row (.input-field) · ActionButton brand · ActionButton neutral "Message Setnayan" → Talk to Setnayan', motion: 'Sheet rises from the link: Move 320 Spring',
      body: () => `<div class="pad pad-top"><div class="si dimmed">${brandMark}<h2 class="si-t">Enter your code</h2></div></div>${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Lost your phone?</b><small>Two ways back in.</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        <div class="fld"><label>Use a backup code</label><span class="inp ph-txt">xxxx-xxxx</span></div>
        ${btn('Sign in', 'key-round', 'brand', 'ab-wide ab-tall')}
        <hr>
        <p class="body"><b>No backup code?</b> Message us from your account email. We check it's you, then reset it. You'll set it up again.</p>
        ${btn('Message Setnayan', 'life-buoy', 'neutral', 'ab-wide')}`, 'sheet-tall')}` }),
    phone({ id: 'P6', label: 'Sign-in with Face ID on top (only where the device has it)', kind: 'ActionButton brand (the one main button) · passkey autofill on the email box', motion: '—',
      body: () => `<div class="pad pad-top">${signInNow(true)}</div>` }),
    phone({ id: 'P6s', label: "The phone's own passkey sheet (iOS draws this, not us)", kind: 'system UI · not ours to style', motion: 'system',
      body: () => `<div class="pad pad-top"><div class="si dimmed">${signInNow(true)}</div></div><div class="os-sheet"><div class="os-h"><b>Sign in</b><span class="os-x">Cancel</span></div>
        <div class="os-face">${icon('scan-face', 'i os-ic')}</div><p class="os-t">Use your saved passkey for "www.setnayan.com"?</p><p class="os-s">bea@example.com</p><span class="os-btn">Continue</span></div>` }),
    phone({ id: 'P6o', label: 'After a password sign-in, once per device: the offer', kind: 'Sheet · ActionButton brand "Turn on Face ID" · text "Not now"', motion: 'Sheet: Move 320 Spring. Not now = close, remembered on this device',
      body: () => `${masthead('Home', false)}<div class="pad dim-list">${row({ ic: 'calendar', title: 'Bea &amp; Paolo · 14 Feb', line: 'Your event' })}</div>${scrim()}${sheet(`<div class="offer">${icon('scan-face', 'i big')}<b class="sh-t">Sign in faster next time?</b><small>Use Face ID on this phone. No password to type.</small></div>
        ${btn('Turn on Face ID', 'scan-face', 'brand', 'ab-wide ab-tall')}<div class="links one"><span>Not now</span></div>`)}` }),
    phone({ id: 'P7', fam: 'sup', label: 'Supplier: changing where couples pay you asks for the second step', kind: 'Sheet over Getting paid · code boxes · ActionButton neutral "Use Face ID" · brand "Confirm"', motion: 'Sheet rises from Save: Move 320 Spring; the save runs after the code',
      body: () => `${masthead('Getting paid')}<div class="pad dim-list">${row({ ic: 'smartphone', title: 'GCash', line: '0917 ••• 4821' })}${row({ ic: 'wallet', title: 'BPI · savings', line: '•••• 2209' })}</div>${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Confirm it's you</b><small>Money settings need your second step.</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        ${boxes('', 0)}${btn('Confirm', 'shield-check', 'brand', 'ab-wide ab-tall ab-dim')}${btn('Use Face ID', 'scan-face', 'neutral', 'ab-wide')}`)}` }),
    phone({ id: 'P7n', fam: 'sup', label: 'Supplier Settings: the nudge row (until it is on)', kind: 'DatesRow + badge "Set up" (the shipped Getting paid badge shape)', motion: '—',
      body: () => `${masthead('Settings')}<div class="pad">${row({ ic: 'layout-template', title: 'Your page', line: 'Look, link, reviews' })}${row({ ic: 'file-text', title: 'Papers', line: 'Your papers and their dates' })}${row({ ic: 'wallet', title: 'Getting paid', line: 'Couples can see how to pay you' })}
        <div class="row-new">${row({ ic: 'shield-check', title: 'Two-step sign-in', line: 'Protect your payouts · 1 minute', badge: ['wait', 'Set up'] })}</div>
        ${row({ ic: 'user-round', title: 'Account', line: 'Profile · password · delete account' })}</div>` }),
    phone({ id: 'P8', fam: 'adm', label: 'Admin › person ⋯: the Two-step sign-in section and Reset', kind: 'PersonMore Sheet · sn-row · danger row → ConfirmForm', motion: 'as today',
      body: () => `${masthead('Accounts', false)}<div class="pad dim-list">${row({ ic: 'user-round', title: 'Bea Santos', line: 'Supplier · Bea Florals' })}</div>${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Bea Santos</b><small>Supplier · bea@example.com · S89USR-4K7Q9M2XWA</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        <p class="k2">Two-step sign-in</p>${row({ ic: 'shield-check', title: 'On', line: 'Authenticator added 3 Dec · 1 passkey · 9 backup codes', right: '' })}
        ${row({ ic: 'rotate-ccw', title: 'Reset two-step sign-in', line: 'Removes them all and signs out every device', danger: true })}
        <p class="k2">Account</p>${row({ ic: 'log-out', title: 'Force sign-out', line: 'Every device, now' })}${row({ ic: 'lock', title: 'Suspend', line: 'They can\'t sign in until you lift it' })}`)}` }),
    phone({ id: 'P8c', fam: 'adm', label: 'Admin reset: the confirm, with the reason typed', kind: 'ConfirmForm (the irreversible gets one confirm) · form row · ActionButton danger', motion: 'Confirm: Pop Quick 200',
      body: () => `${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Reset Bea's two-step sign-in?</b><small>Bea's authenticator, passkey and backup codes are removed. Every device signs out. Bea sets it up again at the next sign-in. We email Bea.</small></span></div>
        <div class="fld"><label>What did you check?</label><span class="inp">Lost phone · wrote from the account email · name matches the verification ID</span></div>
        <div class="two">${btn('Cancel', 'x')}${btn('Reset', 'rotate-ccw', 'danger')}</div>`)}` }),
    phone({ id: 'P8t', fam: 'adm', label: 'Admin reset of another admin: two admins', kind: 'sn-row · status pill "Waiting for a second admin"', motion: '—',
      body: () => `${scrim()}${sheet(`<div class="sh-h"><span><b class="sh-t">Ana Cruz</b><small>Setnayan team · ana@setnayan.com</small></span>${btn('Close', 'x', 'neutral', 'ab-icon')}</div>
        <p class="k2">Two-step sign-in</p>${row({ ic: 'rotate-ccw', title: 'Reset asked by you · 8 Dec 3:12 pm', line: 'Another admin approves it in Approvals', badge: ['quiet', 'Waiting'], right: '' })}
        <p class="cap">You can't reset your own. An admin's reset takes two admins.</p>`)}` }),
    phone({ id: 'P9', fam: 'adm', label: 'Admin without two-step sign-in: the gate', kind: 'PageMasthead · EmptyState shape (fact + one action)', motion: 'Enter: Move 320, 8 px travel',
      body: () => `${masthead('Admin', false)}<div class="pad"><div class="gate">${icon('shield-check', 'i big')}<b>Set up two-step sign-in</b><p>Admin needs a code from an authenticator app, or Face ID, at each new sign-in.</p>${btn('Set it up', 'shield-check', 'brand', 'ab-wide ab-tall')}</div></div>` }),
  ],
};

const notes = `
<section class="notes">
  <h2>What this drawing extends</h2>
  <ul>
    <li><b>Profile › Sign-in &amp; security</b> (<code>app/dashboard/(account)/profile/page.tsx</code>, <code>securityPane</code>): two tiles added between Email/password and Sign out other devices. Nothing removed.</li>
    <li><b>The sign-in card</b> (<code>app/login/_components/sign-in-card.tsx</code>): a code step in the same card; a Face ID button on top only on devices that have it.</li>
    <li><b>Admin › Accounts › person ⋯</b> (<code>person-more.tsx</code>, <code>users-surface.tsx</code>): a Two-step sign-in section and one danger row. Drawing it extends: <code>prototypes/admin_accounts_insights_2026-11-14_fable.html</code>.</li>
    <li><b>Supplier Settings</b> (<code>settings-view.tsx</code>): one nudge row, the shipped badge shape. Getting paid gets a step-up sheet.</li>
    <li>New: <code>/login/code</code> (the code step when arriving by redirect), and the admin gate page.</li>
  </ul>
  <h2>What it removes</h2>
  <p>Nothing from earlier approvals. No SMS anywhere (locked decision).</p>
  <h2>Rules held</h2>
  <ul>
    <li>One main (accent) button per screen or sheet; every other button is neutral or a text link.</li>
    <li>Families: events terracotta (Profile, sign-in), supplier blue (Getting paid, Settings), admin monochrome (buttons keep their colour). Dark: flat page; the glow sits on the top block only; admin has no glow.</li>
    <li>Every sheet uses the one shared scrim; the page behind is inert.</li>
    <li>Honest states: a wrong code, too many tries and "couldn't check your sign-in" each have their own words. A failed factor read never lets an admin in.</li>
    <li>The phone's own passkey sheet (P6s) is iOS's, not ours; drawn so the flow reads end to end.</li>
    <li>The QR and all codes here are drawn samples, not real secrets.</li>
  </ul>
  <h2>Words</h2>
  <p>"Two-step sign-in" (never 2FA or MFA in the UI) · "Quick sign-in" for the passkey row; the button says what the device has: Face ID · Touch ID · fingerprint · Windows Hello · "Face ID or fingerprint" when unknown · "backup codes" · "Talk to Setnayan" · supplier, never vendor.</p>
</section>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Two-step and Face ID sign-in</title><style>${css}</style></head>
<body class="board">
<input type="radio" name="v" id="v-p" checked><input type="radio" name="v" id="v-n"><input type="radio" name="v" id="v-x">
<div class="wrap">
  <p class="eyebrow">Setnayan · drawing · 8 Dec 2026 · plan only, nothing built</p>
  <h1>Two-step sign-in and Face ID sign-in</h1>
  <p class="lede">For suppliers and Setnayan admins: a code from an authenticator app, and Face ID or a fingerprint for a quick sign-in. Every frame light and dark. Plan: <code>build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md</code>.</p>
  <nav class="switch"><label for="v-p">Proposed</label><label for="v-n">Now</label><label for="v-x">Notes</label></nav>
  <main>
    <div class="v v-p">${frames.proposed.join('')}</div>
    <div class="v v-n">${frames.now.join('')}</div>
    <div class="v v-x">${notes}</div>
  </main>
</div></body></html>`;

writeFileSync(OUT, html);
console.log('wrote', OUT, html.length, 'bytes');
