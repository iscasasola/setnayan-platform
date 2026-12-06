// User › the ONE sample event (Carmina & Paolo) and what a visitor can try from it. No tab: the front door is the panel
// `user-sample`, which the front page and the public menu open.
// Owner, 6 Dec: one sample event with sample suppliers and sample money; /papic/try, /pa3d/try and /tour/* forward into it.
// The Papic demo wears the REAL camera page and the REAL face step: 5 demo credits shared by both phones, each photo saved
// straight to the phone that took it, nothing kept by Setnayan, no pop-up. The 3D demo copies the host's real 3D room.
// Shipped pages read: sample · (shell)/papic · (shell)/papic/try · papic/demo/[token] · (shell)/pa3d · (shell)/pa3d/try ·
// 3d_plan/demo/[token] · panood/demo/[token]. Earlier frames read: _src/draw/demos-a.mjs · demos-b.mjs · demos-c.mjs.
// No price is typed: a Setnayan price is K.price(); the event's own money is K.SAMPLE through K.peso().
import * as K from './kit.mjs';
import { pubHero } from '../house-lib.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const S = K.SAMPLE;
const P = 'user-s-';
const label = (word) => `aria-label="${word}"`;
const wrap = (word) => `<span style="display:block;white-space:normal">${word}</span>`;
const p = (word) => `<p style="color:var(--ink2)">${word}</p>`;
const q = (word, extra = '') => `<p class="q"${extra ? ` style="${extra}"` : ''}>${word}</p>`;
const lab = (word) => `<div class="lab">${word}</div>`;
const h2 = (word) => `<h2 class="h2">${word}</h2>`;
const sec = (...parts) => `<div class="col-g">${parts.join('')}</div>`;
const link = (word, ...acts) => a(btn(word, { rank: 'link' }), ...acts);
const inl = (html) => a(html, 'style="display:inline"');
const stepI = (name, n, html) => inl(K.step(name, n, html));
const stepG = (name, n, ...parts) => K.step(name, n, sec(...parts));
const photo = (word, h = 160) => `<div class="ph photo" style="height:${h}px"><span class="pl">${word}</span></div>`;
const hair = '<div style="border-top:1px solid var(--line)"></div>';
/** A page's body: ONE wrapper that never shrinks, so a hero or a picture block keeps its height while the page scrolls. */
const page = (parts, extra = 'flex:none') => `<div class="col-g" style="${extra};gap:20px">${parts.join('')}</div>`;
/** A stand-in for a QR code: the house QR icon in a box. Never a hand-drawn code. */
const qr = (s = 96) => `<span style="flex:none;width:${s}px;height:${s}px;display:grid;place-items:center;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);color:var(--ink)">${ic('qr-code', Math.round(s * 0.66))}</span>`;
/** A fold that opens and closes by itself (a native disclosure). */
const fold = (word, body) => `<details style="border-bottom:1px solid var(--line)"><summary style="padding:14px 0;cursor:pointer"><b>${word}</b></summary><div class="col-g" style="padding-bottom:14px">${body}</div></details>`;
const versus = (pairs) => `<div>${pairs.map(([them, us]) => `<div style="display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:center;padding:12px 0;border-top:1px solid var(--line)"><span class="q">${them}</span>${ic('arrow-right', 14)}<b>${us}</b></div>`).join('')}</div>`;
const numbered = (items) => sec(...items.map(([n, t, d, pic]) => `<div class="card" style="overflow:hidden">${photo(pic, 130)}<div style="padding:12px 14px 14px"><span class="q">${n}</span><div class="h3">${t}</div>${d ? q(d) : ''}</div></div>`));

// ───────── names of the step groups (one name everywhere, so every screen agrees) ─────────
const PH = `${P}ph`; //      the phone leg: 1 your face step · 2 a friend's face step · 3 the camera
const CR = `${P}cr`; //      the demo credits: step n has CAP - (n - 1) left; step CAP + 1 has none
const TG = `${P}tag`; //     the camera's Tag scanner: 1 off · 2 on
const GRID = `${P}grid`; //  the camera's grid: 1 off · 2 on
const MODE = `${P}mode`; //  Photo | Snippet
const LENS = `${P}lens`; //  Selfie | Main
const ZOOM = `${P}zoom`; //  .5× | 1× | 2×
const DIM = `${P}dim`; //    the room: 2D | 3D
const ROOM = `${P}room`; //  the 3D room: 1 not loaded · 2 open
const WALK = `${P}walk`; //  Walk in: 1 still · 2 playing
const VO = `${P}vo`; //      View only: 1 closed · 2 open
const TBL = `${P}tbl`; //    which table's seats show
const G3 = `${P}3dg`; //     which seated guest's code was made
const LEG = `${P}3dl`; //    the 3D phone leg: 1 greeting · 2 at the seat · 3 walking around
const LIVE = `${P}pn`; //    the Live Watch demo: 1 before · 2 live

// ══════════════════════════════════════ 1 · /sample: the one sample event ══════════════════════════════════════
const leftToPay = (s) => s.agreed - s.paid;
const supRow = (s) =>
  row({
    t: s.n,
    s: s.cat,
    e: s.s === 'Booked' ? `${st('Booked', 'ok')}<br>${leftToPay(s) ? `${K.peso(leftToPay(s))} left` : 'Paid in full'}` : s.s === 'Quote in' ? `${st('Quote in', 'warn')}<br>${K.peso(s.quote)}` : st(s.s, 'q'),
  });
