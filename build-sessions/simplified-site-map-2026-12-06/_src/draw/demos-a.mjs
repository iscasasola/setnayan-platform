// Demos batch A: the Papic demo. The page with the two codes (/papic/try) and the phone leg (/papic/demo/[token]).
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

// The pop-up piece (PapicDemoOverlay) was drawn here. Owner, 6 Dec: "remove pop-up". Its frames and helper are gone.

// ───────── record 2 · the phone leg (/papic/demo/[token]) ─────────
// Owner, 6 Dec: "use actual face tagging and camera page". The demo's own consent / register / shoot screens retire.
// The phone opens THE ONE PAPIC CAMERA (papic-guest-capture.tsx; approved drawing papic_camera_complete_2026-10-24_fable.html)
// in a demo mode, the way a seat opens it in seat mode (owner, 22 Nov: "we only have one camera interface and that should be it").
// Every piece below is copied from the shipped camera, the shipped face step and the shipped Tag scanner.
//
// The camera is a dark surface in light and in dark, as shipped (bg-ink text-cream). These are the events dark values of css.mjs.
// Only the top row (.band) carries the dark glow.
const CAM =
  '--page:#121110;--card:#1C1A16;--tile:#26231E;--wash:#302C26;--ink:#F7F4EE;--ink2:#D2CCC1;--ink3:#A49E93;--line:rgb(247 244 238/.16);--acc:#EE8456;--on-acc:#1A120C;--ok:#6FCF97;--warn:#F0B45A;--danger:#F2817A;--sec:#302C26;--scrim:rgb(0 0 0/.55);--glass:rgb(28 26 22/.9)';
const SHADE = 'rgb(18 17 16/.6)';
const camPill = (html, extra = '') =>
  `<span style="display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border-radius:999px;background:var(--glass);border:1px solid var(--line);font-size:12px;font-weight:500;white-space:nowrap;${extra}">${html}</span>`;
// The camera's own credit chip ("n credits left"), fed by the demo count.
const creditChip = (n) => camPill(`${ic('image', 14)}<span>${n}</span>`);
// A round camera button on glass, so it reads over the picture.
const camIb = (icon) => `<span class="ib" style="background:var(--glass);border:1px solid var(--line);color:var(--ink)">${ic(icon)}</span>`;
// The viewfinder: a plain grey picture block, edge to edge. Never a photo.
const finder = (label) =>
  `<div class="ph photo" style="position:absolute;inset:0;aspect-ratio:auto;margin:0;border-radius:0">${label ? `<span class="pl" style="left:16px;top:132px;bottom:auto">${label}</span>` : ''}</div>`;
// The top row: the camera's one exit, then its chips. The only block with the dark glow.
const camTop = (right = '') =>
  `<div class="band" style="position:relative;z-index:3;display:flex;align-items:center;gap:8px;min-height:68px;padding:12px 16px">${camIb('x')}<span class="sp"></span>${right}</div>`;
// Viewfinder tools as shipped (guest-camera-tools.tsx): grid · Selfie ⇄ Main · the zoom steps.
const camTools = `<span style="position:absolute;left:12px;top:76px;z-index:2">${camIb('grid-3x3')}</span><span style="position:absolute;right:12px;top:80px;z-index:2">${camPill(`${ic('switch-camera', 16)}<span style="opacity:.55">Selfie</span><b>Main</b>`)}</span>`;
const corner = (pos, sides) => `<span style="position:absolute;${pos};width:26px;height:26px;z-index:1;${sides.map((s) => `border-${s}:2px solid var(--ink)`).join(';')}"></span>`;
const corners = [
  corner('left:32px;top:180px', ['left', 'top']),
  corner('right:32px;top:180px', ['right', 'top']),
  corner('left:32px;bottom:250px', ['left', 'bottom']),
  corner('right:32px;bottom:250px', ['right', 'bottom']),
].join('');
const zoomStep = (word, on) => `<span style="min-width:34px;padding:5px 8px;border-radius:999px;text-align:center;${on ? 'background:var(--ink);color:var(--page);font-weight:600' : 'color:var(--ink2)'}">${word}</span>`;
const zoomPill = `<span style="align-self:center;display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--glass);border:1px solid var(--line);font-size:12px">${zoomStep('.5×')}${zoomStep('1×', true)}${zoomStep('2×')}</span>`;
const modePill = `<span style="display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--glass);border:1px solid var(--line);font-size:13px"><span style="padding:5px 12px;border-radius:999px;background:var(--ink);color:var(--page);font-weight:600">Photo</span><span style="padding:5px 12px;color:var(--ink2)">Snippet</span></span>`;
const camThumb = (on) =>
  `<span style="position:absolute;left:0;top:50%;transform:translateY(-50%);width:48px;height:48px;border-radius:8px;border:2px solid var(--ink2);overflow:hidden;display:grid;place-items:center;background:${on ? 'var(--wash)' : 'var(--glass)'};color:var(--ink2)">${on ? '' : ic('image', 20)}</span>`;
