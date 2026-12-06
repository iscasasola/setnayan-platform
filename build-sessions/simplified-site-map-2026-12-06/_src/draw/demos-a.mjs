// Demos batch A: the Papic demo. The page with the two codes (/papic/try), its pop-up piece, and the phone leg (/papic/demo/[token]).
// Drawn for the owner's OK with the rulings of 6 Dec: 5 demo credits, every photo straight to the phone, Setnayan keeps nothing.
import { sheet, rows, row, btn, st, slot, toast, ic, pubShell, pubFoot } from '../house-lib.mjs';

// ───────── values read at runtime (never typed) ─────────
const CAP_FROM = 'DEMO_SHOT_CAP in lib/demo-sessions.ts (5 by the owner’s ruling of 6 Dec; 3 in the code today)';
const LEFT_FROM = 'recordDemoShot → remaining: counts down from DEMO_SHOT_CAP, one count shared by both phones';
const CAP = () => slot('5 demo credits', CAP_FROM);
const LEFT = () => slot('n demo credits left', LEFT_FROM);
const TTL = () => slot('20 minutes', 'DEMO_SESSION_TTL_MINUTES in lib/demo-sessions.ts');

// ───────── local pieces (house classes only) ─────────
const main = (word, icon) => btn(word, { rank: 'main', cls: 'web', icon });
const quiet = (word) => `<p class="q">${word}</p>`;
const off = (html) => `<div style="opacity:.6;display:flex;flex-direction:column">${html}</div>`;

// A stand-in QR code. A code stays dark on white in both modes so a phone can read it.
const qr = (seed) => {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const inEye = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  const eye = (x, y) => `<rect x="${x + 1}" y="${y + 1}" width="7" height="7"/><rect x="${x + 2}" y="${y + 2}" width="5" height="5" fill="#fff"/><rect x="${x + 3}" y="${y + 3}" width="3" height="3"/>`;
  let dots = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) if (!inEye(x, y) && rnd() > 0.52) dots += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1"/>`;
  return `<svg viewBox="0 0 23 23" style="width:100%;height:100%" shape-rendering="crispEdges" fill="#2C2A29" aria-hidden="true"><rect width="23" height="23" fill="#fff"/>${eye(0, 0)}${eye(14, 0)}${eye(0, 14)}${dots}</svg>`;
};
const codeBox = (seed, { size = 148, dim = false, lit = false } = {}) =>
  `<div style="position:relative;width:${size}px;height:${size}px;margin:0 auto;border-radius:var(--r-md);overflow:hidden;background:#fff;border:1px solid ${lit ? 'var(--acc)' : 'var(--line)'}${lit ? ';box-shadow:inset 0 0 0 1px var(--acc)' : ''}"><div style="width:100%;height:100%;opacity:${dim ? 0.3 : 1}">${qr(seed)}</div>${dim ? `<div style="position:absolute;inset:0;display:grid;place-items:center;color:#2B744A">${ic('check', 44)}</div>` : ''}</div>`;
const seat = (label, status, tone = '') =>
  `<div style="margin-top:8px;font-weight:600;font-size:14px">${label}</div><div class="q"${tone ? ` style="color:var(--${tone});font-weight:600"` : ''}>${status}</div>`;
// On the page a joined code is never dimmed: the state is said underneath (shipped rule in _papic-scan.tsx).
const pageCode = (label, seed, status, joined) => `<div style="text-align:center">${codeBox(seed, { lit: joined })}${seat(label, status, joined ? 'acc-word' : '')}</div>`;
// In the pop-up a joined code dims under a tick and says "Joined!" (shipped in papic-demo-overlay.tsx).
const popCode = (label, seed, joined) => `<div style="text-align:center">${codeBox(seed, { dim: joined })}${seat(label, joined ? 'Joined!' : 'Waiting for a scan…', joined ? 'ok' : '')}</div>`;
const pair = (a, b) => `<div style="display:flex;justify-content:center;gap:22px">${a}${b}</div>`;

// The five looks that ship (PAPIC_STYLES in lib/papic-photo-styles.ts). Picked on the big screen only.
const LOOKS = ['Orig', 'Retro', 'Mono', 'Cine', 'Lomo'];
const lookRow = (on = 'Orig') =>
  `<div class="chips" style="justify-content:center;flex-wrap:nowrap;gap:6px">${LOOKS.map((l) => `<span class="chip" style="padding:0 10px${l === on ? ';background:var(--ink);color:var(--page);font-weight:600' : ''}">${l}</span>`).join('')}</div>`;