const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
const sampleBody = page([
  sec(
    `<div class="rowf">${st('Sample event', 'acc')}<span class="sp"></span><span class="q">${S.daysToGo} days to go</span></div>`,
    `<h1 class="hero-n">${S.event}</h1>`,
    q(`${S.type} · ${S.date} · ${S.venue}, ${S.city}`),
    p('A wedding in preparation, with sample suppliers and sample money. Nothing you do here is saved.'),
  ),
  sec(
    lab('Look around as'),
    rows(
      a(row({ t: 'Open the sample event', s: wrap('As Carmina and Paolo: guests, suppliers, budget and the day.'), lead: ic('calendar-heart'), chev: true }), K.go('host:Today')),
      a(row({ t: 'See it as a guest', s: wrap('As Ana Reyes, a guest with a plus-one: her pass, her seat and the day’s schedule.'), lead: ic('ticket'), chev: true }), K.go('guest:Event Hub')),
    ),
  ),
  sec(
    lab('Try it in this event'),
    rows(
      a(row({ t: 'Try the Papic camera', s: wrap('Two phones, one set of demo credits. Photos save to your phone.'), lead: ic('camera'), chev: true }), K.open(`${P}papic-demo`)),
      a(row({ t: 'Walk the room in 3D', s: wrap('This event’s seat plan, standing up as a room.'), lead: ic('box'), chev: true }), K.open(`${P}3d-demo`)),
    ),
    `<div class="rowf" style="flex-wrap:wrap">${link('What Papic is', K.open(`${P}papic`))}${link('What 3D Plan is', K.open(`${P}pa3d`))}</div>`,
  ),
  sec(
    lab('In this sample'),
    `<div class="card pad">${kv('Guests invited', K.count(`${P}guests`))}${kv('Guests coming', K.count(`${P}guests`, 'coming'))}${kv('Ceremony', S.schedule[1][0])}${kv('Reception', S.schedule[3][0])}</div>`,
  ),
  sec(lab('Sample suppliers'), rows(...S.suppliers.map(supRow))),
  sec(
    lab('Sample money'),
    `<div class="card pad">${kv('Budget', K.peso(S.money.target))}${kv('Agreed with suppliers', K.peso(S.money.agreed))}${kv('Paid', K.peso(S.money.paid))}${kv('Still to pay', K.peso(S.money.stillOwed))}</div>`,
    q('Sample suppliers and sample money. No real supplier, no real payment.'),
  ),
  sec(
    lab('Demo links a phone opens · prototype only'),
    rows(
      a(row({ t: 'Papic demo: the second phone', s: wrap('The link a scanned Papic code opens.'), chev: true }), K.next(PH, 2), K.set(`${P}st-friend`, 'Joined', 'acc'), K.open(`${P}papic-phone`)),
      a(row({ t: '3D demo: a guest’s code', s: wrap('The link in a seated guest’s code.'), chev: true }), K.next(LEG, 1), K.open(`${P}3d-link`)),
      a(row({ t: 'Live Watch demo: a phone camera', s: wrap('The link a scanned Live Watch code opens.'), chev: true }), K.next(LIVE, 1), K.open(`${P}panood-demo`)),
    ),
  ),
]);

// ══════════════════════════════════════ 2 · the Papic demo (/papic/try forwards here) ══════════════════════════════════════
const CAP = 5; // the demo credits (owner, 6 Dec). ONE count for both phones; the build reads it from DEMO_SHOT_CAP.
const STEPS = Array.from({ length: CAP + 1 }, (_, i) => i + 1); // credit steps 1 … CAP + 1
const leftAt = (n) => CAP - (n - 1);
const creditWord = (n) => `${n} demo credit${n === 1 ? '' : 's'} left`;
const LOOKS = [
  ['Orig', 'Clean &amp; true — a touch more pop'],
  ['Retro', 'Warm film, matte shadows, fine grain'],
  ['Mono', 'Rich black &amp; white, bright skin'],
  ['Cine', 'Teal &amp; orange, soft bloom, widescreen'],
  ['Lomo', 'Lo-fi toy camera — saturated, leaky'],
];
const WHO = ['You', 'You · A friend', 'A friend', 'You · A friend', 'You'];
const shots = (n, cols = 3) => `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px">${WHO.slice(0, n).map((w) => `<div class="ph photo" style="aspect-ratio:1"><span class="pl">${w}</span></div>`).join('')}</div>`;
const openPhone = (which) => [K.next(PH, which === 'you' ? 1 : 2), K.set(`${P}st-${which}`, 'Joined', 'acc'), K.open(`${P}papic-phone`)];
const code = (word, which, pressable) =>
  `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center">${pressable ? a(qr(120), 'role="button"', label(`Open the camera as ${word}`), ...openPhone(which)) : qr(120)}<b>${word}</b>${a(st('Ready to scan', 'q'), `id="${P}st-${which}"`)}</div>`;
const papicDemoBody = page([
  sec('<h1 class="hero-n">Try it with whoever is next to you.</h1>', p('Two codes, two phones. Scan one each. No app, no sign-up.')),
  `<div class="card pad col-g">
<div style="display:flex;justify-content:center;gap:24px">${code('You', 'you', false)}${code('A friend', 'friend', true)}</div>
${a(btn('Open the camera on this phone', { icon: 'camera', rank: 'main', cls: 'cta' }), ...openPhone('you'))}
<div class="rowf" style="justify-content:center;flex-wrap:wrap">${a(btn('Copy a friend’s link', { icon: 'link' }), K.toast('Link copied'))}</div>
${q('A second phone joins by scanning the code or opening the link. Prototype: tap the friend’s code to be that phone.', 'text-align:center')}
</div>`,
  `<div class="card pad col-g">
${STEPS.map((n) => K.step(CR, n, `<div class="rowf" style="align-items:baseline"><b class="hero-n">${leftAt(n)}</b><span>demo credit${leftAt(n) === 1 ? '' : 's'} left</span></div>`)).join('')}
${q('One count, shared by both phones. A photo from either phone takes one.')}
${hair}
<div class="rowf"><span style="flex:1">Look</span>${K.select({ id: `${P}look`, options: LOOKS.map(([l]) => l), views: `${P}look` })}</div>
${LOOKS.map(([l, blurb], i) => K.view(`${P}look`, l, q(blurb), i === 0)).join('')}
</div>`,
  sec(
    lab('Photos from the phones'),
    ...STEPS.map((n) => K.step(CR, n, n === 1 ? q('No photos yet. Take one from a phone.') : shots(n - 1))),
    p('<b>Nothing here is kept.</b> Photos go straight to the phone that took them.'),
    q('These codes are new every time this page opens.'),
  ),
  [CAP + 1].map((n) => K.step(CR, n, `<div class="card pad col-g">${h2('This demo’s credits have run out.')}${q('Everybody here shares one set of credits. Your photos are on your phones.')}<div class="rowf" style="flex-wrap:wrap">${a(btn('Start an event', { icon: 'plus' }), K.open('user-start'))}${a(btn('Open a new demo', { icon: 'rotate-ccw' }), K.next(CR, 1), K.toast(`A new demo: ${creditWord(CAP)}`))}</div></div>`)).join(''),
  `<div>${q('This is the real thing, in miniature.')}${link('See what Papic does', K.open(`${P}papic`))}</div>`,
]);

