// Draws day_template_2026-12-08_fable.html — one self-contained, script-free page.
//   node _src/gen.mjs <path to node_modules/lucide-react> [out.html]
// Icons are the real Lucide shapes (the app's one icon set). Photos, logos, names and dishes are SAMPLES.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useLucide, FIVE, BEFORE5, ALLUSED, heading, tk } from './kit.mjs';
import * as P from './pieces.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const lucidePath = process.argv[2];
const out = process.argv[3] ?? join(here, '..', 'day_template_2026-12-08_fable.html');
if (!lucidePath) throw new Error('usage: node gen.mjs <node_modules/lucide-react> [out.html]');
useLucide(lucidePath);
const { quick, ic, ph, head, saved, noSignal, sec, rows, fail, cover, nowc, ann, watch, where, sched, liveWall, liveTicket, meTicket, book, wall, sheet } = P;

const NEW = '<span class="new">New</span>';
const MOVED = '<span class="moved">Moves</span>';
const cap = (t) => `<p class="cap" style="margin:16px 0 4px;font-family:ui-monospace,Menlo,monospace;font-size:11px">${t}</p>`;
const annBar = P.annBar();
/** The first `n` stubs of a book, under the book's true count. */
const bookPart = (list, n) => `${heading(list.length)}<ul class="stubs">${list.slice(0, n).map((s) => tk(s)).join('')}</ul>`;
const coverSvg = () => cover().match(/<svg[\s\S]*?<\/svg>/)[0];

// ═══ LIVE ═══════════════════════════════════════════════════════════════════
const helpRow = rows([{ ic: 'message-circle', t: 'Message the coordinator', s: 'Lost, late, or need something' }]);
const program = (o) => sec('The program', sched(o));
const giftsRow = { ic: 'gift', t: 'E-Gifts', s: 'The digital money dance' };
const songRow = { ic: 'music', t: 'Ask the band for a song' };

/** First open of the day: the cover takes the whole first screen (shipped rule, 15 Oct), "Today" where the countdown stood. */
const liveCover = () =>
  `<div class="cover" style="min-height:640px;margin:0 -16px -24px">${coverSvg()}<small>Today</small><b>${P.COUPLE}</b><span>Saturday, March 13 · 3:00 PM</span><span style="margin-top:20px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;display:flex;align-items:center;gap:6px">${ic('chevron-down')}Swipe up</span></div>`;

const savedFoot = (t = '6:40 PM') => saved(t).replace('class="off"', 'class="off foot"');
const NOWNEXT = { title: 'The toasts', at: 'Fiesta Pavilion · since 7:45 PM', next: ['Up next', 'First dance', '8:30 PM'] };

/** Before it starts. First screen: ticket · the row · when it starts. */
const liveBefore = (w) =>
  liveTicket(BEFORE5, { w }) +
  quick() +
  nowc({ k: 'Starts in 1 h 48 min', wait: true, title: 'The ceremony', at: '3:00 PM · San Agustin Church', next: ['Then', 'Photos at the church steps', '4:30 PM'] }) +
  where({ place: 'San Agustin Church', addr: 'General Luna St., Intramuros, Manila', btn: false }) +
  `<div class="sec">${rows([{ ic: 'shirt', t: 'What to wear', s: 'Formal · Sage, sand, ivory' }])}</div>` +
  program({}) +
  `<div class="sec">${helpRow}</div>` +
  savedFoot('1:10 PM');

/** Happening now. First screen: (announcement) · ticket · the row · Now and Next. Then, in the order a guest needs them. */
const liveNow = (w, { stubs = FIVE, stream = true, annc = true } = {}) =>
  (annc ? annBar : '') +
  liveTicket(stubs, { w }) +
  quick() +
  nowc(NOWNEXT) +
  (stream ? sec('Watch live', watch('The reception')) : '') +
  `<div class="sec">${book(stubs)}</div>` +
  `<div class="sec">${rows([{ ic: 'utensils', t: 'Dinner is served', s: 'Lechon, kare-kare and 3 more' }, songRow])}</div>` +
  liveWall(3) +
  program({ on: 4, done: 4, from: 4 }) +
  `<div class="sec">${helpRow}</div>` +
  savedFoot();

/** Between moments: what is next, with the wait. */
const liveBetween = (w) =>
  liveTicket(FIVE, { w }) +
  quick() +
  nowc({ k: 'Up next · in 18 min', wait: true, title: 'First dance', at: '8:30 PM · The garden', next: ['Then', 'The party', '9:00 PM'] }) +
  `<div class="sec">${bookPart(FIVE, 3)}</div>` +
  `<div class="sec">${rows([songRow])}</div>` +
  liveWall(3, '236') +
  program({ on: -1, done: 5, from: 5 }) +
  `<div class="sec">${helpRow}</div>` +
  savedFoot('8:10 PM');