const shot = (who, h = 96) => `<div class="ph photo" style="height:${h}px"><span class="pl">${who}</span></div>`;
const wall = (cols, ...who) => `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px">${who.map((w) => shot(w)).join('')}</div>`;
// In the pop-up the names sit under each photo (shipped figcaption).
const wallCap = (...who) => `<div style="display:grid;grid-template-columns:repeat(${who.length},1fr);gap:8px">${who.map((w) => `<div><div class="ph photo" style="height:84px"></div><div class="q" style="font-size:11px;text-align:center;margin-top:4px">${w}</div></div>`).join('')}</div>`;

// ───────── record 1 · the page (/papic/try) ─────────
const tryTop = (dark) =>
  `<div class="band" style="display:flex;flex-direction:column;gap:8px;border-radius:var(--r-lg);padding:${dark ? '20px' : '8px 0 0'}"><h1 class="hero-n">Try it with whoever is next to you.</h1><p class="q" style="font-size:15px">Two codes, two phones. Scan one each. No app, no sign-up.</p></div>`;
const KEPT_LINE = `<p class="q"><b style="color:var(--ink)">Nothing here is kept.</b> Photos go straight to the phone that took them.</p>`;
const scanBlock = ({ live }) =>
  `<div class="card pad col-g">${
    live
      ? pair(pageCode('You', 7, 'Face added', true), pageCode('A friend', 31, 'Face added', true))
      : pair(pageCode('You', 7, 'Ready to scan', false), pageCode('A friend', 31, 'Ready to scan', false))
  }${lookRow()}<p class="q" style="text-align:center">Clean &amp; true — a touch more pop</p>${
    live
      ? `${wall(4, 'You · A friend', 'A friend', 'You', 'You · A friend')}<p class="q">${LEFT()}</p>`
      : quiet(`These codes are new every time this page loads. They expire in ${TTL()}.`)
  }${KEPT_LINE}</div>`;
const tryPage = (dark, { live = false, overlay = '' } = {}) =>
  pubShell({
    body: [tryTop(dark), scanBlock({ live }), `<p class="q">This is the real thing, in miniature. <u>See what Papic does</u></p>`, pubFoot()].join(''),
    overlay,
  });

// The pop-up piece (PapicDemoOverlay): the same demo on the one floating surface. Centred on desktop, a sheet on a phone.
const popTitle = `<span class="lab" style="display:block;margin-bottom:2px">Papic · live demo</span>Grab a friend and try it live.`;
const popUp = ({ live }) =>
  sheet({
    place: 'cw',
    auto: true,
    title: popTitle,
    body: [
      quiet('Scan one code each. No app, no sign-up, just your phone’s camera.'),
      live ? pair(popCode('You', 7, true), popCode('A friend', 31, true)) : pair(popCode('You', 7, false), popCode('A friend', 31, false)),
      live
        ? `${lookRow()}${wallCap('You · Your friend', 'Your friend', 'You')}<p class="fine">${LEFT()} The style you pick here bakes into their saves.</p>`
        : `<p class="fine">This code refreshes every time you open this demo. It expires in ${TTL()}.</p>`,
    ].join(''),
  });

// ───────── record 2 · the phone leg (/papic/demo/[token]) ─────────
// A link landing: the join-or-accept card. The live demo wears no wordmark and no bottom bar (it is inside the demo, not at a door).
// The top block is the only part that carries the dark glow.
const leg = ({ top, body = '', cta = '', toastHtml = '', over = '' }) =>
  `<div class="col"><div class="band" style="display:flex;flex-direction:column;gap:8px;padding:24px 20px 16px">${top}</div><div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding:4px 20px 12px;overflow:hidden">${body}</div>${cta ? `<div class="cta-bar">${cta}</div>` : ''}${toastHtml}</div>${over}`;
const h1 = (word) => `<h1 style="font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.015em">${word}</h1>`;
const lede = (word) => `<p class="q" style="font-size:15px">${word}</p>`;
const shootTop = (right, line = 'Point it at your friend — the tag happens on its own.') =>
  `<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;min-width:0">${h1('Shoot the moment')}</div>${right}</div>${lede(line)}`;