// ───────── the phone leg (/papic/demo/[token]): THE ONE PAPIC CAMERA in a demo mode, with the real face step ─────────
// The camera is a dark surface in light and in dark, as shipped. Drawn with the house tokens turned over: ink behind, page in front.
const GLASS = 'background:var(--scrim);color:var(--page);border:1px solid var(--ink3)';
const camIb = (icon, ...attrs) => a(ib(icon), `style="${GLASS}"`, ...attrs);
const camPill = (html, icon = '') => `<span style="display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border-radius:var(--r-full);${GLASS}">${icon ? ic(icon, 14) : ''}<small>${html}</small></span>`;
const fill = 'flex:1;min-height:0;display:flex;flex-direction:column';
const camStep = (n, html) => a(K.step(PH, n, html), `style="${fill}"`);

const faceStep = (n, who, which) => {
  const AG = `${P}ag-${which}`;
  const tick = (on) =>
    `<div class="rowf" style="min-height:44px;gap:12px"><span class="rowf" style="flex:1;gap:12px" role="checkbox" aria-checked="${on}" ${K.next(AG, on ? 1 : 2)}>${ic(on ? 'square-check' : 'square', 22)}<span>I’m 18+ and agree to face tagging</span></span>${a(ib('info'), K.toast('Your face is for this demo only. It is forgotten when you close the tab.'), label('About face tagging'))}</div>`;
  return camStep(
    n,
    `<div style="display:flex;align-items:flex-start;gap:12px;padding:12px 16px 14px">${camIb('x', K.next(PH, 3), K.toast('No face added. Your photos still save to this phone.'), label('Not now'))}<div style="flex:1;min-width:0;padding-right:52px;text-align:center"><div class="h2">Find you in photos?</div><small>Papic tags you whenever you’re in a photo.</small></div></div>
<div style="position:relative;flex:1;min-height:250px;display:grid;place-items:center;background:var(--ink2)"><span style="width:180px;height:236px;border-radius:50%;border:2px solid var(--page)"></span><small style="position:absolute;left:16px;bottom:12px">Front camera · starts on the tick</small></div>
<div style="display:flex;flex-direction:column;gap:8px;padding:16px 20px 20px;border-radius:var(--r-lg) var(--r-lg) 0 0;background:var(--card);color:var(--ink)">
<div class="lab">${who}</div>
${stepG(AG, 1, tick(false), a(btn('Take selfie', { icon: 'camera', rank: 'main', cls: 'cta off' }), K.toast('Tick to continue')), q('Tick to continue', 'text-align:center'))}
${stepG(AG, 2, tick(true), a(btn('Take selfie', { icon: 'camera', rank: 'main', cls: 'cta' }), K.next(PH, 3), K.set(`${P}st-${which}`, 'Face added', 'ok'), K.toast('Face added for this demo')), q('The selfie is not saved.', 'text-align:center'))}
</div>`,
  );
};

const ROUND = 'width:72px;height:72px;border-radius:var(--r-full);border:4px solid var(--page);display:grid;place-items:center;background:var(--scrim);color:var(--page)';
const shutter = (n) => `<span role="button" ${label('Take a photo')} ${K.next(CR, n + 1)} ${K.toast(n === CAP ? 'Saved to this phone. That was the last demo credit.' : 'Saved to this phone')} style="${ROUND}">${ic('camera', 26)}</span>`;
const shutterRest = `<span aria-disabled="true" style="${ROUND};opacity:.4">${ic('camera', 26)}</span>`;
const lastShot = (n) => `<span role="button" ${label('My shots')} ${K.open(`${P}papic-shots`)} style="width:48px;height:48px;border-radius:var(--r-sm);border:2px solid var(--page);display:grid;place-items:center;background:var(${n === 1 ? '--scrim' : '--ink3'});color:var(--page)">${n === 1 ? ic('image', 20) : ''}</span>`;
const tagLook = 'display:flex;flex-direction:column;align-items:center;gap:4px;width:76px;text-align:center';
const tagRound = (on) => `<span style="width:48px;height:48px;border-radius:var(--r-full);display:grid;place-items:center;${on ? 'background:var(--page);color:var(--ink)' : GLASS}">${ic('scan-line', 20)}</span>`;
const tagBtn =
  K.step(TG, 1, `<span role="button" ${K.next(TG, 2)} ${K.set(`${P}tag-chip`, 'Looking for a code…')} style="${tagLook}">${tagRound(false)}<small>Tag who’s in it</small></span>`) +
  K.step(TG, 2, `<span role="button" ${K.next(TG, 1)} style="${tagLook}">${tagRound(true)}<small>Done tagging</small></span>`);