/** After the last moment: thank you, then the photos. */
const liveAfter = (w) =>
  liveTicket(ALLUSED, { w }) +
  quick() +
  nowc({ k: 'The night has ended', wait: true, title: 'Thank you for coming' }) +
  `<span class="btn neutral" style="margin-top:16px">${ic('images')}See today’s photos</span>` +
  P.plate(6);

/** Bare: nothing is on but the event itself. Each missing piece is simply not there. */
const bareWhere = () => where({ place: 'Casa Reyes', addr: '14 Mabini St., San Juan', btn: false });
const liveBare = (w) => liveTicket([], { w, line: null }) + quick({ seat: false, gifts: false }) + bareWhere();
/** No ticket: a viewer from the link. The stream leads (owner, 1 Oct); there is no strip and no Me. */
const liveNoTicket = () => head() + sec('Watch live', watch('The reception')) + quick({ seat: false }) + nowc(NOWNEXT) + program({ on: 4, done: 4, from: 4 });

/** Failed: each read that failed says so, in its own place. Nothing looks empty. */
const stubsFailed = `<h2 class="hd"><span>Your stubs</span><span></span></h2><ul class="stubs"><li class="tk ghost"><div class="tk-body"><p>Couldn’t read your stubs. Your QR still works at every booth.</p><span class="btn neutral fit sm">${ic('rotate-ccw')}Try again</span></div></li></ul>`;
const liveFailed = (w) =>
  liveTicket(null, { w, fail: true }) +
  quick({ seatFail: true }) +
  `<div class="nowc">${fail('Couldn’t load the program.', 'Your ticket still works at the door.')}</div>` +
  `<div class="sec">${stubsFailed}</div>` +
  sec('Watch live', fail('The stream didn’t load.', 'The event is still on.')) +
  sec('Memory lane', fail('We can’t reach Memory lane right now.', 'Your own photos are safe.'));

const liveOffline = (w) =>
  noSignal('6:40 PM') +
  liveTicket(FIVE, { w }) +
  quick() +
  nowc(NOWNEXT) +
  `<div class="sec">${bookPart(FIVE, 2)}${cap('…the stubs as last saved')}</div>` +
  sec('Memory lane', `<p class="dim" style="font-size:13px">Photos need a signal.</p>`) +
  program({ on: 4, done: 4, from: 4 });

/** NOW (what ships on main, 8 Dec), in its shipped order. */
const liveShipped = () =>
  annBar +
  `<div class="ann">${ic('radio')}<div><b>Live now</b><p style="font-size:13px">The wedding is happening. Your schedule and venue info are pinned below. Open them once now so this page still shows if the WiFi cuts out.</p></div></div>` +
  `<div class="cover none"><small>You are invited</small><b class="serif" style="font-size:34px;line-height:1.1">${P.COUPLE}</b></div>
  <div class="vt"><div class="who" style="padding-top:16px"><b class="serif" style="display:block;font-size:26px;line-height:1.1">Ana Reyes</b><span class="dim" style="font-size:13px">Table 7 · 1 + 1</span></div><span class="btn" style="margin-top:12px">${ic('maximize-2')}Show my QR</span></div>` +
  sec('Watch live', watch('The reception')) +
  sec('The program', sched({ on: 4, done: 4, from: 2, to: 7 })) +
  liveWall(3) +
  sec('Ask the band for a song', `<div class="box" style="margin-top:0"><p class="ph0">Song and artist</p><span class="send">${ic('send')}</span></div>`) +
  sec('Camera', rows([{ ic: 'camera', t: 'Take a photo', s: 'A second camera, on the Live page' }], 'framed'));

// ═══ DETAILS ════════════════════════════════════════════════════════════════
const guide = `<div class="ent guide"><small>Ladies</small><p>Long gown or Filipiniana</p><small>Gentlemen</small><p>Barong or dark suit</p><small>Please avoid</small><p>White, black, denim</p></div>`;
const wearFull = () => P.wear().replace('</section>', `${guide}</section>`);
const doorRows = () => rows([{ ic: 'box', t: 'Walk the room in 3D' }, { ic: 'users', t: 'Everyone who will be there', s: 'For guests only' }]);
const venueSec = () => sec('When and where', P.whenWhere());
const detailsFull = () =>
  annBar +
  head() +
  P.detailsHead +
  venueSec() +
  wearFull() +
  sec('The menu', P.menu()) +
  sec('The entourage', P.entourage()) +
  sec('What to bring', `<p style="font-size:15px">Your QR ticket · a light wrap for the garden</p>`) +
  `<div class="sec">${rows([giftsRow])}${doorRows()}</div>`;