const cam = (label, h) => `<div class="ph photo" style="flex:none;height:${h}px"><span class="pl">${label}</span></div>`;
const thumb = `<div class="ph photo" style="flex:none;width:44px;height:44px;border-radius:var(--r-sm)"></div>`;
const savedRow = (who = 'You · Your friend') => row({ lead: thumb, t: who, s: 'Orig', e: st('Saved', 'ok') });
const waitRow = () => row({ lead: thumb, t: 'You · Your friend', s: 'Orig', e: st('Saving…', 'q') });
// A save that failed: one plain line and "Try again". Never a silent miss.
const failedRow = () =>
  `<div>${row({ lead: thumb, t: 'You · Your friend', s: 'Orig', e: st('Not saved', 'bad') })}<div style="display:flex;align-items:center;gap:12px;padding:0 14px 12px"><span style="flex:1;font-size:13px;color:var(--danger)">This photo could not be saved to your phone.</span>${btn('Try again', { icon: 'rotate-cw' })}</div></div>`;
const shootBar = main('Take the shot', 'camera');

// The iPhone's own share sheet: a plain system panel, NOT a Setnayan surface. One row matters: "Save Image".
const iosSheet = (dark) => {
  const c = dark
    ? { bg: '#1C1C1E', row: '#2C2C2E', ink: '#FFFFFF', q: '#98989F', line: 'rgb(255 255 255/.14)' }
    : { bg: '#F2F2F7', row: '#FFFFFF', ink: '#111111', q: '#6C6C70', line: 'rgb(0 0 0/.12)' };
  const r = (word, icon, on = false) =>
    `<div style="display:flex;align-items:center;gap:12px;min-height:48px;padding:0 16px;${on ? `font-weight:700;border-radius:12px;box-shadow:inset 0 0 0 2px ${c.ink}` : ''}"><span style="flex:1">${word}</span>${on ? `<span style="font-size:12px;font-weight:500;color:${c.q}">tap once</span>` : ''}${ic(icon, 20)}</div>`;
  const hair = `<div style="height:1px;background:${c.line};margin-left:16px"></div>`;
  return `<div style="position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;justify-content:flex-end;background:rgb(0 0 0/.2)"><div style="align-self:center;margin-bottom:8px"><span class="kt" style="background:${c.bg};color:${c.ink};border-color:${c.line}">The phone’s own share sheet · not Setnayan</span></div><div style="background:${c.bg};color:${c.ink};border-radius:14px 14px 0 0;padding:8px 16px 28px;display:flex;flex-direction:column;gap:12px;font:15px/1.3 system-ui,-apple-system,sans-serif"><div style="width:36px;height:5px;border-radius:9px;background:${c.line};margin:0 auto"></div><div style="display:flex;align-items:center;gap:12px"><div style="flex:none;width:44px;height:44px;border-radius:8px;background:${c.row}"></div><div style="flex:1;min-width:0"><div style="font-weight:600">papic-demo-orig</div><div style="font-size:13px;color:${c.q}">JPEG Image</div></div>${ic('x', 20)}</div><div style="background:${c.row};border-radius:12px">${r('Copy', 'copy')}${hair}${r('Save Image', 'download', true)}${hair}${r('Save to Files', 'folder')}</div></div></div>`;
};