const controls = (n) =>
  K.step(
    CR,
    n,
    `<div style="display:grid;grid-template-columns:76px 1fr 76px;align-items:center;justify-items:center;min-height:84px"><span style="justify-self:start">${lastShot(n)}</span><span>${n > CAP ? shutterRest : `${K.view(MODE, 'Photo', shutter(n), true)}${K.view(MODE, 'Snippet', shutterRest)}`}</span><span>${n === 1 ? '' : tagBtn}</span></div>`,
  );
const gridLines = a(K.step(GRID, 2, Array.from({ length: 9 }, () => '<span style="border:1px solid var(--line)"></span>').join('')), 'style="position:absolute;inset:0;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);pointer-events:none"');
const scanner = `<div style="display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center">
<div><b>Tag who’s in it</b><br><small>Point at your friend’s code on the big screen</small></div>
<span role="button" ${label('Read the code in the window')} ${K.set(`${P}tag-chip`, 'Your friend tagged')} style="width:168px;height:168px;border:3px solid var(--page);border-radius:var(--r-md);display:grid;place-items:center;background:var(--scrim);color:var(--page)">${ic('qr-code', 92)}</span>
${camPill(`<span id="${P}tag-chip">Looking for a code…</span>`)}
<small>Prototype: tap the window to read the code.</small>
</div>`;
const ranOut = `<div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:8px 16px;text-align:center">${ic('image', 30)}<div class="h2">This demo’s credits have run out.</div><small>Everybody here shares one set of credits.</small><small>Your photos are on your phone. Setnayan kept none.</small>
<div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:8px">${a(btn('Start an event', { icon: 'plus', rank: 'main' }), K.open('user-start'))}${a(link('Open a new demo', K.next(CR, 1), K.toast(`A new demo: ${creditWord(CAP)}`)), 'style="color:var(--page)"')}</div></div>`;
const camera = camStep(
  3,
  `<div style="display:flex;align-items:center;gap:8px;padding:12px 16px">${camIb('x', K.close(), label('Leave the camera'))}<span class="sp"></span>${camPill(STEPS.map((n) => stepI(CR, n, n > CAP ? 'No demo credits left' : creditWord(leftAt(n)))).join(''), 'image')}</div>
<div style="position:relative;flex:1;min-height:330px;display:flex;flex-direction:column;gap:10px;padding:12px;background:var(--ink2)">
${gridLines}
<div class="rowf">${K.step(GRID, 1, camIb('grid-3x3', K.next(GRID, 2), label('Show the grid')))}${K.step(GRID, 2, a(ib('grid-3x3', 'fill'), K.next(GRID, 1), label('Hide the grid')))}<span class="sp"></span>${K.pills(LENS, ['Selfie', 'Main'], 'Main')}</div>
${K.step(TG, 1, `<small>${inl(K.view(LENS, 'Main', 'Back camera', true))}${inl(K.view(LENS, 'Selfie', 'Front camera'))} · ${inl(K.view(ZOOM, '.5×', '.5×'))}${inl(K.view(ZOOM, '1×', '1×', true))}${inl(K.view(ZOOM, '2×', '2×'))}</small>`)}
${K.step(TG, 2, scanner)}
${K.step(CR, CAP + 1, ranOut)}
<span class="sp"></span>
<div style="display:flex;justify-content:center">${K.pills(ZOOM, ['.5×', '1×', '2×'], '1×')}</div>
</div>
<div style="display:flex;flex-direction:column;gap:10px;padding:12px 16px 20px">
<div style="text-align:center"><small>${K.view(MODE, 'Photo', 'Each photo saves straight to this phone. Setnayan keeps none.', true)}${K.view(MODE, 'Snippet', 'A Snippet is a ten-second video. This demo takes photos only.')}</small></div>
<div class="rowf" style="justify-content:flex-end">${K.pills(MODE, ['Photo', 'Snippet'])}${camIb('info', K.toast('Photo: one still. Snippet: a ten-second video.'), label('About Photo and Snippet'))}</div>
${STEPS.map(controls).join('')}
</div>`,
);
const papicPhoneBody = `<div style="flex:1 0 auto;margin:-12px -16px -16px;display:flex;flex-direction:column;background:var(--ink);color:var(--page)">${faceStep(1, 'Your phone', 'you')}${faceStep(2, 'A friend’s phone', 'friend')}${camera}</div>`;

const papicShotsBody = STEPS.map((n) => K.step(CR, n, n === 1 ? sec(h2('No shots yet.'), q('Take one with the round button. It saves to this phone.')) : sec(shots(n - 1), q('Saved to this phone. Setnayan keeps none of them.')))).join('');