const detailsBare = () => head() + P.detailsHead + sec('When and where', rows([{ ic: 'map-pin', t: 'Casa Reyes', s: '4:00 PM · 14 Mabini St., San Juan' }]));
const detailsFailed = () =>
  head() +
  P.detailsHead +
  venueSec() +
  sec('What to wear', fail('Couldn’t load the dress code.', '')) +
  sec('The menu', fail('Couldn’t load the menu.', '')) +
  sec('The entourage', fail('Couldn’t load the entourage.', '')) +
  `<div class="sec">${doorRows()}</div>`;

// ═══ MEMORIES ═══════════════════════════════════════════════════════════════
const everyoneRow = (n = '312') => `<div class="sec">${rows([{ ic: 'images', t: 'Everyone’s photos', v: n }])}</div>`;
const memFull = () => annBar + head() + P.plate(6) + sec('Your shots', wall(6, { start: 3 }), '14') + everyoneRow();
const memBare = () => head() + sec('Your shots', wall(3, { start: 2 }), '3');
const memFirst = () => head() + sec('Your shots', `<p class="dim" style="font-size:14px">Photos you take with the Camera land here.</p>`);
const memFailed = () =>
  head() +
  sec('Memories of you', fail('We couldn’t load your photos just now.', 'Nothing is lost.')) +
  sec('Your shots', fail('We couldn’t load your shots just now.', '')) +
  everyoneRow('');

// ═══ ME ═════════════════════════════════════════════════════════════════════
const mySched = `<ol class="sched"><li><time>2:15 PM</time><span><b style="font-weight:400">Be at the church</b><small>San Agustin Church · side door</small></span></li><li><time>3:00 PM</time><span><b style="font-weight:400">Walk with the sponsors</b><small>You are paired with Mr. Ben Santos</small></span></li></ol>`;
const meRows = (o = {}) =>
  rows([
    ...(o.face === false ? [] : [{ ic: 'scan-face', t: 'Face tagging', s: 'Erased when you sign out', v: 'On', vc: 'ok' }]),
    ...(o.made === false ? [] : [{ ic: 'heart-handshake', t: 'Who made the day?', s: 'The suppliers behind today' }]),
    ...(o.help === false ? [] : [{ ic: 'message-circle', t: 'Message the coordinator', s: 'Lost, late, or need something' }]),
    { ic: 'log-out', t: 'Sign out of this invitation' },
  ]);
const meFull = (w) =>
  annBar +
  head() +
  P.greet() +
  meTicket(FIVE, { w, seat: '' }) +
  P.seat() +
  `<div class="sec">${bookPart(FIVE, 2)}${cap('…the rest of Your stubs')}</div>` +
  sec('Coming with you', rows([{ ic: 'user-plus', t: 'Bea Santos', s: 'Table 7 · has a ticket', v: 'Send their invite' }])) +
  sec('Your schedule', mySched) +
  `<div class="sec">${meRows()}</div>` +
  savedFoot();
const meBare = (w) => head() + P.greet('') + meTicket([], { w, seat: '' }) + `<div class="sec">${meRows({ face: false, made: false, help: false })}</div>`;
const meFailed = (w) =>
  head() +
  P.greet('Principal sponsor') +
  `<div class="pic" style="justify-content:center"><small>${P.COUPLE}</small><span class="names">Digital ticket</span>${P.QR}<span class="g">Ana Reyes</span><small>Saved on this phone · 6:40 PM</small></div>
  <div class="keep"><span class="btn">${ic('download')}Save my ticket</span></div>` +
  sec('Your table', fail('Couldn’t load your seat.', 'The usher at the door has the list.', { btn: 'Reload' })) +
  `<div class="sec">${stubsFailed}</div>` +
  sec('Your schedule', fail('We couldn’t load your schedule right now.', '')) +
  `<div class="sec">${meRows({ face: false, made: false })}</div>`;

/** The page under an open sheet: the top of Live, so the frame stays one screen tall. */
const under = () => annBar + liveTicket(FIVE, {}) + quick() + nowc(NOWNEXT) + sec('Watch live', watch('The reception')) + `<div class="sec">${bookPart(FIVE, 2)}</div>`;

// ═══ THE THREE ADDS, OPENED ═════════════════════════════════════════════════
const coordSheet = () =>
  sheet(
    `<h3>Message the coordinator</h3><p class="sub">Carla Dizon · Day coordinator</p>
     <div style="margin-top:16px"><p class="bub me">Hi! We’re 15 minutes away. Which door do we use?</p><p class="meta r">7:02 PM · Sent</p><p class="bub them">The Rizal Park side po. Tell the guard you’re with Maria &amp; Jose.</p><p class="meta">Carla · 7:04 PM</p></div>
     <div class="box"><p class="ph0">Write a message</p><span class="send">${ic('send')}</span></div>`,
  );
