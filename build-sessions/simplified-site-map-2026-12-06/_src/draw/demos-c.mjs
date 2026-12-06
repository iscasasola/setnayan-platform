// Demos C: the 3D plan demo (/pa3d/try) and its QR leg (/3d_plan/demo/[token]). Drawn for the owner's OK, not approved.
// Owner, 6 Dec: "stay but update it." The page shows the 3D room as it looks now; the QR leg wears the token-landing look.
import { btn, sel, st, slot, ic, pubShell, pubFoot } from '../house-lib.mjs';

// ───────── local pieces (helpers only, no new CSS) ─────────
const main = (word, icon) => btn(word, { rank: 'main', cls: 'web', icon });
const plain = (word, icon) => btn(word, { cls: 'web', icon });
const lnk = (word) => `<span style="color:var(--link);font-weight:600;text-decoration:underline;text-underline-offset:3px">${word}</span>`;
const fine = (word) => `<p class="q" style="text-align:center">${word}</p>`;
const lede = (word) => `<p class="q" style="font-size:15px;line-height:1.45">${word}</p>`;

// The page's top block. It is the only block that carries the dark glow, so it runs the full width of the frame.
const BLEED = 'margin:0 calc((100% - 100cqw) / 2);padding:4px calc((100cqw - 100%) / 2) 20px';
const TOP = `<div class="band" style="${BLEED}"><div class="col-g"><div class="lab" style="text-transform:uppercase;letter-spacing:.1em">3D Plan · live demo</div><h1 class="hero-n">Stand in a sample reception.</h1>${lede('This is Maria &amp; Jose’s sample room — their tables, their seats, their colours. Walk it, or tap anyone seated to open the room from that guest’s own chair.')}</div></div>`;
const FOOT_LINE = `<p class="q" style="font-size:14px">This is what 3D Plan does with your own seating plan — ${lnk('read what it’s for')} or ${lnk('start planning free')}.</p>`;

// The room is a plain grey picture block: never an invented 3D render. Its real controls are drawn on and around it.
const GLASS = 'background:var(--glass);box-shadow:inset 0 0 0 1px var(--line);color:var(--ink)';
const tool = (icon, word) => `<span class="btn" style="flex:1 1 0;min-width:0;height:44px;padding:0 8px;${GLASS}">${ic(icon, 16)}<span>${word}</span></span>`;
// The current room's ONE row (room-view-tools.tsx), as it draws with no edit lock and no right to change accents.
const TOOLS = `<div style="display:flex;gap:8px">${tool('navigation', 'Guide me')}${tool('play', 'Walk in')}${tool('eye', 'View only')}</div>`;
const turn = (icon) => `<span class="ib" style="width:44px;height:44px;${GLASS}">${ic(icon)}</span>`;
const TURNS = `<div style="display:flex;justify-content:space-between">${turn('chevron-left')}${turn('chevron-right')}</div>`;
const room = ({ h, phone = false, card = '' }) =>
  `<div class="ph" style="height:${h}px;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;padding:12px"><span class="pl" style="top:10px;bottom:auto">The 3D room · Maria &amp; Jose’s sample plan</span>${phone && !card ? TURNS : ''}${card}${TOOLS}</div>`;
const HINT_PHONE = `<p class="q" style="font-size:14px">Drag sideways or tap the arrows to look around. Tap any seated guest to open the room from their seat.</p>`;
const HINT_DESK = `<p class="q" style="font-size:14px">Drag to look around. Tap any seated guest to open the room from their seat.</p>`;

const GUEST = 'Bea Santos';
const TABLE = () => slot('table name', 'plan3d-demo-actions.ts → scene.tables[].label');
const qrBox = (s = 96) => `<span style="flex:none;width:${s}px;height:${s}px;display:grid;place-items:center;border:1px solid var(--line);border-radius:8px;background:var(--card)">${ic('qr-code', Math.round(s * 0.66))}</span>`;
// The code a tap on a seated guest makes (mintPlan3DGuestQr): a new one every tap.
const CODE = `<div class="card pad" style="display:flex;gap:16px;align-items:center">${qrBox(96)}<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><div class="h2">${GUEST}</div><p class="q">Point your phone at this and the room opens from their seat — one button, “Where am I seated?”. This is exactly what a guest gets.</p><div>${lnk('Or open it here')}</div></div></div>`;