const camShutter = (rest) =>
  `<span style="width:72px;height:72px;border-radius:999px;border:4px solid var(--ink);display:grid;place-items:center;background:var(--glass);opacity:${rest ? 0.4 : 1}">${ic('camera', 26)}</span>`;
// "Tag who's in it" sits right of the shutter, and only once a shot exists (shipped).
const camTag = (on) =>
  `<span style="position:absolute;right:0;top:50%;transform:translateY(-50%);width:64px;display:flex;flex-direction:column;align-items:center;gap:4px"><span style="width:48px;height:48px;border-radius:999px;display:grid;place-items:center;border:1px solid var(--line);background:${on ? 'var(--ink)' : 'var(--glass)'};color:${on ? 'var(--page)' : 'var(--ink)'}">${ic('scan-line', 20)}</span><small style="font-size:10px;font-weight:500;line-height:1.2;text-align:center">${on ? 'Done tagging' : 'Tag who’s in it'}</small></span>`;
// The controls lie over the lower third of the picture (full screen, shipped). Demo mode draws no Challenge pill,
// no Kwento line and no public-sharing line, as for a seat.
const camControls = ({ line = '', thumb = false, tag = null, rest = false, zoom = true } = {}) =>
  `<div style="position:absolute;left:0;right:0;bottom:0;z-index:3;display:flex;flex-direction:column;gap:12px">${zoom ? zoomPill : ''}<div style="display:flex;flex-direction:column;gap:12px;padding:16px 16px 24px;background:var(--scrim)">${line}<div style="display:flex;align-items:center;justify-content:flex-end;gap:8px">${modePill}<span style="color:var(--ink2)">${ic('info', 18)}</span></div><div style="position:relative;height:84px;display:flex;align-items:center;justify-content:center">${camThumb(thumb)}${camShutter(rest)}${tag === null ? '' : camTag(tag)}</div></div></div>`;
const camLine = (word) => `<p style="text-align:center;font-size:12px;color:var(--ink2)">${word}</p>`;
const camera = ({ label = 'Back camera', top, stage = '', controls, over = '' }) =>
  `<div class="col" style="${CAM};background:var(--page);color:var(--ink)">${finder(label)}${stage}${top}${controls}</div>${over}`;
// The camera's own "Saved" pill, over the picture for a moment after a shot (shipped: justSaved).
const savedPill = `<div style="position:absolute;inset:0 0 200px;z-index:2;display:grid;place-items:center">${camPill(`<span style="color:var(--ok)">${ic('check', 16)}</span><span>Saved</span>`, 'min-height:40px;padding:0 16px;font-size:14px')}</div>`;