const coordFailed = () =>
  sheet(
    `<h3>Message the coordinator</h3><p class="sub">Carla Dizon · Day coordinator</p>
     <div style="margin-top:16px"><p class="bub me" style="background:var(--danger);color:#fff">Hi! We’re 15 minutes away.</p><p class="meta r" style="color:var(--danger);font-weight:700">Not sent · tap to try again</p></div>
     <div class="box"><p class="ph0">Write a message</p><span class="send">${ic('send')}</span></div>`,
  );
const menuSheet = () => sheet(`<h3>The menu</h3><p class="sub">Dinner is being served now</p><div style="margin-top:8px">${P.menu({ now: 'Dinner' })}</div>`);

// ═══ DESKTOP ════════════════════════════════════════════════════════════════
const desk = () =>
  `<figure class="fr"><div class="desk">
  <div class="bar"><span class="l">${ic('x')}SETNAYAN</span><span class="tabs2">${P.TABS.map(([l, i]) => `<span class="${l === 'Live' ? 'on' : ''}">${ic(i)}${l}</span>`).join('')}</span><span class="r">The Day</span></div>
  <div class="body"><div class="main">${watch('The reception')}${nowc(NOWNEXT)}<div class="two">${sec('The program', sched({ on: 4, done: 4, from: 4 }))}${sec('Memory lane', wall(6, { cls: 'in' }), '184')}</div></div>
  <div class="side">${liveTicket(FIVE, {})}${quick()}<div class="sec">${bookPart(FIVE, 4)}</div></div></div>
  </div><figcaption><b>1280 × 800 · light</b> · Live, happening now. The shipped desktop bar (the five tabs in the 68 px header); the moment on the left; your ticket, the three buttons and your stubs on the right.</figcaption></figure>`;

// ═══ THE PAGE ═══════════════════════════════════════════════════════════════
let boardNo = 0;
const num = () => ++boardNo;
const T3 = P.TABS.filter(([l]) => l !== 'Camera' && l !== 'Memories');
const css = ['stubs.approved.css', 'day.css'].map((f) => readFileSync(join(here, f), 'utf8')).join('\n');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Event Hub · the day template · drawing, 8 Dec 2026</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500&family=Hanken+Grotesk:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>${css}</style></head><body><div class="doc">

<span class="tag">Drawing · approved by the owner, 8 Dec 2026 · no app code</span>
<h1>The Event Hub on the day itself</h1>
<p class="lede">One template that every event follows on its day. It keeps the five pages that ship today (Live · Details · Camera · Memories · Me) and gives each of the day’s pieces one home. Each page is drawn full, bare (a piece that is off or not set is simply not there) and failed (a read that fails says so). Sample couple, guest, shops and dishes throughout. The Event Hub wears the couple’s own theme; this is its default look.</p>
<nav class="toc"><a href="#map">Where everything lives</a><a href="#first">The first screen</a><a href="#now">Now beside proposed</a><a href="#clock">Live through the day</a><a href="#live">Live · states</a><a href="#details">Details</a><a href="#camera">Camera</a><a href="#memories">Memories</a><a href="#me">Me</a><a href="#adds">The three adds</a><a href="#desk">Desktop</a><a href="#notes">Notes for the builder</a><a href="#q">The owner’s answers</a></nav>