// Before the tap: the room is not loaded until the visitor asks for it.
const poster = (h, inner) => `<div class="ph" style="height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center">${inner}</div>`;

// What "View only" opens: the current room's card, minus the parts that open a host's own pages.
const VIEW_CARD = `<div class="card" style="padding:12px;display:flex;flex-direction:column;gap:8px">
<p class="q">Editing happens in 2D — tables, seats and the floor.</p>
<div>${sel('Show')}</div>
<p class="q" style="font-size:12px">Drag to look around · pinch or scroll to zoom.</p>
<div><b style="font-size:13px">${slot('theme name', 'the sample plan’s own mood board')}</b></div>
<div style="display:flex;flex-wrap:wrap;gap:4px 12px">${st('Confirmed', 'ok')}${st('Pending / maybe', 'warn')}${st('+1 held')}</div>
</div>`;

// ───────── the QR leg: the shared token-landing look (the join or accept card; copied from guest.mjs door()) ─────────
const WM = `<div class="pbar" style="background:transparent"><span class="wm" style="padding-left:12px">SETNAYAN</span></div>`;
const head = (eyebrow, title, sub = '') =>
  `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow ? `<div class="lab">${eyebrow}</div>` : ''}<h2 class="h2" style="font-size:22px;line-height:1.2">${title}</h2>${sub ? `<p class="q" style="font-size:15px;line-height:1.45">${sub}</p>` : ''}</div>`;
const eye = (icon, word) => `<span style="display:inline-flex;align-items:center;gap:6px">${ic(icon, 14)}${word}</span>`;
// A link that cannot be opened: the wordmark is the only way out, then one card, then ONE main button.
const door = ({ body, cta = '' }) =>
  `<div class="col"><div class="band" style="flex:1;min-height:0;display:flex;flex-direction:column">${WM}<div class="center">${body}</div></div>${cta ? `<div class="cta-bar">${cta}</div>` : ''}</div>`;
// A link that works goes straight into the room: no card to press through. The room fills the phone; the words sit at the thumb.
const inRoom = ({ words, cta }) =>
  `<div class="col"><div class="band" style="flex:1;min-height:0;display:flex;padding:12px 16px 4px"><div class="ph" style="flex:1"><span class="pl">The 3D room · Maria &amp; Jose’s sample plan</span></div></div><div class="cta-bar" style="padding-top:12px">${words}${cta}</div></div>`;
const say = (icon, word, tone = '--ink') => `<div style="display:flex;justify-content:center;align-items:center;gap:6px;font-weight:600;font-size:14px;color:var(${tone})">${icon ? ic(icon, 16) : ''}<span>${word}</span></div>`;