// ══════════════════════════════════════ 3 · the 3D demo (/pa3d/try forwards here) ══════════════════════════════════════
// The same seat plan as the sample event: tables and seats come from K.SAMPLE.guests. The room copies the host's 3D room.
const TABLES = [...new Set(S.guests.map((g) => g.table).filter(Boolean))].sort();
const SEATED = S.guests.filter((g) => g.table).flatMap((g) => [{ n: g.n, table: g.table, line: g.role || `${g.side}’s side`, mark: st('Confirmed', 'ok') }, ...(g.plus ? [{ n: g.plus, table: g.table, line: `Coming with ${g.n}`, mark: st('+1 held', 'q') }] : [])]);
const seatNo = (n) => SEATED.findIndex((g) => g.n === n) + 1;
const who3d = (fn) => SEATED.map((g, i) => stepI(G3, i + 1, fn(g))).join('');
const openCode = (n) => [K.next(G3, seatNo(n)), K.open(`${P}3d-code`)];
const REPLY = { coming: ['Coming', 'ok'], noreply: ['No reply yet', 'warn'], toinvite: ['Not invited yet', 'q'], declined: ['Declined', 'q'] };
const tableList = (t) => K.list(`${P}t-${t.replace(/\D+/g, '')}`, SEATED.filter((g) => g.table === t).map((g) => K.item(a(row({ t: g.n, s: g.line, e: g.mark, chev: true }), ...openCode(g.n)))));
const allList = K.list(
  `${P}guests`,
  S.guests.map((g) =>
    K.item(g.table ? a(row({ t: g.n, s: g.plus ? `${g.table} · with ${g.plus}` : g.table, e: st(...REPLY[g.s]), chev: true }), ...openCode(g.n)) : row({ t: g.n, s: 'Not seated yet', e: st(...REPLY[g.s]) }), { s: g.s }),
  ),
);
const unseated = K.list(`${P}t-none`, S.guests.filter((g) => !g.table && g.s !== 'declined').map((g) => K.item(row({ t: g.n, s: `${g.side}’s side`, e: st(...REPLY[g.s]) }))), { emptyWord: 'Everyone has a seat.' });
const TBL_OPTS = ['All tables', ...TABLES, 'Not seated yet'];
const roomTool = (icon, word, ...acts) => a(btn(word, { icon }), 'style="flex:1;min-width:0;padding:0 8px"', ...acts);
const flip = (name, off, on) => K.step(name, 1, a(btn(off), K.next(name, 2))) + K.step(name, 2, a(btn(on), K.next(name, 1)));
const room3d = `<div class="ph" style="height:340px;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;padding:12px">
<span class="pl" style="top:10px;bottom:auto">The 3D room · ${S.event}’s seat plan</span>
<div style="display:flex;justify-content:space-between">${a(ib('chevron-left', 'fill'), K.toast('Turned left'), label('Turn left'))}${a(ib('chevron-right', 'fill'), K.toast('Turned right'), label('Turn right'))}</div>
${K.step(WALK, 2, `<div class="rowf" style="flex-wrap:wrap">${flip(`${P}wa`, 'Walk around', 'Exit walk')}${flip(`${P}we`, 'Walk everyone in', 'Clear the room')}</div>`)}
<div style="display:flex;gap:8px">${roomTool('navigation', 'Guide me', K.toast('Guiding Ana Reyes to Table 1'))}${a(K.step(WALK, 1, roomTool('play', 'Walk in', K.next(WALK, 2))), 'style="flex:1;min-width:0;display:flex"')}${a(K.step(WALK, 2, roomTool('square', 'Stop', K.next(WALK, 1))), 'style="flex:1;min-width:0;display:flex"')}${a(K.step(VO, 1, roomTool('eye', 'View only', K.next(VO, 2))), 'style="flex:1;min-width:0;display:flex"')}${a(K.step(VO, 2, roomTool('eye', 'Close', K.next(VO, 1))), 'style="flex:1;min-width:0;display:flex"')}</div>
</div>`;
const viewCard = `<div class="card pad col-g">${q('Editing happens in 2D — tables, seats and the floor.')}<div class="lab">Show</div><div class="card rows">${K.sw({ label: 'Tablecloths', on: true })}${K.sw({ label: 'Centerpieces', on: true })}${K.sw({ label: 'Colours', sub: 'Their mood board, on the linens and the light', on: true })}</div>${q('Only on this screen. Nothing is saved.')}${q('Drag to look around · pinch or scroll to zoom.')}<div class="rowf" style="flex-wrap:wrap;gap:4px 12px">${st('Confirmed', 'ok')}${st('Pending / maybe', 'warn')}${st('+1 held', 'q')}</div></div>`;
const view3d =
  stepG(ROOM, 1, `<div class="ph" style="height:300px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center">${a(btn('Step inside', { rank: 'main' }), K.next(ROOM, 2), K.toast('Standing up the room…'))}${q('Loads on tap · no sign-up')}</div>`) +
  stepG(ROOM, 2, room3d, K.step(VO, 2, viewCard), q('Drag sideways or tap the arrows to look around. Tap anyone seated below to open the room from their seat.'));
const view2d = sec(
  `<div class="card pad col-g"><div class="lab">The seat plan · 2D</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${TABLES.map((t) => `<div style="aspect-ratio:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:var(--r-full);background:var(--tile)"><b>${t}</b><span class="q">${K.count(`${P}t-${t.replace(/\D+/g, '')}`)} seated</span></div>`).join('')}</div></div>`,
  q('The sample plan is read only. Nothing a visitor does here is saved.'),
);
const demo3dBody = page([
  sec(lab('3D Plan · live demo'), '<h1 class="hero-n">Stand in a sample reception.</h1>', p(`This is ${S.event}’s sample room: their tables, their seats, their colours. Walk it, or tap anyone seated to open the room from that guest’s own chair.`)),
  `<div class="rowf">${K.pills(DIM, ['2D', '3D'], '3D')}<span class="sp"></span>${K.select({ id: `${P}tbl-pick`, options: TBL_OPTS, views: TBL })}</div>`,
  K.view(DIM, '3D', view3d, true),
  K.view(DIM, '2D', view2d),
  sec(
    lab('Who sits there'),
    K.view(TBL, TBL_OPTS[0], allList, true),
    ...TABLES.map((t) => K.view(TBL, t, tableList(t))),
    K.view(TBL, 'Not seated yet', unseated),
  ),
  `<div>${q('This is what 3D Plan does with your own seating plan.')}<div class="rowf" style="flex-wrap:wrap">${link('Read what it’s for', K.open(`${P}pa3d`))}${link('Start planning free', K.open('user-start'))}</div></div>`,
]);

const code3dBody = `<div class="rowf" style="gap:16px;align-items:flex-start">${qr(104)}<div class="col-g" style="flex:1;min-width:0;gap:6px"><div class="h2">${who3d((g) => g.n)}</div><div class="q">${who3d((g) => g.table)}</div>${p('Point your phone at this and the room opens from their seat. This is exactly what a guest gets.')}</div></div>${q('A new code every tap.')}`;