<section class="board" id="map"><h2><small>${num()}</small>Where everything lives</h2>
<p class="say">Live is what is on right now. Details is what does not change. Camera takes. Memories shows. Me is yours.</p>
<div class="answer">
<table class="map"><tr><th style="width:20%">Live</th><th style="width:20%">Details</th><th style="width:20%">Camera</th><th style="width:20%">Memories</th><th style="width:20%">Me</th></tr>
<tr>
<td><ul><li>Event cover (first open)</li><li><b>First screen:</b> the announcement · your ticket, table first, Show my QR · My seat · Directions · E-Gifts ${NEW} · Happening now · Up next</li><li>Live Watch</li><li>Your stubs</li><li>The program (the whole day)</li><li>Ask the band for a song</li><li>Memory lane (the live wall)</li><li>The menu: the course being served ${NEW}</li><li>Message the coordinator ${NEW}</li></ul></td>
<td><ul><li><b>First screen:</b> When and where · What to wear, your own look, the avatar beside it</li><li>The full dress code ${NEW}</li><li>The menu, whole ${NEW}</li><li>The entourage</li><li>What to bring</li><li>E-Gifts (the digital money dance)</li><li>Walk the room in 3D</li><li>Everyone who will be there ${NEW}</li></ul></td>
<td><ul><li>Camera (Papic)</li><li>Photo moments ${MOVED}</li></ul></td>
<td><ul><li>Memories of you</li><li>Your shots</li><li>Everyone’s photos</li></ul></td>
<td><ul><li><b>First screen:</b> your name, role and table · your QR ticket</li><li>Stubs, under the ticket · Save · Apple Wallet</li><li>Your table: where am I seated</li><li>Avatar door</li><li>Coming with you: the plus-one’s own door</li><li>Your schedule</li><li>Face tagging</li><li>Who made the day?</li><li>Message the coordinator ${NEW}</li></ul></td>
</tr></table>
<p class="say" style="margin:12px 0">On every page: the coordinator’s announcement, pinned to the top (as shipped), and “Saved for offline”.</p>
<p class="say" style="margin:12px 0"><b>At every moment, on Live:</b> your ticket, then My seat · Directions · E-Gifts. The owner, 8 Dec: “something they need to interact with immediately … easy to find.”</p>
<div class="clock">
<div><small>Before it starts</small><b>Get me there</b><ol><li>Starts in…, the first moment</li><li>The map of the first venue</li><li>What to wear</li><li>The program</li></ol></div>
<div><small>Happening now</small><b>What is on</b><ol><li>Happening now · Up next</li><li>Watch live</li><li>Your stubs</li><li>The course being served</li></ol></div>
<div><small>Between moments</small><b>What is next</b><ol><li>Up next, with the wait</li><li>Where it is</li><li>Stubs that are ready</li><li>Memory lane</li></ol></div>
<div><small>After the last moment</small><b>Keep it</b><ol><li>Thank you for coming</li><li>See today’s photos</li><li>Memories of you</li><li>Stubs, all used</li></ol></div>
</div>
<p class="say" style="margin-top:12px">Not on the day: Wi-Fi, parking, the countdown, the reply form, Our love story, the Save the Date film.</p>
</div></section>

<section class="board" id="first"><h2><small>${num()}</small>The first screen</h2>
<p class="say">What a guest sees on Live before any scroll, on a small phone (375 × 667). Four things only: the announcement when one is sent, the ticket with your table as its one big value, the three buttons, and Now · Next.</p>
<div class="row">
${ph(375, '', liveNow(375), { on: 'Live', live: true, first: true, cap: '<b>Happening now</b>, with an announcement' })}
${ph(375, '', liveBefore(375), { on: 'Live', first: true, cap: '<b>Before it starts</b>' })}
${ph(375, '', liveBetween(375), { on: 'Live', first: true, cap: '<b>Between moments</b>' })}
${ph(375, '', liveAfter(375), { on: 'Live', first: true, cap: '<b>After the last moment</b>' })}
</div>
<div class="row">
${ph(375, 'dk', liveNow(375), { on: 'Live', live: true, first: true, cap: 'a couple who chose a dark ground' })}
${ph(320, '', liveNow(320), { on: 'Live', live: true, first: true, cap: 'the smallest phone: with an announcement, Up next sits just under the bar; with none, it fits' })}
${ph(375, '', liveBare(375), { on: 'Live', first: true, st: 'empty', tabs: T3, cap: 'no table, no stubs, no program: the name is the big value' })}
${ph(375, '', liveFailed(375), { on: 'Live', first: true, st: 'failed' })}
<div class="note"><h3>The rule</h3><ul>
<li><b>One big value.</b> The ticket reads like a boarding pass: the event on top, your table as the one large value, your name under it, then Show my QR. No table: the name is the big value.</li>
<li><b>Three things within one tap.</b> My seat · Directions · E-Gifts, 56 px tall, an icon and a word each.</li>
<li><b>Now · Next in one block.</b> What is on, where, and what follows with its time.</li>
<li><b>Everything else is below the line</b>, in the order a guest needs it: Watch live · Your stubs · the course being served · a song · Memory lane · the program · the coordinator.</li>
<li>One column. No boxes but the ticket and the stubs, which are objects. Sections are a small label and space.</li></ul>
<h3 style="margin-top:16px">Read in a dark room</h3><ul>
<li>Every word on the first screen is 15 px or more. Only the bar’s labels are smaller (the shipped bar).</li>
<li>Facts are in the theme’s main ink: 14 : 1 on the default ground, 17 : 1 on a dark ground. The quieter ink (5.5 : 1) is used only for the event line and “Up next”.</li>
<li>Show my QR: 4.8 : 1, at 16 px bold.</li>
<li>The Event Hub has no dark mode of its own. It wears the couple’s theme, and its text flips by itself on a dark ground (<code>hub-legibility.ts</code>, shipped). The dark frame is a couple who chose a dark ground; no new theme is drawn.</li></ul></div>
</div></section>