// The real Tag scanner (tag-scanner-overlay.tsx): a framed window over the picture, the caption, the tick chip, the count.
const scanCorner = (pos, sides, r) => `<span style="position:absolute;${pos};width:26px;height:26px;${r}:8px;${sides.map((s) => `border-${s}:3px solid var(--warn)`).join(';')}"></span>`;
const tagScanner = () =>
  `<div style="position:absolute;inset:0;z-index:1;overflow:hidden"><div style="position:absolute;left:50%;top:calc(50% - 50px);transform:translate(-50%,-50%);width:200px;height:200px;border-radius:12px;box-shadow:0 0 0 100vmax ${SHADE};display:grid;place-items:center">${codeBox(31, { size: 116 })}${scanCorner('left:-2px;top:-2px', ['left', 'top'], 'border-top-left-radius')}${scanCorner('right:-2px;top:-2px', ['right', 'top'], 'border-top-right-radius')}${scanCorner('left:-2px;bottom:-2px', ['left', 'bottom'], 'border-bottom-left-radius')}${scanCorner('right:-2px;bottom:-2px', ['right', 'bottom'], 'border-bottom-right-radius')}<span style="position:absolute;left:10px;right:10px;top:38%;height:2px;background:var(--warn)"></span></div><p style="position:absolute;left:0;right:0;top:80px;padding:0 20px;text-align:center;font-size:12px"><b style="display:block;font-size:14px;font-weight:600">Tag who’s in it</b>Point at your friend’s code on the big screen</p><div style="position:absolute;left:0;right:0;top:132px;display:flex;justify-content:center">${camPill(`<span style="color:var(--ok)">${ic('check', 14)}</span><span>Your friend tagged</span>`)}</div><span style="position:absolute;right:14px;bottom:196px;font:11px var(--f-mono);color:var(--ink3)">${slot('n tagged', 'the tag count of the newest shot (tagCount in papic-guest-capture.tsx)')}</span></div>`;

// The camera's own "credits ran out" state: said over the picture, the shutter rests, no tick and no thank-you (shipped).
const ranOut = () =>
  `<div style="position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:0 32px 150px;text-align:center;background:rgb(18 17 16/.85)">${ic('image', 32)}<p style="font-size:16px;font-weight:600">This demo’s credits have run out.</p><p style="font-size:14px;color:var(--ink2)">Everybody here shares one set of credits.</p></div>`;
// A save that failed: the camera's own line slot (saveError), with "Try again". Never a silent miss.
const failedLine = () =>
  `<div style="display:flex;align-items:center;gap:12px"><span style="flex:1;display:flex;align-items:flex-start;gap:6px;font-size:13px;color:var(--danger)">${ic('circle-alert', 16)}<span>This photo could not be saved to your phone.</span></span>${btn('Try again', { icon: 'rotate-cw' })}</div>`;