// ───────── the 3D phone leg (/3d_plan/demo/[token]): a link that works goes straight into the room as that guest ─────────
const say = (icon, word) => `<div class="rowf" style="justify-content:center"><b class="rowf">${ic(icon, 16)}<span>${word}</span></b></div>`;
const link3dBody = `<div class="col-g" style="flex:1 0 auto"><div class="ph" style="flex:1;min-height:320px"><span class="pl">The 3D room · ${S.event}’s seat plan</span></div>
${stepG(LEG, 1, `<div style="text-align:center">Hi ${who3d((g) => `<b>${g.n}</b>`)}. This is ${S.event}’s room.</div>`, a(btn('Where am I seated?', { rank: 'main', cls: 'cta' }), K.next(LEG, 2), K.toast('Walking you in…')), a(btn('Walk around', { icon: 'footprints', cls: 'cta' }), K.next(LEG, 3)))}
${stepG(LEG, 2, say('map-pin', `You’re at ${who3d((g) => g.table)}`), q('A sample guest, on a sample table. Guests get this on the day when their hosts share the seat plan.', 'text-align:center'), a(btn('Walk around', { icon: 'footprints', cls: 'cta' }), K.next(LEG, 3)))}
${stepG(LEG, 3, say('footprints', 'Tap the floor to walk · swipe to look around'), q('Tap a booth to meet the supplier.', 'text-align:center'), a(btn(`Back to my seat · ${who3d((g) => g.table)}`, { icon: 'map-pin', rank: 'main', cls: 'cta' }), K.next(LEG, 2)))}</div>`;

// ══════════════════════════════════════ 4 · /panood/demo/[token]: the Live Watch demo link ══════════════════════════════════════
const player = (word) => `<div class="ph" style="aspect-ratio:16/9"><span class="pl" style="top:10px;bottom:auto">${word}</span></div>`;
const panoodBody =
  stepG(
    LIVE,
    1,
    `<div class="rowf" style="justify-content:center">${ic('video', 28)}</div>`,
    '<h1 class="hero-n" style="text-align:center">Become a live camera</h1>',
    p('This is a live demo of the Setnayan Live Watch control room: no sign-up, no real event. Your phone’s camera and sound stream straight to the control room on your computer.'),
    p('<b>Live only, nothing recorded:</b> no video or audio is saved anywhere, ever.'),
    player('Preview · your camera is off'),
    a(btn('Allow camera + mic &amp; go live', { icon: 'video', rank: 'main', cls: 'cta' }), K.next(LIVE, 2), K.toast('You are live')),
  ) +
  stepG(
    LIVE,
    2,
    `<div class="rowf" style="justify-content:center">${ic('radio', 22)}<h1 class="hero-n">You’re Camera 1</h1></div>`,
    p('Connected — you’re live in the control room. Point your phone at anything.'),
    player('● Live'),
    `<div class="card pad">${q('Live camera — nothing recorded. Close this page and the feed is gone.')}</div>`,
  );