<section class="board" id="now"><h2><small>${num()}</small>Now beside proposed</h2>
<p class="say">Live, at 7:52 PM, during the toasts. Left is what ships today, in its shipped order. Right is the template.</p>
<div class="row">
${ph(375, '', liveShipped(), { on: 'Live', st: 'now', cap: 'what ships on main today' })}
${ph(375, '', liveNow(375), { on: 'Live', live: true, st: 'full', fold: true, cap: '<b>Proposed</b>' })}
<div class="note"><h3>What changes</h3><ul>
<li>What is happening now leads, straight under the ticket. Today it is two small tags inside the program list.</li>
<li><b>The first screen holds only what a guest acts on</b> (owner, 8 Dec): the ticket, three buttons, Now · Next. The dashed line marks where it ends.</li>
<li>The ticket’s one big value is your table; your name sits under it. The stub strip is under its tear line (approved 8 Dec, PR #8885).</li>
<li><b>My seat · Directions · E-Gifts</b> sit in one row under the ticket and never move (owner, 8 Dec). Today the seat is on Me, directions show only before the start, and E-Gifts is on Details.</li>
<li>Three doors are added: the course being served, the coordinator, and (before it starts) what to wear.</li>
<li>The song box becomes a one-line door, so the page stays short.</li>
<li>The red dot on Live shows while the stream is on (approved 1 Oct).</li></ul>
<h3 style="margin-top:16px">What it removes</h3><ul>
<li>The “Live now” box and its paragraph. “Saved for offline · updated 6:40 PM” says it in one line.</li>
<li>The second camera on Live. The Camera page is its one home.</li>
<li>“You are invited” over the names. On the day it reads “Today”.</li>
<li>The locked Camera slot (“The host has not opened the camera”). A camera that is off is simply not there.</li>
<li>Our love story on Details (shipped today, and in the 7 Dec drawing).</li>
<li>From the 1 Oct drawing: the names Welcome and Gallery (now Details and Memories), and “the stream leads” for a guest who holds a ticket.</li>
<li>The line “Everything from your invitation, in one page.” under Details. The heading says it.</li>
<li>Moments that have ended, from the program on Live. It lists what is left.</li>
<li>No page, tab or route goes away.</li></ul></div>
</div></section>

<section class="board" id="clock"><h2><small>${num()}</small>Live through the day</h2>
<p class="say">The same page, read off the one event clock and the program. Only the order changes; a piece whose moment has passed drops off.</p>
<div class="row">
${ph(375, '', liveCover(), { cap: '<b>First open of the day</b> · the cover takes the whole screen, no bars (shipped rule). “Today” stands where the countdown stood.' })}
${ph(375, '', liveBefore(375), { on: 'Live', fold: true, cap: '<b>Before it starts</b> · 1:12 PM' })}
${ph(375, '', liveNow(375), { on: 'Live', live: true, fold: true, cap: '<b>Happening now</b> · 7:52 PM' })}
${ph(375, '', liveBetween(375), { on: 'Live', fold: true, cap: '<b>Between moments</b> · 8:12 PM' })}
${ph(375, '', liveAfter(375), { on: 'Live', fold: true, cap: '<b>After the last moment</b> · 11:20 PM' })}
</div>
<div class="row">
${ph(375, 'dk', liveBefore(375), { on: 'Live', cap: '<b>Before it starts</b>' })}
${ph(375, 'dk', liveNow(375), { on: 'Live', live: true, cap: '<b>Happening now</b>' })}
${ph(320, '', liveNow(320), { on: 'Live', live: true, fold: true, cap: '<b>Happening now</b>' })}
${ph(320, 'dk', liveAfter(320), { on: 'Live', cap: '<b>After the last moment</b>' })}
<div class="note"><h3>What decides the order</h3><ul>
<li><b>Before it starts</b> = the clock is on The Day and the first moment has not begun (<code>directionsLead</code>, shipped).</li>
<li><b>Happening now</b> = a moment of the program is on (<code>pickTriggerNowNext</code>, shipped).</li>
<li><b>Between moments</b> = one has ended and the next has not begun. The next one leads, with the wait and where it is.</li>
<li><b>After the last moment</b> = the last moment has ended. Live stays open until the clock closes The Day (06:00 the next morning, shipped).</li>
<li>The Directions button always points at the venue of the current or next moment, never both (<code>dayVenuesNow</code>, shipped; owner, 1 Oct). After the last moment it points at the reception.</li></ul>
<h3 style="margin-top:16px">What drops, and when</h3><ul>
<li>When the first moment starts: What to wear, the map.</li>
<li>When its moment ends: the course being served.</li>
<li>After the last moment: Happening now, Watch live, the program, the song door, the coordinator. Stubs all read used.</li>
<li><b>Never drops:</b> the ticket, and the row My seat · Directions · E-Gifts.</li></ul></div>
</div></section>

<section class="board" id="live"><h2><small>${num()}</small>Live · bare, failed, no signal</h2>
<p class="say">Bare is an event that set almost nothing. Failed is the same page when its reads fail. No signal is the copy saved on the phone.</p>
<div class="row">
${ph(375, '', liveBare(375), { on: 'Live', st: 'empty', tabs: T3, minH: 560, cap: 'no program, no stubs, no stream, no photos, no table, E-Gifts off: one button holds the row. The bar is three.' })}
${ph(375, '', liveFailed(375), { on: 'Live', st: 'failed', cap: 'each failed read says so, in its own place. The seat button says it too.' })}
${ph(375, 'dk', liveFailed(375), { on: 'Live', st: 'failed' })}
${ph(375, '', liveOffline(375), { on: 'Live', cap: '<b>No signal</b> · the saved copy, with its time' })}
${ph(375, '', liveNoTicket(), { on: 'Live', live: true, tabs: [P.TABS[0], P.TABS[1]], cap: '<b>No ticket</b> · a viewer from the link: the stream leads; no strip, no Me' })}
</div></section>

<section class="board" id="details"><h2><small>${num()}</small>Details</h2>
<p class="say">What does not change with the clock, the most looked-up first: where and when, then what to wear. The full dress code and the menu are new here.</p>
<div class="row">
${ph(375, '', detailsFull(), { on: 'Details', st: 'full', fold: true })}
${ph(375, 'dk', detailsFull(), { on: 'Details', st: 'full' })}
${ph(375, '', detailsBare(), { on: 'Details', st: 'empty', tabs: T3, minH: 560, cap: 'only a place and a time were set' })}
${ph(375, '', detailsFailed(), { on: 'Details', st: 'failed' })}
</div></section>

<section class="board" id="camera"><h2><small>${num()}</small>Camera</h2>
<p class="say">The approved Papic camera (1 Oct), not redrawn: shown small so the template is whole. A photo moment sits on the camera as one card.</p>
<div class="row">
${ph(375, '', P.camera(), { on: 'Camera', cls: 'cam', st: 'full' })}
${ph(375, '', P.camera({ cue: 'Phones down · The ceremony', chal: false, off: true, left: '12 left' }), { on: 'Camera', cls: 'cam', cap: '<b>Phones down</b> · the couple’s cue for this moment; the shutter rests' })}
${ph(375, '', P.camera({ chal: false, off: true, left: '', cue: 'Camera', msg: `<b>The camera didn’t start</b><p>Your 3 photos are saved and will send.</p><span class="btn">${ic('rotate-ccw')}Try again</span>` }), { on: 'Camera', cls: 'cam', st: 'failed' })}
${ph(375, '', liveBare(375), { on: 'Live', st: 'empty', tabs: T3, minH: 560, cap: 'the camera is off: no Camera page and, with no photos, no Memories page' })}
</div></section>

<section class="board" id="memories"><h2><small>${num()}</small>Memories</h2>
<p class="say">As shipped: Memories of you on top, then your own shots, then the door to everyone’s photos.</p>
<div class="row">
${ph(375, '', memFull(), { on: 'Memories', st: 'full' })}
${ph(375, 'dk', memFull(), { on: 'Memories', st: 'full' })}
${ph(375, '', memBare(), { on: 'Memories', st: 'empty', minH: 560, cap: 'face tagging off, the shared gallery closed' })}
${ph(375, '', memFirst(), { on: 'Memories', st: 'empty', minH: 560, cap: 'the camera is open and no photo is taken yet (the shipped line)' })}
${ph(375, '', memFailed(), { on: 'Memories', st: 'failed', minH: 560 })}
</div></section>

<section class="board" id="me"><h2><small>${num()}</small>Me</h2>
<p class="say">Your name, your table and your QR ticket on the first screen, because Show my QR lands here. Then what is yours: your table’s plan, your stubs, who comes with you, your schedule.</p>
<div class="row">
${ph(375, '', meFull(375), { on: 'Me', st: 'full', fold: true })}
${ph(375, 'dk', meFull(375), { on: 'Me', st: 'full' })}
${ph(375, '', meBare(375), { on: 'Me', st: 'empty', tabs: T3, cap: 'no table, no stubs, no role, no plus-one' })}
${ph(375, '', meFailed(375), { on: 'Me', st: 'failed', cap: 'the ticket is the copy saved on the phone' })}
</div></section>

<section class="board" id="adds"><h2><small>${num()}</small>The three adds</h2>
<p class="say">Dress code and the menu are already written by the couple; they only gain a place on the day. The coordinator is reached by a message inside the Event Hub.</p>
<div class="row">
${ph(375, '', liveTicket(BEFORE5, {}) + quick() + `<div class="sec">${rows([{ ic: 'shirt', t: 'What to wear', s: 'Formal · Sage, sand, ivory' }])}</div>` + cap('Live, before it starts: one door') + sec('When and where', P.whenWhere()) + wearFull() + cap('Details: under When and where. Your look, the avatar beside it, then the full guide'), { cap: '<b>1 · Dress code</b> · today only your own look shows on the day; the full guide hides' })}
${ph(375, '', under(), { on: 'Live', over: menuSheet(), cap: '<b>2 · The menu</b> · the course being served opens from Live; the whole menu is on Details' })}
${ph(375, '', under(), { on: 'Live', over: coordSheet(), cap: '<b>3 · Message the coordinator</b> · owner, 8 Dec: a message inside the Event Hub; no call, no phone link' })}
${ph(375, 'dk', under(), { on: 'Live', over: coordSheet() })}
${ph(375, '', under(), { on: 'Live', over: coordFailed(), st: 'failed', cap: 'a message that did not send says so' })}
<div class="note"><h3>Bare</h3><ul><li>No dress code set, or hidden for The Day: no door on Live, no section on Details.</li><li>No menu written: no row on Live, no section on Details.</li><li>No coordinator on the event: the row reads “Message the hosts” and goes to the hosts.</li></ul>
<h3 style="margin-top:16px">Each has one home</h3><ul><li>Dress code: Details. Live only points at it before the start.</li><li>The menu: Details. Live only points at the course being served.</li><li>The coordinator: one sheet, opened from Live and from Me. The reply also shows in the pinned line the coordinator already uses for one guest.</li></ul></div>
</div></section>

<section class="board" id="desk"><h2><small>${num()}</small>Desktop</h2>
<p class="say">The same page on the approved desktop pieces (15 Oct): the five pages in the header, two columns, sheets open as a side panel.</p>
<div class="row">${desk()}</div></section>

<section class="board" id="notes"><h2><small>${num()}</small>Notes for the builder</h2>
<div class="row">
<div class="note" style="max-width:560px"><h3>Control kinds</h3>
<table class="t"><tr><th>Piece</th><th>Kind</th></tr>
<tr><td>Show my QR</td><td>the page’s one main button (shipped)</td></tr>
<tr><td>My seat · Directions · E-Gifts</td><td>three equal neutral buttons in one row under the ticket; 56 px tall, an icon and a word; a missing one is absent and the rest share the row</td></tr>
<tr><td>Get directions (Details) · Try again · See today’s photos</td><td>neutral button</td></tr>
<tr><td>What to wear · Ask the band for a song · Everyone who will be there</td><td>door row: tap opens</td></tr>
<tr><td>The menu · Message the coordinator · a stub, opened · Get directions</td><td>the Hub’s one sheet; a side panel on desktop</td></tr>
<tr><td>Write a message</td><td>text box with send inside; Enter sends</td></tr></table></div>
<div class="note" style="max-width:560px"><h3>Motion (the standard’s map, nothing new)</h3>
<table class="t"><tr><th>What</th><th>Token</th></tr>
<tr><td>Happening now changes to the next moment</td><td>Enter: old out Tap 100, new in Move 320, 8 px</td></tr>
<tr><td>A piece drops off or arrives</td><td>Quick 200 fade; no layout animation</td></tr>
<tr><td>A sheet</td><td>Move 320, Spring open, Settle close; scrim Quick 200</td></tr>
<tr><td>A stub tears</td><td>as approved in PR #8885</td></tr>
<tr><td>Reduced motion</td><td>one 120 ms fade, no travel</td></tr></table></div>
<div class="note" style="max-width:420px"><h3>Loading</h3><ul><li>Ghost skeleton: the names, the bar, the guest’s name and “Show my QR” show at once from the saved copy. Only Happening now, the stubs and the photos are grey.</li><li>One batched read for the page. The stubs and Happening now ask again while the page is in view.</li></ul></div>
</div></section>

<section class="board" id="q"><h2><small>${num()}</small>The owner’s answers</h2>
<div class="row"><div class="note" style="max-width:900px"><p style="margin-bottom:12px"><b>Approved, 8 Dec 2026: “Approve, build it.”</b> Nothing is left open.</p>
<table class="t"><tr><th>Question</th><th>Answer</th></tr>
<tr><td>Coordinator contact: message or call?</td><td><b>A message inside the Event Hub.</b> No call button.</td></tr>
<tr><td>An event with no coordinator: does the same row message the hosts?</td><td><b>Yes.</b></td></tr>
<tr><td>Does Our love story leave the day’s pages?</td><td><b>Yes.</b></td></tr>
<tr><td>When the host has not opened the camera, is the Camera page hidden?</td><td><b>Hidden</b>, not locked.</td></tr>
<tr><td>A guest with a ticket sees the ticket first; a viewer with none sees the stream first?</td><td><b>Yes.</b></td></tr>
</table></div></div></section>

</div></body></html>`;
writeFileSync(out, html);
console.log(`wrote ${out} · ${(html.length / 1024).toFixed(0)} KB`);