export const screens = [
  // 1 ───────── /papic/try (the same block sits on /papic)
  {
    url: '/papic/try',
    name: 'Try Papic with a friend',
    frames: [
      { label: 'The page today · both phones in', size: 'd1280', fn: (dark) => tryPage(dark, { live: true }) },
      { label: 'The page today · on a phone', size: 'p390', h: 830, fn: (dark) => tryPage(dark) },
      { label: 'The pop-up piece · both phones in (no page opens it today)', size: 'd1280', fn: (dark) => tryPage(dark, { overlay: popUp({ live: true }) }) },
      { label: 'The pop-up piece · on a phone, just opened', size: 'p390', h: 830, fn: (dark) => tryPage(dark, { overlay: popUp({ live: false }) }) },
    ],
    kept: [
      'What this address shows today: the two codes ON the page (PapicScan), with no button and no pop-up. /papic mounts the same block. Owner, 29 Aug: "we do not want the buttons on this page", "QR codes should be ready for scan".',
      'Codes are made new when the block scrolls into view and expire after the time read from DEMO_SESSION_TTL_MINUTES. Under each code: Making a code → Ready to scan → Joined → Face added. On the page a joined code is never dimmed.',
      'The style row (Orig · Retro · Mono · Cine · Lomo, from PAPIC_STYLES) is set on the big screen. It restyles the photos shown here and the files the phones save.',
      'Photos from the phones show here live with who is in them. They pass from phone to screen and are never stored.',
      'Codes that could not be made say so: "The live codes could not be created just now." with "Try again".',
      'The pop-up (PapicDemoOverlay) is the same demo on a floating surface: "Grab a friend and try it live.", codes that dim under a tick with "Joined!", and after the first photo the style row, the photos and the credits line. The code shows the same card on a phone; it is drawn as the house Sheet.',
      'Neither surface has a main button: the codes are the way in.',
    ],
    removed: [
      '"n demo shots left" becomes "n demo credits left" on the page and in the pop-up. The unit is always credits.',
      'The cap is 3 in code today: DEMO_SHOT_CAP, plus two typed 3s in papic-demo-overlay.tsx (useState(3), setRemaining(3)). The ruling is 5, read from DEMO_SHOT_CAP and never typed.',
      '"The photos exist only while this page is open…" becomes "Photos go straight to the phone that took them." Setnayan still keeps nothing.',
      'The closing line loses its "every photo is kept for life" clause in this drawing. The long opening paragraph is cut to its short facts.',
      'The pop-up’s hand-made card and typed colours go: it wears the one Sheet (centred on desktop).',
    ],
    sources: [
      'apps/web/app/(shell)/papic/try/page.tsx',
      'apps/web/app/(shell)/papic/_papic-scan.tsx',
      'apps/web/app/(shell)/papic/page.tsx',
      'apps/web/app/_components/home/papic-demo-overlay.tsx',
      'apps/web/app/_components/home/HomeOverlays.tsx',
      'apps/web/app/_components/marketing/try-the-demo-button.tsx',
      'apps/web/app/_components/marketing/demo-overlay-host.tsx',
      'apps/web/lib/demo-overlay-bus.ts',
      'apps/web/lib/studio-apps.ts',
      'apps/web/lib/papic-photo-styles.ts',
      'apps/web/lib/demo-sessions.ts',
    ],
    questions: [
      'No page opens the Papic pop-up today: /papic and /papic/try show the codes on the page, and the home page has no Papic button. Keep the codes on the page and retire the pop-up?',
      'If the pop-up stays: does the home page get the "Try it now with a friend" button (its words are already in lib/studio-apps.ts) to open it?',
      'A phone cannot scan a code on its own screen. On a phone, add an "Open the camera on this phone" link under the "You" code?',
      'The style row is five pills; the house rule makes three or more choices a dropdown. Keep the pill row here?',
    ],
  },

  // 2 ───────── /papic/demo/[token] (phone only: the leg a scanned code opens)
  {
    url: '/papic/demo/[token]',
    name: 'Papic live demo',
    frames: [
      {
        label: '1 · Consent',
        size: 'p390',
        h: 520,
        fn: () =>
          leg({
            top: `${ic('shield-check', 28)}${h1('Turn your phone into a camera')}${lede('A live demo of Setnayan Papic. No sign-up, no real event.')}`,
            body: rows(
              row({ t: 'We ask for your camera', s: 'To match faces between two phones.' }),
              row({ t: `You get ${CAP()}`, s: 'One credit takes one photo.' }),
              row({ t: 'Photos save to your phone', s: 'Setnayan keeps nothing.' }),
              row({ t: 'Your face is for this demo only', s: 'Never saved. Closing the tab forgets it.' }),
            ),
            cta: main('Allow camera &amp; continue', 'camera'),
          }),
      },
      {
        label: '2 · Register your face',
        size: 'p390',
        h: 610,
        fn: () =>
          leg({
            top: `${h1('Look at the camera')}${lede('Your face is registered for this demo only. It is never saved.')}`,
            body: `${cam('Front camera', 350)}${quiet('Your friend can scan the other code any time.')}`,
            cta: main('Register my face', 'camera'),
          }),
      },
      {
        label: '3 · Shoot',
        size: 'p390',
        h: 690,
        fn: () =>
          leg({
            top: shootTop(LEFT()),
            body: `${cam('Back camera', 440)}${quiet('Each photo saves straight to this phone.')}`,
            cta: shootBar,
          }),
      },
      {
        label: '4 · Saved to the phone (Android, desktop: downloaded at once)',
        size: 'p390',
        h: 700,
        fn: () =>
          leg({
            top: shootTop(LEFT()),
            body: `${cam('Back camera', 300)}${rows(savedRow())}${quiet('The look is picked on the big screen.')}`,
            cta: shootBar,
            toastHtml: toast('Saved to your phone'),
          }),
      },
      {
        label: '5 · iPhone: the phone’s own sheet, tap "Save Image" once',
        size: 'p390',
        h: 700,
        fn: (dark) =>
          leg({
            top: shootTop(LEFT(), 'On iPhone, tap “Save Image” once.'),
            body: `${cam('Back camera', 200)}${rows(waitRow())}`,
            cta: off(main('Saving the moment…', 'camera')),
            over: iosSheet(dark),
          }),
      },
      {
        label: '6 · Credits used up',
        size: 'p390',
        h: 730,
        fn: () =>
          leg({
            top: shootTop(`<span class="q" style="font-weight:600;white-space:nowrap">Demo roll used up</span>`),
            body: `${cam('Back camera', 260)}${quiet('A real event puts no limit on how many phones shoot.')}${rows(savedRow('You · Your friend'), savedRow('Your friend'), savedRow('You'))}`,
            cta: off(main(`That’s the ${CAP()}`, 'camera')),
          }),
      },
      {
        label: '7 · A save that failed',
        size: 'p390',
        h: 690,
        fn: () =>
          leg({
            top: shootTop(LEFT()),
            body: `${cam('Back camera', 260)}${rows(failedRow(), savedRow('Your friend'))}`,
            cta: shootBar,
          }),
      },
    ],
    kept: [
      'The live demo wears no wordmark and no bottom bar, as shipped: the person is inside the demo, not at a door. An expired link is the shared door card, "This demo link expired."',
      'The steps as shipped: consent with "Allow camera & continue", then "Look at the camera" with "Register my face", then "Shoot the moment" with "Take the shot". Camera blocked: "Camera access needed" with "Try again".',
      'The credit is counted on the server before the photo exists (recordDemoShot), one count shared by both phones. The phone already says "credits left".',
      'Faces are matched on the phones; a photo reads "You · Your friend", and an untagged one says why (untaggedReason).',
      'The look is picked on the big screen and bakes into the saved file (papic-demo-<look>.jpg).',
      'Photos still show live on the big screen. They pass through and are never stored. No "saved to Setnayan" words anywhere.',
      'Used up: "Demo roll used up", the main button goes quiet and reads "That’s the 5 demo credits", and one line about a real event.',
      'A shot the server refused or that broke still says so ("This demo has ended…", "That shot didn’t save. Try again.").',
    ],
    removed: [
      'The "Save" / "Tap to save" button on each photo: gone. The shutter tap saves; takeShot hands the styled file to the phone itself.',
      'DEMO_SHOT_CAP 3 → 5 (the owner’s ruling).',
      'Consent: "photos … are never saved anywhere" becomes "Photos save to your phone. Setnayan keeps nothing.", plus the credits row. The long paragraphs are cut into short lines.',
      'New words, not in code yet: toast "Saved to your phone", row states "Saved" / "Saving…" / "Not saved", the lines "Each photo saves straight to this phone." and "On iPhone, tap “Save Image” once."',
      'Android: saveFileToDevice opens the share sheet on every touch phone today, Android too. The ruling makes Android and desktop download at once, so only iPhone opens the sheet.',
      'iPhone limit a builder must handle: the tap can run out while the credit is counted and faces are matched (the code’s "expired" case), and then the sheet cannot open by itself. Drawn as frame 7: the plain line with "Try again", which re-hands the same file.',
      'Failed save: today a text line beside the Save link ("…Nothing was saved — try again."). Now the line "This photo could not be saved to your phone." with a "Try again" button.',
    ],
    sources: [
      'apps/web/app/papic/demo/[token]/page.tsx',
      'apps/web/app/papic/demo/[token]/_components/demo-join-flow.tsx',
      'apps/web/app/_components/demo-session/use-demo-channel.ts',
      'apps/web/app/_components/door/door-shell.tsx',
      'apps/web/lib/demo-sessions.ts',
      'apps/web/lib/save-to-device.ts',
      'apps/web/lib/papic-photo-styles.ts',
    ],
    questions: [
      'The saved confirmation reads "Saved to your phone". OK?',
      'On Android the file lands in Downloads, not always the gallery. Is "Saved to your phone" still the right line there?',
      'On iPhone the hint reads "On iPhone, tap “Save Image” once." OK?',
      'If the person closes the iPhone sheet without saving, show "Not saved" with "Try again"?',
      'A photo that failed to save has already used its credit. "Try again" saves that same photo and uses no new credit. OK?',
      'The 5 credits are one count shared by both phones, as the cap works today (not 5 each). OK?',
      'When the credits run out the screen has no next step. Add one link, "See what Papic does"?',
      'The expired card still points to "the Papic tile on the Setnayan homepage", which is gone. Change it to "the Papic page"?',
    ],
  },
];