// ══════════════════════════════════════ 5 · /papic: the public page of Papic ══════════════════════════════════════
const tickLine = (word) => `<div class="rowf" style="align-items:flex-start">${ic('check', 16)}<span style="color:var(--ink2)">${word}</span></div>`;
const PAPIC_VS = [
  ['A shared link everyone digs through', 'Each guest’s own Memories, sorted as you shoot'],
  ['Photos only', 'Photos and Snippets — ten-second candid videos'],
  ['You scroll to find yourself', 'Your photos find you'],
  ['A separate site that expires', 'Lives on your own Event Hub'],
  ['Someone always ends up in a photo they hate', 'Anyone can ask to disappear'],
];
const PAPIC_SPOT = [
  ['Everyone shoots', 'Your guests are the crew', 'Every guest shoots from their own phone — no app, no account, just a code.'],
  ['Tagging', 'Every photo finds its people', 'Hold a place card in frame for one guest, or a table sign for the whole table. Nobody types a name all night.'],
  ['Snippets', 'Ten seconds of sound and movement', 'A Snippet is the toast, the laugh, the entrance — the one thing a photograph cannot keep.'],
  ['Memory lane', 'The night, on the venue screen', 'Open it on whatever the venue has, type the short code once, and the night plays there as it happens.'],
  ['Each guest’s own', 'Everybody goes home with theirs', 'Each guest gets their own Memories, and can turn them into a short video set to music.'],
  ['For life', 'Every photo kept for life', 'Full-size originals are kept for a period set by your plan, then a 720p copy of every photo is kept for life.'],
];
const PAPIC_MORE = [
  ['Face tagging', 'A guest adds a selfie once and their photos find them. Anyone who skips it is never matched.'],
  ['Face blocking', 'Anyone can ask not to be shown. We blur the picture itself.'],
  ['Nothing unscreened is ever shown', 'Every photo is checked before it can appear.'],
  ['Photo challenges', 'Little missions for the room: a written library, or write your own.'],
  ['Video greetings', 'Ask your guests to leave a short message on camera.'],
  ['Challenges your suppliers suggest', 'Your photographer can propose one. Nothing appears until you approve it.'],
  ['A recap page', 'The event gathered into one page you can send.'],
  ['A keepsake magazine', 'Your photographs laid out to print, with your guests’ words beside them.'],
  ['Life flash', 'The whole story, cut short and set to music.'],
  ['A thank-you film', 'Made from the night and addressed to the people who came.'],
  ['Memories that read in chapters', 'Grouped by how far from the day each photo was taken.'],
  ['A copy in your own Google Drive', 'Connect it and your originals land there too.'],
  ['Posters and place cards you can print', 'The codes come ready to put on the tables.'],
  ['It works with no signal', 'Photos wait on the phone and send themselves when the signal comes back.'],
  ['Start months early', 'Cameras can open well before the day.'],
  ['Five looks', 'Pick how the night is graded and every camera follows.'],
  ['You moderate', 'Anything can be taken down, by you, at any time.'],
  ['Decide who sees the shared Memories', 'Open them to your guests or keep them to yourselves.'],
  ['Your suppliers’ photos, on your terms', 'What they hand over reaches you, and you say what happens to it.'],
  ['Add your own', 'Your photographs and videos go into the same library as everyone else’s.'],
];
const PAPIC_FAQ = [
  ['What is a credit?', 'A credit is one photograph — that is the whole meter. A video costs by its length instead: the longer it runs the more it takes. The cameras, Memory lane, Memories and keeping it all cost nothing. Credits are per event, and they are not a subscription.'],
  ['Do guests need an app?', 'No app and no account. A code and a browser is the whole thing.'],
  ['Will we get all the photos?', 'Always — tagged or not, and whether or not the person in it asked to be hidden.'],
  ['What happens to the photos after the event?', 'Every photo is kept for life, with nothing to renew. Full-size originals are kept for a period set by your plan, then a 720p copy of every photo is kept for life.'],
  ['What if the venue has no signal?', 'Shooting still works. Photos are held on the phone and send themselves when the signal comes back.'],
  ['Can someone opt out of face matching?', 'Yes. A guest who never adds a selfie is never matched at all, and anyone can ask not to be shown. Face data is deleted on request, and automatically three months after the event.'],
  ['Will this upset our photographer?', 'It shouldn’t — Papic is not pointed at the work they do. Your photographer composes the shots that matter, and Papic covers the rest of the room while they do it.'],
  ['How long can we shoot for?', 'Cameras can open months before the day, so the engagement shoot and the rehearsal are already in there.'],
];
const papicBody = page([
  pubHero({ h1: 'Every guest goes home with their own photos.', photo: 'A toast, from a guest’s own seat', short: true }),
  sec(tickLine('Many bookings come with free Papic photos as a Setnayan gift.'), tickLine('No app. No account.'), tickLine('Yours for life.')),
  `<div class="card pad col-g">${lab('Try it in the sample event')}${h2('Two codes. Two phones. Right now.')}${p('Scan one each, with someone next to you. Each phone reads its own face, and the photos you take of each other come back knowing who is in them.')}<div style="display:flex;justify-content:center;gap:24px">${qr(88)}${qr(88)}</div>${q('Sending this to someone? This address opens straight to the codes.')}<div>${link('setnayan.com/papic/try', K.open(`${P}papic-demo`))}</div></div>`,
  sec(lab('The app itself'), h2('This is all of it.'), `<div class="rowf" style="gap:16px;align-items:center"><div class="ph" style="flex:none;width:110px;height:200px"><span class="pl">The camera, running</span></div>${p('There is nothing to install and nothing to set up. A guest points their phone at a code and the camera is already open — <b>this is the whole thing they ever see.</b>')}</div>`),
  numbered([
    ['01', 'Your guests become the crew', '', 'A toast, from a guest’s seat'],
    ['02', 'Every photo finds its people', 'Hold a guest’s place card — or a table sign, for everyone at that table — in frame, and those photos sort straight into their own Memories.', 'A printed card on the table'],
    ['03', 'Everyone goes home with theirs', '', 'A guest, mid-laugh'],
  ]),
  q('By the end of the night nobody has one album. Everybody has their own.'),
  sec(
    h2('On your own page, not on ours'),
    p('Papic is a part of the Event Hub you already have — the same page holding your details and your RSVP. There is no second page, and nothing to send anyone twice.'),
    `<div class="card" style="overflow:hidden"><div style="padding:14px 16px;border-bottom:1px solid var(--line)"><b>${S.event}</b>${q(`${S.date} · ${S.city}`)}<div class="rowf" style="gap:16px;margin-top:8px"><span class="q">Details</span><span class="q">RSVP</span><span class="q">Seating</span><b>Photos</b></div></div><div class="col-g" style="padding:16px">${lab('Memory lane')}${shots(3)}${lab('Memories of you — so far')}${shots(3)}${q('Tap <b>Not me</b> on any photo that isn’t you, and it leaves your Memories.')}${q('These are yours to keep. Every photo is kept for life.')}</div></div>`,
  ),
  sec(h2('Not a shared photo dump'), p('A photo wall gives everyone one pile to scroll. Papic gives each guest their own night back.'), versus(PAPIC_VS)),
  sec(
    h2('Two ways to run it'),
    `<div class="card pad col-g"><div class="h3">Give a camera its own credits</div>${q('Set aside some of your credits for the few friends or family you trust — theirs alone, all night, on their own code. You can take back whatever they don’t use.')}</div>`,
    `<div class="card pad col-g"><div class="h3">Let the whole room shoot</div>${q('Everything you haven’t set aside stays in one shared pot, and every guest shoots from their own phone. You can decide how many credits one guest may spend. Whatever a guest doesn’t use is still there for everyone else.')}</div>`,
  ),
  sec(
    h2('What it costs'),
    `<div class="card pad col-g">${p('A credit is <b>one photograph</b>. That is the whole meter — you spend a credit when someone takes a picture.')}${kv('Credits', `from ${K.price()}`)}${q('Credits are per event, and they are not a subscription. You buy them once, and what you don’t spend stays with that event.')}</div>`,
    `<div class="rowf" style="flex-wrap:wrap">${q('Every amount is repeatable, and nothing here renews.')}${link('See every amount', K.go('user:Pricing'))}</div>`,
  ),
  sec(
    h2('Everything it does'),
    q('Credits are the only thing you ever pay for. All of this comes with them.'),
    ...PAPIC_SPOT.map(([chip, t, d]) => `<div class="card pad col-g" style="gap:6px"><div><span class="badge">${chip}</span></div><div class="h3">${t}</div>${q(d)}</div>`),
    `<div>${hair}${fold('Everything else it does', rows(...PAPIC_MORE.map(([t, d]) => row({ t, s: wrap(d) }))))}</div>`,
  ),
  sec(h2('Questions, answered'), `<div>${hair}${PAPIC_FAQ.map(([qq, an]) => fold(qq, q(an))).join('')}</div>`),
  q('Papic lives on the Event Hub you already have, beside the guest list, the RSVP and the seating, and every photo it takes is kept for life.'),
]);