// The real face step (selfie-capture.tsx; words from lib/face-enroll-refusal.ts). First sight: the box is not ticked,
// so the camera has not been asked for yet (cameraMayStart) and "Take selfie" rests with "Tick to continue" under it.
const faceStep = () =>
  `<div class="col"><div style="${CAM};position:absolute;inset:0;background:var(--page);color:var(--ink);overflow:hidden">${finder('Front camera · starts on the tick')}<div style="position:absolute;left:50%;top:150px;transform:translateX(-50%);width:216px;height:288px;border-radius:50%;border:1px solid var(--ink2);box-shadow:0 0 0 100vmax rgb(18 17 16/.45)"></div><div class="band" style="position:relative;z-index:3;display:flex;align-items:flex-start;gap:12px;padding:16px 16px 20px">${camIb('x')}<div style="flex:1;min-width:0;padding-right:52px;text-align:center"><h1 style="font-size:22px;line-height:1.2;font-weight:700;letter-spacing:-.015em">Find you in photos?</h1><p style="margin-top:2px;font-size:12px;color:var(--ink2)">Papic tags you whenever you’re in a photo.</p></div></div></div><div style="position:relative;z-index:4;margin-top:auto;display:flex;flex-direction:column;gap:8px;padding:12px 20px 20px;border-radius:var(--r-lg) var(--r-lg) 0 0;border-top:1px solid var(--line);background:var(--card);color:var(--ink)"><div style="width:36px;height:4px;border-radius:9px;background:var(--line);margin:0 auto 4px"></div><div style="display:flex;align-items:center;gap:12px;min-height:44px"><span style="flex:none;width:20px;height:20px;border-radius:4px;border:1.5px solid var(--ink3)"></span><span style="flex:1;font-size:14px">I’m 18+ and agree to face tagging</span><span style="color:var(--ink3)">${ic('info', 18)}</span></div>${btn('Take selfie', { rank: 'main', cls: 'web off' })}<p class="q" style="text-align:center;font-size:12px">Tick to continue</p></div></div>`;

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
    ],
    kept: [
      'What this address shows today: the two codes ON the page (PapicScan), with no button and no pop-up. /papic mounts the same block. Owner, 29 Aug: "we do not want the buttons on this page", "QR codes should be ready for scan".',
      'Codes are made new when the block scrolls into view and expire after the time read from DEMO_SESSION_TTL_MINUTES. Under each code: Making a code → Ready to scan → Joined → Face added. On the page a joined code is never dimmed.',
      'The style row (Orig · Retro · Mono · Cine · Lomo, from PAPIC_STYLES) is set on the big screen. It restyles the photos shown here and the files the phones save.',
      'Photos from the phones show here live with who is in them. They pass from phone to screen and are never stored.',
      'Codes that could not be made say so: "The live codes could not be created just now." with "Try again".',
      'The page has no main button: the codes are the way in.',
      'The demo credits are one count shared by both phones (owner, 6 Dec: "shared"), as DEMO_SHOT_CAP counts today.',
    ],
    removed: [
      'Owner, 6 Dec: "remove pop-up". The Papic pop-up (PapicDemoOverlay) is removed and its frames are off this board. Retire app/_components/home/papic-demo-overlay.tsx and its pieces; the "Try it now with a friend" words in lib/studio-apps.ts lose their pop-up. The codes stay on the page.',
      '"n demo shots left" becomes "n demo credits left". The unit is always credits.',
      'The cap is 3 in code today (DEMO_SHOT_CAP). The ruling is 5, read from DEMO_SHOT_CAP and never typed. The two typed 3s in the pop-up go with the pop-up.',
      '"The photos exist only while this page is open…" becomes "Photos go straight to the phone that took them." Setnayan still keeps nothing.',
      'The closing line loses its "every photo is kept for life" clause in this drawing. The long opening paragraph is cut to its short facts.',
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
      { q: 'No page opens the Papic pop-up today: /papic and /papic/try show the codes on the page, and the home page has no Papic button. Keep the codes on the page and retire the pop-up?', owner: '"remove pop-up". The pop-up is removed and the codes stay on the page.' },
      'A phone cannot scan a code on its own screen. On a phone, add an "Open the camera on this phone" link under the "You" code?',
      'The style row is five pills; the house rule makes three or more choices a dropdown. Keep the pill row here?',
    ],
  },

  // 2 ───────── /papic/demo/[token] (phone only: the leg a scanned code opens)
  // The one Papic camera in demo mode. The camera is dark in light and in dark, so each pair differs only by the glow on the top row.
  {
    url: '/papic/demo/[token]',
    name: 'Papic live demo',
    frames: [
      {
        label: '1 · The real face step · the phone asks for the camera when the box is ticked',
        size: 'p390',
        h: 720,
        fn: () => faceStep(),
      },
      {
        label: '2 · The real camera, ready · the demo credit count',
        size: 'p390',
        h: 720,
        fn: () =>
          camera({
            top: camTop(creditChip(`${CAP()} left`)),
            stage: `${camTools}${corners}`,
            controls: camControls(),
          }),
      },
      {
        label: '3 · The real Tag scanner, over the viewfinder',
        size: 'p390',
        h: 720,
        fn: () =>
          camera({
            top: camTop(creditChip(LEFT())),
            label: '',
            stage: tagScanner(),
            controls: camControls({ line: camLine('Your friend'), thumb: true, tag: true, rest: true, zoom: false }),
          }),
      },
      {
        label: '4 · Shot taken · saved to the phone (Android, desktop: downloaded at once)',
        size: 'p390',
        h: 720,
        fn: () =>
          camera({
            top: camTop(creditChip(LEFT())),
            stage: `${camTools}${savedPill}`,
            controls: camControls({ thumb: true, tag: false }),
          }),
      },
      {
        label: '5 · iPhone: the phone’s own sheet, tap "Save Image" once',
        size: 'p390',
        h: 720,
        fn: (dark) =>
          camera({
            top: camTop(creditChip(LEFT())),
            stage: camTools,
            controls: camControls({ thumb: true, rest: true }),
            over: iosSheet(dark),
          }),
      },
      {
        label: '6 · The camera’s own "credits ran out" state ends the demo',
        size: 'p390',
        h: 720,
        fn: () =>
          camera({
            top: camTop(),
            stage: ranOut(),
            controls: camControls({ thumb: true, rest: true, zoom: false }),
          }),
      },
      {
        label: '7 · A save that failed',
        size: 'p390',
        h: 720,
        fn: () =>
          camera({
            top: camTop(creditChip(LEFT())),
            stage: camTools,
            controls: camControls({ line: failedLine(), thumb: true, tag: false }),
          }),
      },
    ],
    kept: [
      'The phone opens the ONE Papic camera (PapicGuestCapture; drawing papic_camera_complete_2026-10-24_fable.html) in a demo mode, full screen, the way the seat page mounts it. Owner, 6 Dec: "use actual face tagging and camera page". Owner, 22 Nov: "we only have one camera interface and that should be it".',
      'The camera is a dark surface in light and in dark, as shipped. Only its top row carries the dark glow.',
      'The face step is the shipped one (SelfieCapture), with its words from lib/face-enroll-refusal.ts: "Find you in photos?", "Papic tags you whenever you’re in a photo.", the one tick "I’m 18+ and agree to face tagging", "Take selfie", "Tick to continue". × is "Not now". It opens when the camera first opens, as for a guest.',
      'Camera permission is asked the shipped way: the phone asks when the box is ticked (cameraMayStart). Blocked, the face step says "Camera blocked — allow it, then Try again"; the camera shows its own card, "We need your camera", with "Reload & try again".',
      'The camera’s own parts, unchanged: grid, Selfie ⇄ Main, the zoom steps, Photo ⇄ Snippet with its ⓘ, the shutter, the last-shot thumbnail (My shots), and "Tag who’s in it" beside the shutter once a shot exists.',
      'The credit chip is the camera’s own ("n credits left"). The demo feeds it one count for both phones, counted on the server before the photo exists (recordDemoShot).',
      'A taken shot shows the camera’s own "Saved" pill. In demo mode it means the file is on the phone.',
      'The Tag scanner is the shipped overlay (TagScannerOverlay): the framed window, "Tag who’s in it", the tick chip "<name> tagged", the count, "Done tagging".',
      'Faces are matched on the phones, as the demo does today: use-demo-channel passes each registered face to the other phone and face-match-core compares. The camera shows no face match on the phone, as at a real event; the names show on the big screen.',
      'A person who skipped the face step still sees the camera’s own line, "Add your face so your photos find you".',
      'The look is picked on the big screen and bakes into the saved file. Photos still show live on the big screen and are never stored.',
      'A demo that ends mid-shoot says so in the camera’s line: "This demo has ended. Open a new one from the Papic page."',
      'An expired link is the shared door card, "This demo link expired.", and it points to the Papic page (owner, 6 Dec).',
    ],
    removed: [
      'Retire the demo’s own phone screens: the consent, register and shoot steps of app/papic/demo/[token]/_components/demo-join-flow.tsx, and the card Shell in app/papic/demo/[token]/page.tsx. The page mounts PapicGuestCapture full screen with a demo mode: a third lane beside guest and seat, terms accepted, Kwento off, the face step on.',
      'Demo mode hides what needs an event, as a seat does: photo terms, Kwento, Challenges, "Add from your phone", the public-sharing line.',
      'No upload: a demo shot never reaches papicUploader (saveShot) or any capture route. The shutter hands the styled file to the phone with saveFileToDevice. So the upload chip (PapicUploadChip) and the "waiting" marks in My shots are hidden, and My shots drops "in this event’s Memories".',
      'Tag: no /api/papic/guest-tag write and no tagSeatCapture. handleScan needs a demo branch: it resolves the scanned code with resolveDemoToken (same demo → that phone’s name) and keeps the tag on the phone and the big screen.',
      'New words, not in code: the scanner’s second line, "Point at your friend’s code on the big screen". The shipped line, "Point at a guest’s invite QR or a table sign", is untrue in a demo.',
      'Face step in demo mode: the selfie is not saved (no enrollGuestFace, no recordFaceTaggingWish). Its face data goes to the other phone over the demo channel, as today. The saved line and the ⓘ sheet speak of an event, of signing out and of Me → Face tagging; demo mode needs its own lines.',
      'Credits: DEMO_SHOT_CAP 3 → 5 (the owner’s ruling), read into the camera’s chip as "n demo credits left".',
      'Ran out: the camera’s own pool-empty state. Its shipped words say "the hosts can add more" and "Your camera starts again the moment they do", untrue in a demo. Drawn: "This demo’s credits have run out." and the shipped "Everybody here shares one set of credits."',
      'Failed save: the camera’s own line slot (saveError) shows today’s demo line, "This photo could not be saved to your phone.", and gains a "Try again" button that hands over the same file.',
      'Android: saveFileToDevice opens the share sheet on every touch phone today, Android too. The ruling makes Android and desktop download at once, so only iPhone opens the sheet.',
      'iPhone limit a builder must handle: the tap can run out while the credit is counted (the code’s "expired" case), and then the sheet cannot open by itself. That is frame 7: the line with "Try again".',
      '✕: the camera’s one exit goes to an Event Hub tab today (exitTo). In demo mode it goes to the Papic page.',
      'Gone with the old shoot screen: the per-photo list ("You · Your friend · Orig", "Save"), "Take the shot", "Demo roll used up", and the "why untagged" line (untaggedReason).',
    ],
    sources: [
      'apps/web/app/papic/demo/[token]/page.tsx',
      'apps/web/app/papic/demo/[token]/_components/demo-join-flow.tsx',
      'apps/web/app/papic/guest/_components/papic-guest-capture.tsx',
      'apps/web/app/papic/guest/_components/guest-camera-tools.tsx',
      'apps/web/app/papic/guest/_components/tag-scanner-overlay.tsx',
      'apps/web/app/papic/guest/_components/my-shots-sheet.tsx',
      'apps/web/app/papic/_components/upload-chip.tsx',
      'apps/web/app/papic/seat/[token]/page.tsx',
      'apps/web/app/[slug]/_components/day-of-face-enroll.tsx',
      'apps/web/app/[slug]/_components/selfie-capture.tsx',
      'apps/web/lib/face-enroll-refusal.ts',
      'apps/web/app/_components/demo-session/use-demo-channel.ts',
      'apps/web/app/_components/door/door-shell.tsx',
      'apps/web/lib/demo-sessions.ts',
      'apps/web/lib/save-to-device.ts',
      'apps/web/lib/papic-photo-styles.ts',
      'Setnayan-specs prototypes/papic_camera_complete_2026-10-24_fable.html',
      'Setnayan-specs DECISION_LOG.md, 2026-11-22, "ONE CAMERA INTERFACE"',
    ],
    questions: [
      'A friend is tagged by face, on its own: each phone registers a face in the real face step and the two phones match them, as the demo does today. The real Tag button also works: it reads the friend’s code on the big screen. Build it as drawn? (No = face only, and the Tag button is hidden in demo mode.)',
      'The real camera shows no face match on the phone. In the demo the names show on the big screen only. OK?',
      'The camera’s ran-out words name hosts who can add more. In the demo it reads "This demo’s credits have run out." OK?',
      'The face step’s ⓘ and saved line speak of an event. In demo mode they say the face is for this demo only and is forgotten when the tab closes. OK?',
      'The real camera also records Snippets. Keep Snippet in demo mode?',
      'In demo mode the camera’s ✕ goes to the Papic page. OK?',
      'On iPhone the phone’s sheet opens with no hint from the camera. Add one line, "Tap Save Image"?',
      'If the person closes the iPhone sheet without saving, show the failed line with "Try again"?',
      'A photo that failed to save has already used its credit. "Try again" saves that same photo and uses no new credit. OK?',
      { q: 'The 5 credits are one count shared by both phones, as the cap works today (not 5 each). OK?', owner: '"shared". One count for both phones.' },
      { q: 'The expired card still points to "the Papic tile on the Setnayan homepage", which is gone. Change it to "the Papic page"?', owner: 'With "remove pop-up": the expired card points to "the Papic page".' },
    ],
  },
];