export const screens = [
  // 1 ───────── /pa3d/try
  {
    url: '/pa3d/try',
    name: '3D Plan · live demo',
    frames: [
      {
        label: 'Phone · before the tap',
        size: 'p390',
        fn: () =>
          pubShell({
            body: [TOP, poster(305, `${main('Step inside')}<p class="q">Loads on tap · no sign-up</p>`), FOOT_LINE, pubFoot()].join(''),
          }),
      },
      {
        label: 'Phone · the room open, a guest’s code made',
        size: 'p390',
        h: 1150,
        fn: () => pubShell({ body: [TOP, `<div class="col-g">${room({ h: 420, phone: true })}${HINT_PHONE}</div>`, CODE, FOOT_LINE, pubFoot()].join('') }),
      },
      {
        label: 'Desktop · the room open, a guest’s code made',
        size: 'd1280',
        h: 1016,
        fn: () => pubShell({ body: [TOP, `<div class="col-g">${room({ h: 450 })}${HINT_DESK}</div>`, CODE, FOOT_LINE, pubFoot()].join('') }),
      },
      {
        label: 'Phone · View only pressed',
        size: 'p390',
        h: 962,
        fn: () => pubShell({ body: [TOP, `<div class="col-g">${room({ h: 420, phone: true, card: VIEW_CARD })}${HINT_PHONE}</div>`, FOOT_LINE, pubFoot()].join('') }),
      },
      {
        label: 'Phone · the room didn’t load',
        size: 'p390',
        fn: () =>
          pubShell({
            body: [TOP, poster(305, `<div class="h2">The room didn’t load.</div>${btn('Try again', { icon: 'rotate-ccw' })}`), FOOT_LINE, pubFoot()].join(''),
          }),
      },
    ],
    kept: [
      'The shipped words: "3D Plan · live demo", "Stand in a sample reception." and the line naming Maria & Jose’s sample room.',
      'The room is one tap away. "Step inside" is the page’s one main button, with "Loads on tap · no sign-up". Pressed, it reads "Standing up the room…".',
      'A room that did not load says "The room didn’t load." with "Try again", which brings back "Step inside".',
      'Tap a seated guest: "Making their code…", then their name, their QR code and "Or open it here". A new code every tap. A code that could not be made says "Couldn’t make their code." with "Try again".',
      'On a phone: the "Turn left" and "Turn right" rounds at the room’s corners, and the hint that names the arrows. With a mouse: no arrows, the shorter hint.',
      'The closing line and its two links: "read what it’s for" (the 3D Plan page) and "start planning free".',
      'From the room as it is now (the ruling): ONE row on the room’s bottom edge, "Guide me · Walk in · View only". Guide me picks a seated guest and walks them to their seat.',
      '"Walk in" turns to "Stop". While it plays, the line above offers "Walk around" / "Exit walk" and "Walk everyone in" / "Clear the room".',
      '"View only" opens the room’s card: "Editing happens in 2D — tables, seats and the floor.", Show (Tablecloths · Centerpieces · Colours; "Only on this screen — nothing is saved."), the look-around hint, the theme name and the seat legend.',
      'Nothing a visitor does here is saved: the sample plan is read only.',
    ],
    removed: [
      'Code today vs the ruling: the demo’s own buttons under the room ("Walk around" / "Walking", "Back to my seat", "Their colours: on / off") give way to the current room’s one row. Walking is under "Walk in"; colours are under View only › Show.',
      'Code today vs the ruling: the page mounts the older demo scene (Plan3DScene). The ruling asks for the room the host sees in Guests › Seats › 3D room (seating-lab-3d with RoomViewTools), fed the sample plan, with no edit lock.',
      '"Accents" is not in the demo’s row: it saves to the event, and a visitor has nothing to save. The row then shows three tools, as the room’s own code does when accents cannot be changed.',
      'Left out of the View only card: "Switch to 2D", "Print pack" and "Entrance seating chart". They open a host’s own pages; the demo has none to open.',
      'The serif heading, the typed sizes and the page’s own rounded pills: the page wears the house type, tokens and the one button.',
    ],
    sources: [
      'apps/web/app/(shell)/pa3d/try/page.tsx',
      'apps/web/app/(shell)/pa3d/_pa3d-room.tsx',
      'apps/web/app/(shell)/pa3d/page.tsx',
      'apps/web/app/_actions/plan3d-demo-actions.ts',
      'apps/web/lib/demo-sessions.ts',
      'apps/web/app/dashboard/[eventId]/seating/lab/_components/room-view-tools.tsx',
      'apps/web/app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx',
      'apps/web/lib/guests-views.ts',
    ],
    questions: [
      { q: 'Is "as it looks now" the host’s room in Guests › Seats › 3D room, with its row "Guide me · Walk in · View only"? Yes or no.', owner: '"yes". The 3D demo copies the host’s real 3D room, as drawn.' },
      'Today’s "Their colours: on / off" switch is drawn inside Show, in the View only card. OK? Yes or no.',
      '"Accents" is left out because a visitor cannot save to the sample room. OK? Yes or no.',
      'The View only card is drawn without "Switch to 2D": the demo has no 2D plan. Should the demo get a 2D view too? Yes or no.',
      'The code card says "one button", but the phone opens with two ("Where am I seated?" and "Walk around"). Should the phone open with only "Where am I seated?"? Yes or no.',
    ],
  },

  // 2 ───────── /3d_plan/demo/[token]
  {
    url: '/3d_plan/demo/[token]',
    name: '3D Plan live demo · the phone',
    frames: [
      {
        label: 'Link works · straight into the room',
        size: 'p390',
        fn: () =>
          inRoom({
            words: fine(`Hi <b style="color:var(--ink)">${GUEST}</b> — this is Maria &amp; Jose’s room.`),
            cta: main('Where am I seated?') + plain('Walk around'),
          }),
      },
      {
        label: 'Joined · at the seat',
        size: 'p390',
        fn: () =>
          inRoom({
            words: `${say('map-pin', `You’re at ${TABLE()}`, '--ok')}${fine('A sample guest, on a sample table. Guests get this on the day when their hosts share the seat plan.')}`,
            cta: plain('Walk around', 'footprints'),
          }),
      },
      {
        label: 'Joined · walking around',
        size: 'p390',
        fn: () =>
          inRoom({
            words: `${say('footprints', 'Tap the floor to walk · swipe to look around')}${fine('Tap a booth to meet the supplier.')}`,
            cta: main(`Back to my seat · ${TABLE()}`, 'map-pin'),
          }),
      },
      {
        label: 'Link ended or already used · one card',
        size: 'p390',
        fn: () =>
          door({
            body: head(eye('circle-alert', '3D Plan demo'), 'This demo link expired.', 'Demo codes are fresh every time. Open the demo room and tap a seated guest for a new one.'),
            cta: main('Open the demo room', 'qr-code'),
          }),
      },
      {
        label: 'Link fine · the room could not be read',
        size: 'p390',
        fn: () =>
          door({
            body: head(eye('circle-alert', '3D Plan demo'), 'We couldn’t open this demo.', 'Your link is fine. Something on our end didn’t load. Try again in a moment.'),
            cta: main('Try again', 'rotate-ccw'),
          }),
      },
    ],
    kept: [
      'A link that works goes straight into the room as that guest: no card to press through, no sign-in, no account.',
      'The greeting "Hi {guest} — this is Maria & Jose’s room." with "Where am I seated?" (main; it reads "Walking you in…" while the walk plays) and "Walk around".',
      'At the seat: "You’re at {table}", the line that this is a sample guest on a sample table, and "Walk around".',
      'Walking around: "Tap the floor to walk · swipe to look around", "Tap a booth to meet the supplier." and "Back to my seat · {table}".',
      'Ended and used share ONE card, as the code has it: any link that no longer opens shows "This demo link expired." and "Open the demo room", which opens the demo page where new codes are made.',
      'A read that failed is its own card and never says expired: "We couldn’t open this demo." with "Try again" on the same link.',
      'Nothing is saved from the phone. The page stays out of search.',
    ],
    removed: [
      'The hand-typed colours and the page’s own pill buttons in the phone view: it wears the house tokens and the one button, with one main button a step.',
    ],
    sources: [
      'apps/web/app/3d_plan/demo/[token]/page.tsx',
      'apps/web/app/3d_plan/demo/[token]/_components/plan3d-guest-view.tsx',
      'apps/web/app/_actions/plan3d-demo-actions.ts',
      'apps/web/lib/demo-sessions.ts',
      'apps/web/app/_components/door/door-shell.tsx',
      'apps/web/app/[slug]/find-seat/_components/your-seat-room.tsx',
    ],
    questions: [
      'A code opens again and again until it runs out; it is not single-use today. Should a second open show the ended card? Yes or no.',
      'A real guest now finds their seat on a map with a 2D | 3D switch. Should the phone demo show that page? Yes or no.',
      'The room view has no wordmark and no way out, as in the code. Add the wordmark as the way out? Yes or no.',
    ],
  },
];