// ══════════════════════════════════════ 6 · /pa3d: the public page of 3D Plan ══════════════════════════════════════
const PA3D_PARTS = [
  ['Your mood board', 'The palette you chose dresses the whole room — linens, florals, the light.'],
  ['Your venue', 'The real shape of the space, doors and all — not a generic box.'],
  ['Your guest list', 'Everyone gets a seat, and their own code to walk in through.'],
];
const PA3D_VS = [
  ['A name in a list', 'Walks each guest to their own chair'],
  ['Your suppliers, nowhere on it', 'Their booths, standing in the room'],
  ['Colours you have to describe', 'Your mood board, on the linens and the light'],
  ['A layout', 'The whole look of the night, before it is built'],
  ['Printed once, then wrong', 'Changes the moment you move a table'],
];
const PA3D_FAQ = [
  ['Do I need to build the room from scratch?', 'No. 3D Plan builds on the seating plan you already make in Setnayan — your tables, your head table, your dance floor. Switch to the 3D view and your plan stands up into a room you can walk.'],
  ['Isn’t the seating plan enough on its own?', 'The seating plan is complete — you can run your whole wedding on it — and 3D Plan is free too. It is for when you want to feel the room before it’s real.'],
  ['What can I catch with it?', 'The things a flat chart hides — a sightline blocked by a pillar, a path too tight for the gown, a head table that reads smaller than you pictured.'],
  ['Can I show it to other people?', 'Yes. Walk your coordinator, your family, or your stylist through the exact room, so everyone pictures the same day before it arrives.'],
  ['Does my guest need anything special to view it?', 'No special device and no install — it runs right in the browser.'],
];
const pa3dBody = page([
  pubHero({ h1: 'Walk your reception before it’s built.', sub: 'This is the night. You get to stand in it first.', photo: 'A reception, laid and lit', short: true }),
  `<div class="card pad col-g">${lab('Try it in the sample event')}<div class="ph" style="height:150px;display:grid;place-items:center"><span class="pl">The 3D room · ${S.event}’s seat plan</span>${ic('box', 34)}</div>${q('The room opens in the sample event, with its tables and seats.')}${q('Sending this to someone? This address opens straight to the room.')}<div>${link('setnayan.com/pa3d/try', K.open(`${P}3d-demo`))}</div></div>`,
  sec(
    lab('Nothing new to build'),
    h2('Your reception, standing up from what you already made.'),
    p('Your seat plan is the floor. Everything else you have already filled in walks in with it.'),
    ...PA3D_PARTS.map(([t, d]) => `<div class="rowf" style="gap:14px;align-items:center"><div class="ph" style="flex:none;width:96px;height:72px"></div><div><div class="h3">${t}</div>${q(d)}</div></div>`),
    q('Turn <b>their colours</b> off and on in the room — that is the mood board, live, re-dressing the space.'),
  ),
  sec(lab('Beyond a printed seat plan'), h2('A chart says who sits where. A room shows them the night.'), versus(PA3D_VS)),
  sec(
    h2('It’s the plan you already made.'),
    numbered([
      ['01', 'Lay out your tables', 'The seating plan — free, in every wedding.', 'A laid reception table'],
      ['02', 'Stand the room up', 'Your flat plan becomes a room you can walk.', 'Table details'],
      ['03', 'Fix it before the day', 'The tight aisle. The blocked view. While it is still a plan.', 'A first dance'],
    ]),
  ),
  sec(photo('Guests raising a toast', 170), h2('Your guests find their own seat.'), p('No app, no account, no line at the entrance squinting at a board. Tap any seated guest in the sample room and you’ll get the exact code one of them would.')),
  sec(h2('Questions, answered'), `<div>${hair}${PA3D_FAQ.map(([qq, an]) => fold(qq, q(an))).join('')}</div>`),
]);

// ══════════════════════════════════════ the panels ══════════════════════════════════════
export const panels = [
  { id: 'user-sample', kind: 'page', title: 'Sample event', sub: 'Look around. Nothing is saved.', body: sampleBody, footer: a(btn('Start your own event', { icon: 'plus', rank: 'main', cls: 'cta' }), K.open('user-start')) },
  { id: `${P}papic-demo`, kind: 'page', title: 'Try Papic', sub: 'In the sample event · /papic/try forwards here', body: papicDemoBody },
  { id: `${P}papic-phone`, kind: 'page', title: 'Papic live demo', sub: 'The link a scanned code opens · the real camera', body: papicPhoneBody },
  { id: `${P}papic-shots`, kind: 'sheet', title: 'My shots', body: papicShotsBody },
  { id: `${P}3d-demo`, kind: 'page', title: '3D Plan demo', sub: 'In the sample event · /pa3d/try forwards here', body: demo3dBody },
  { id: `${P}3d-code`, kind: 'sheet', title: 'Their code', body: code3dBody, footer: a(btn('Or open it here', { icon: 'box', rank: 'main', cls: 'cta' }), K.next(LEG, 1), K.open(`${P}3d-link`)) },
  { id: `${P}3d-link`, kind: 'page', title: '3D Plan live demo', sub: 'The link in a seated guest’s code', body: link3dBody },
  { id: `${P}panood-demo`, kind: 'page', title: 'Live Watch demo', sub: 'The link a scanned code opens', body: panoodBody },
  { id: `${P}papic`, kind: 'page', title: 'Papic', sub: 'Guest photo Memories', body: papicBody, footer: a(btn('Try the Papic camera', { icon: 'camera', rank: 'main', cls: 'cta' }), K.open(`${P}papic-demo`)) },
  { id: `${P}pa3d`, kind: 'page', title: '3D Plan', sub: 'Walk your reception in 3D', body: pa3dBody, footer: a(btn('Step inside', { icon: 'box', rank: 'main', cls: 'cta' }), K.open(`${P}3d-demo`)) },
];
