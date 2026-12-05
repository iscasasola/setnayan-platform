// C · four layout boards: Guest Event Hub page (7) · Live control room (8) · Numbers / insights (11) · Print sheet (13).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { board, frame, strip, section, shell, btn, ib, sel, st, row, rows, sk, sheet, rise, toast, empty, errorState, readFailed, slot, peso, count, ic, statesRows, hubShell } from './lib.mjs';

// ───────── shared by the four boards ─────────
const HERE = path.dirname(fileURLToPath(import.meta.url));
const NOW_DIR = path.join(HERE, '..', 'shots', 'layouts-c', 'now');
/** One "today" shot (360 px JPEG made from the audit branches), read at build time. */
const nowFig = (name, cap) => {
  try {
    const b64 = fs.readFileSync(path.join(NOW_DIR, `${name}.jpg`)).toString('base64');
    return `<figure><img alt="" src="data:image/jpeg;base64,${b64}"><figcaption class="cap">${cap}</figcaption></figure>`;
  } catch {
    return `<figure><figcaption class="cap">${cap}<br>The shot file was not found when this board was built.</figcaption></figure>`;
  }
};
const nowView = (figs, findings, head = 'What the audit found') =>
  `<div class="now">${figs.join('')}</div><div class="notes"><h3>${head}</h3><ul>${findings.map((f) => `<li>${f}</li>`).join('')}</ul></div>`;
const urlTable = (list) =>
  `<div class="tw"><table class="map"><thead><tr><th>Area</th><th>Screens</th><th>URLs</th></tr></thead><tbody>${list.map(([a, n, u]) => `<tr><td>${a}</td><td class="num">${n}</td><td>${u.map((x) => `<code>${x}</code>`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`;
const li = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
/** PillSelector (2 to 3 views). The picked view is ink, never the accent. */
const seg = (words, on = 0) => `<span class="c-seg">${words.map((w, i) => `<span${i === on ? ' class="on"' : ''}>${w}</span>`).join('')}</span>`;
const SEG_CSS = `
.c-seg{display:inline-flex;background:var(--sec);border-radius:var(--r-full);padding:3px;flex:none}
.c-seg span{display:inline-flex;align-items:center;height:34px;padding:0 12px;border-radius:var(--r-full);font-size:13px;font-weight:600;color:var(--ink3);white-space:nowrap}
.c-seg .on{background:var(--ink);color:var(--page)}`;
/** errorState always draws the Try again icon. Swap it when the one action is another door. */
const errDoor = (o, icon) => errorState(o).replace(ic('rotate-cw', 18), ic(icon, 18));
const fr = (size, fam, dark, title, inner, note = '', h) => frame({ size, fam, dark, title, note, h }, inner);

// ═════════════════════════ 7 · Guest Event Hub page ═════════════════════════
function guestHubPage() {
  const css = `
.gh-count{display:flex;flex-direction:column;gap:6px}
.gh-days{display:flex;align-items:baseline;gap:8px}
.gh-big{font-size:40px;line-height:1}
.gh-shots{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.gh-stage{text-align:center;font:10.5px var(--f-mono);letter-spacing:.16em;text-transform:uppercase;color:var(--ink3)}
.gh-q{font-family:var(--f-hub);font-weight:600;font-size:30px;line-height:1.08}
.gh-table{font-size:34px;line-height:1.1}
.gh-2{display:flex;flex-direction:column;gap:14px}
.gh.inner>.hbody>.gh-2{flex:1;min-height:0}
.gh-2>.col-g{flex:none}
.gh-map{flex:1;min-height:0;max-height:230px}
.gh-kb{flex:none;background:var(--wash);padding:8px 4px 22px;display:flex;flex-direction:column;gap:8px}
.gh-kb div{display:flex;gap:5px;justify-content:center}
.gh-kb i{flex:1;max-width:32px;height:38px;border-radius:var(--r-xs);background:var(--card)}
.gh-kb i.w{max-width:190px}
.gh .cta-bar{align-items:center}
.gh .cta-bar .btn.cta{max-width:420px}
.gh .row{min-height:52px}
@container (min-width:600px){
  .gh.home{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto auto}
  .gh.home>.hcover{grid-column:1;grid-row:1;justify-content:center;padding:24px}
  .gh.home>.hbody{grid-column:2;grid-row:1/span 2;padding:24px 24px 16px;justify-content:center;border-left:1px solid var(--line)}
  .gh.home>.cta-bar{grid-column:1;grid-row:2;padding:8px 24px 20px}
  .gh.home>.hnav{grid-column:1/-1;grid-row:3}
  .gh.inner>.hhead{padding:0 20px 0 12px}
  .gh.inner>.hbody{padding:8px 24px 16px}
  .gh.inner>.cta-bar{align-items:flex-start;padding:8px 24px 16px}
  .gh.inner>.cta-bar .btn.cta{max-width:none;width:calc((100% - 24px)*5/11)}
  .gh.inner>.hbody>.gh-2{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:24px}
  .gh-2 .gh-map{height:100%;max-height:none}
  .gh.inner>.hbody>.gh-one{max-width:480px}
}`;
  const hub = (kind, o) => hubShell(o).replace('<div class="col">', `<div class="col gh ${kind}">`);
  const photo = (w) => `<div class="ph photo" style="aspect-ratio:1"><span class="pl">${w}</span></div>`;

  // Hub home (/[slug])
  const countdown = `<div class="card pad gh-count"><div class="lab">Until we say I do</div><div class="gh-days"><span class="hserif num gh-big">${slot('days', 'events.event_date', true)}</span><span class="q">days</span><span class="sp"></span><span class="q num">${slot('hours · mins', 'events.event_date')}</span></div></div>`;
  const shots = `<div class="rowf"><span class="lab" style="flex:1">Your shots</span>${btn(`See all ${count('n', 'your-shots-gallery read')}`, { rank: 'link', after: 'chevron-right' })}</div><div class="gh-shots">${photo('shot').repeat(4)}</div>`;
  const reply = btn('Reply to the invitation', { icon: 'reply', rank: 'main', cls: 'cta' });
  const home = hub('home', { cover: true, on: 'Home', body: `${countdown}${shots}`, cta: reply });
  const homeEmpty = hub('home', { cover: true, on: 'Home', body: `<div class="gh-stage">Save the date</div>${countdown}<div class="card">${empty({ fact: 'Your invitation and RSVP come here', action: 'Add to calendar', icon: 'calendar-plus' })}</div>` });
  const homeFailed = hub('home', { cover: true, on: 'Home', body: errorState({ broke: "Couldn't read your invitation", kept: 'Your reply and your photos are unchanged.' }) });
  const homeLoading = hub('home', { cover: true, on: 'Home', body: `<div class="card pad gh-count"><div class="lab">Until we say I do</div>${sk(150, 36)}</div><div class="rowf"><span class="lab" style="flex:1">Your shots</span>${sk(64, 12)}</div><div class="gh-shots">${sk('100%', 0, 'height:auto;aspect-ratio:1;border-radius:var(--r-md)').repeat(4)}</div>`, cta: sk('100%', 52, 'border-radius:var(--r-full);max-width:420px') });
  const homeStd = hub('home', { cover: true, on: 'Home', body: `<div class="gh-stage">Save the date</div>${countdown}<p class="ctr" style="text-align:center">Your invitation and RSVP come here</p>${shots}` });
  const homeToast = hub('home', { cover: true, on: 'Home', body: `${countdown}<div class="rowf">${st('You replied yes', 'ok')}</div>${shots}`, toast: toast('Reply sent') });

  // Inner page (/[slug]/find-seat)
  const mates = rows(row({ t: 'Carmela Reyes', e: '<span class="badge">You</span>' }), row({ t: 'Jose Reyes' }), row({ t: `${count('n', 'lib/seating.ts')} more at your table`, chev: true }));
  const seatFull = hub('inner', { title: 'Find your seat', on: 'Home',
    body: `<div class="gh-2"><div class="col-g"><div class="card pad gh-count"><div class="lab">You're at</div><div class="hserif gh-table">${slot('table name', 'lib/seating.ts', true)}</div></div><div class="lab">At your table</div>${mates}</div><div class="ph gh-map"><span class="pl">map · the walk to your table</span></div></div>`,
    cta: btn('Watch the walk', { icon: 'footprints', rank: 'main', cls: 'cta' }) });
  const seatEmpty = hub('inner', { title: 'Find your seat', on: 'Home', body: `<div class="card gh-one">${empty({ fact: 'No table yet', line: 'Ana and Miguel are still seating guests.', action: 'Open my invitation', icon: 'mail-open' })}</div>` });
  const seatFailed = hub('inner', { title: 'Find your seat', on: 'Home', body: `<div class="gh-one">${errorState({ broke: "Couldn't read your seat", kept: 'Your seat is unchanged.' })}</div>` });
  const seatLoading = hub('inner', { title: 'Find your seat', on: 'Home',
    body: `<div class="gh-2"><div class="col-g"><div class="card pad gh-count"><div class="lab">You're at</div>${sk(150, 36)}</div><div class="lab">At your table</div>${rows(`<div class="row">${sk(140, 13)}</div>`, `<div class="row">${sk(110, 13)}</div>`, `<div class="row">${sk(160, 13)}</div>`)}</div><span class="sk gh-map" style="height:auto;border-radius:var(--r-md)"></span></div>`,
    cta: sk('100%', 52, 'border-radius:var(--r-full);max-width:420px') });

  // The one step the inner page owns: a stranger types a name (K4: one question)
  const ask = (state) => `<div class="gh-one col-g" style="gap:16px;padding-top:8px"><h2 class="gh-q">Type your full name</h2><div class="inp${state === 'rest' ? '' : ' focus'}">${state === 'rest' ? '<span class="ph" style="background:none">First and last name</span>' : state === 'typing' ? 'Carmela Rey<span class="caret"></span>' : 'Carmela Reyes'}</div></div>`;
  const findBtn = (state) => btn(state === 'working' ? 'Looking…' : 'Find my table', { icon: state === 'working' ? null : 'search', rank: 'main', cls: `cta${state === 'working' ? ' wait' : ''}` });
  const inviteLink = btn('Open my invitation', { rank: 'link' });
  const kb = `<div class="gh-kb" aria-hidden="true">${[10, 9, 7].map((n) => `<div>${'<i></i>'.repeat(n)}</div>`).join('')}<div><i class="w"></i></div></div>`;
  const askRest = hub('inner', { title: 'Find your seat', on: 'Home', body: ask('rest'), cta: `${findBtn('rest')}${inviteLink}` });
  const askKeys = hub('inner', { title: 'Find your seat', noNav: true, body: ask('typing'), cta: findBtn('rest'), toast: kb });
  const askWork = hub('inner', { title: 'Find your seat', on: 'Home', body: ask('typed'), cta: findBtn('working') });
  const noMatch = hub('inner', { title: 'Find your seat', on: 'Home', body: `<div class="card gh-one">${empty({ fact: 'No table for that name yet', line: 'Type it as written on your invitation.', action: 'Try again', icon: 'rotate-cw' })}</div>`, cta: inviteLink });

  // Dead ends (ruling E8) and the sheet their one button opens
  const deadSeat = hub('inner', { title: 'Your seat pass', noNav: true, body: `<div class="card gh-one">${empty({ fact: 'Open this from your invitation', action: 'Open my invitation', icon: 'mail-open' })}</div>` });
  const deadLink = hub('inner', { title: 'Ana and Miguel', noNav: true, body: `<div class="gh-one">${errDoor({ broke: 'This link has ended', kept: 'Your invitation still works.', action: 'Open my invitation' }, 'mail-open')}</div>` }).replace(ib('chevron-left'), '<span style="width:12px"></span>');
  const openSheet = sheet({ title: 'Open my invitation', auto: true, body: '<p class="q">Lost your QR? Ask the hosts.</p>', footer: `${btn('Scan my QR', { icon: 'scan-line', rank: 'main', cls: 'cta' })}${btn('Upload a photo of it', { icon: 'upload', rank: 'link' })}` });
  const deadSheet = hub('inner', { title: 'Your seat pass', noNav: true, body: `<div class="card gh-one">${empty({ fact: 'Open this from your invitation', action: 'Open my invitation', icon: 'mail-open' })}</div>`, overlay: openSheet });

  const two = (states, note = {}) => statesRows('hub', states, { darkToo: false, note }) + statesRows('hub2', states, { darkToo: false });
  const sizes = (inner, notes) => strip(['p320', 'fold', 't1024', 'd1280'].map((s) => fr(s, 'hub', false, 'Full', inner, notes[s] || ''))) + strip(['fold', 'd1280'].map((s) => fr(s, 'hub2', false, 'Full · second theme', inner)));

  return board({
    file: 'layout-guest-hub-page.html', title: 'Guest Event Hub page', kind: 'Layout 7 of 14', css,
    lede: 'What a guest sees from their one link: the Hub home and every page inside it. The cover comes first, each inner page has one job and one main button, and a guest is never asked to sign in.',
    r0: {
      exists: 'Approved: <code>walkthrough5_two_drawings_2026-12-01.html</code> § 1 (cover first, countdown, one line, shots as one row, only the current tab dark) and <code>event_hub_exit_and_leave_2026-12-03_fable.html</code>. Shipped: <code>app/[slug]/_components/site-body.tsx</code>, <code>your-shots-gallery.tsx</code>, <code>find-seat/_components/seat-frame.tsx</code>, the house <code>Sheet</code>, <code>ActionButton</code>, toast and states.',
      missing: 'No drawing of an inner guest page: one Back to the Hub, a themed head, one job, one main button. The "Open my invitation" button on dead ends (ruling E8, 6 Dec) is undrawn. No <code>loading.tsx</code> exists under <code>app/[slug]</code>.',
      delta: 'Nothing re-drawn. The approved Hub home is kept and the same frame is carried to inner pages, shown here on <code>/[slug]/find-seat</code>. Adds the four states, the E8 button and the wide layouts.',
    },
    proposed:
      section('Hub home · four states · two themes', 'The Event Hub wears the couple\'s theme, which is their data. It has no app dark mode and no glow, so the second row is a second theme, not dark. Order as approved: cover, countdown, the guest\'s shots as one row. Only the current tab is dark. No Account button.',
        two({ full: home, empty: homeEmpty, failed: homeFailed, loading: homeLoading }, {
          full: 'Cover · countdown, days large · shots, one row · one main button at the thumb.',
          empty: 'Save the date stage. One line states the fact. One action.',
          failed: 'The cover and the tabs stay. Three beats, one Try again.',
          loading: 'Ghost. The cover and known words show at once. Sheen 1400.',
        })) +
      section('Inner page · four states · two themes', 'Example: <code>/[slug]/find-seat</code>, opened from a guest\'s own link. One Back to the Hub in the head. The head wears the theme\'s display face. One job, one main button at the thumb.',
        two({ full: seatFull, empty: seatEmpty, failed: seatFailed, loading: seatLoading }, {
          full: 'The table is read, never typed. Main button: ActionButton in the theme accent.',
          empty: 'Not seated yet. One line, one way on (E8).',
          failed: 'A failed seat read never shows as "No table yet".',
          loading: 'Ghost mirrors the loaded page.',
        })) +
      section('The one question (K4)', 'A visitor without a guest link types a name. One question on the screen. The main button names what happens and is the theme accent: today it is painted grey and looks switched off. Back keeps what was typed.',
        strip(
          fr('p390', 'hub', false, 'Ask · rest', askRest, 'Fill-in · one input. The second way is a plain link.'),
          fr('p390', 'hub', false, 'Ask · keyboard up', askKeys, 'The button rides above the keyboard. The tabs are covered.'),
          fr('p390', 'hub', false, 'Ask · working', askWork, 'The button names its step. No spinner.'),
          fr('p390', 'hub', false, 'No match', noMatch, 'One line, one Try again. No three-paragraph note.'),
          fr('p390', 'hub2', false, 'Ask · rest', askRest),
          fr('p390', 'hub2', false, 'Ask · keyboard up', askKeys),
        )) +
      section('Dead ends get one button (E8)', 'A page opened without the invitation, or a link that has ended, shows one line and one button: "Open my invitation". It opens the house Sheet on the one backdrop (K3). Motion: Sheet, Move 320 Spring.',
        strip(
          fr('p390', 'hub', false, 'Dead end · seat pass', deadSeat, 'Example: <code>/[slug]/seat</code> without a guest link.'),
          fr('p390', 'hub', false, 'Dead end · ended link', deadLink, 'ErrorState, three beats. The one action is the door, not Try again.'),
          fr('p390', 'hub', false, 'Open my invitation · Sheet', deadSheet, 'One main button. The second way is a link.'),
          fr('p390', 'hub2', false, 'Open my invitation · Sheet', deadSheet),
          fr('fold', 'hub', false, 'Open my invitation · drawer', deadSheet, 'From 700 the sheet is a right-hand drawer.'),
        )) +
      section('Toast and the save-the-date stage', 'A guest page uses the house toast. The save-the-date stage is the approved 1 Dec frame, unchanged: no button yet, one line that says what comes next.',
        strip(
          fr('p390', 'hub', false, 'After a reply · toast', homeToast, 'Toast from the bottom, Move 320 Spring in, Quick 200 out. The Reply button is gone.'),
          fr('p390', 'hub', false, 'Save the date stage', homeStd, 'As approved on 1 Dec.'),
          fr('p390', 'hub2', false, 'After a reply · toast', homeToast),
        )) +
      section('Every screen size (K5) · Hub home', 'From 600 the Hub is two panes: the cover on the left with the one main button, the content on the right. No app rail: a guest page has no sidebar. The tabs stay at the bottom.',
        sizes(home, { p320: 'Same order as 390.', fold: 'Two panes. Nothing sits across the fold.', t1024: 'Two panes.', d1280: 'Two panes, full width.' })) +
      section('Every screen size (K5) · inner page', 'From 600 the inner page is two panes: the answer on the left, the map on the right.',
        sizes(seatFull, { p320: 'One column.', fold: 'Answer left, map right.', t1024: 'Two panes.', d1280: 'Two panes, full width.' })),
    now: nowView(
      [nowFig('hub', 'Hub home today · /[slug] at 375'), nowFig('findseat', 'Find your seat today · /[slug]/find-seat'), nowFig('findseat-nomatch', 'Find your seat today · no match')],
      [
        'P1. The Hub first screen for an invited guest has two accent buttons for one act, "Confirm attendance" and "Reply", one swipe apart.',
        'P1. "FIND MY TABLE" is painted grey with a drop shadow, so the one main button looks switched off.',
        'P1. Doors that end in a wall: <code>/[slug]/seat</code> and others say "Open this from your invitation" and offer no button.',
        'P1. Find your seat shows two headings, a sub-line and a dashed note before the guest can act. Back is a heavy black circle.',
        'P2. No match is a lower-case "hmm" and three paragraphs. "Open your invitation" is a 118 × 17 px target.',
        'P2. The cover\'s swipe hint loops forever. The countdown is a shadowed card with four equal boxed numbers.',
        'P2. A bottom bar with one cell, "Home", that goes nowhere new.',
        'No guest page has a loading state: there is no <code>loading.tsx</code> under <code>app/[slug]</code>.',
        'Every Event Hub page loads in 2.1 to 3.7 s against the 0.7 s rule.',
      ]),
    notes: `<h3>Screens this layout covers</h3>${urlTable([
      ['Guest', 6, ['/[slug]', '/[slug]/find-seat', '/[slug]/seat', '/[slug]/everyone', '/[slug]/pabuya', '/[slug]/cached/[key]']],
      ['Public', 1, ['/sample/hub/[guestKey]']],
    ])}
      <h3>Rules this board follows</h3>${li([
        'The Event Hub is the one self-styled surface. Colours and the display face come from the couple\'s theme (<code>lib/hub-theme-tokens.ts</code>). Never the app look, never the dark glow.',
        'A guest never signs in. No Account button, on any page.',
        'K1: one main button per screen and per sheet. K3: every pop-up is the house Sheet on the one backdrop. K4: one question per step, the button names what happens.',
        'Ruling E8 (6 Dec): every guest dead end gets one "Open my invitation" button.',
        'Honest states: a failed seat read never shows as "No table yet". Every count and the table name are read, never typed.',
        'K5: one column on a phone, two panes from 600. No rail on a guest page.',
      ])}
      <h3>What it removes</h3>${li([
        'The second accent button on the Hub first screen.',
        'The grey shadowed "FIND MY TABLE" button, the "which table?" script heading, the dashed note box, the black back circle.',
        'The "hmm" no-match page with three paragraphs.',
        'Dead-end cards with no button. Five different error cards become the one ErrorState.',
        'The one-cell bottom bar and the looping swipe hint.',
      ])}
      <h3>Open questions for the owner</h3>${li([
        '<b>Lost QR.</b> Today the sheet offers "Lost QR? Login". A guest never signs in, so this board draws "Lost your QR? Ask the hosts." Confirm the words and what the link does.',
        '<b>Signed-in guests.</b> The 3 Dec drawing gives a signed-in guest a top-left "‹ SETNAYAN" way out. It is not drawn here: this board shows the guest with no account. Its ten open questions stand.',
        '<b>Main button once a seat is found.</b> Drawn as "Watch the walk". "Walk the room in 3D" and the door pass are not ranked by any ruling.',
        '<b>Wide screens.</b> No drawing rules the Hub from 600 up. Drawn as two panes with the tabs at the bottom.',
        '<b>Countdown.</b> Drawn with the days large and the rest quiet (Part I, one hero number). The approved 1 Dec frame shows four equal numbers. The couple\'s theme may own this.',
        '<b>E-Gifts URL.</b> <code>/[slug]/pabuya</code> keeps a retired word in its address. A rename is a product call, not a look change.',
      ])}`,
  });
}

// ═════════════════════════ 8 · Live control room ═════════════════════════
function liveControl() {
  const css = `
.lc .rb h2 small{font-size:12px}
.lc-body{flex:1;min-height:0;display:flex;flex-direction:column}
.lc-top{flex:none;padding:12px 16px 0;display:flex;flex-direction:column;gap:8px}
.lc-bot{flex:1;min-height:0;display:flex;flex-direction:column}
.lc-ctl{flex:none;padding:12px 16px 0;display:flex;flex-direction:column;gap:10px}
.lc-side{flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;padding:12px 16px 0}
.lc-side .cta-bar{padding:8px 0 12px}
.lc-prev{display:block;width:100%;aspect-ratio:16/9;border:1px solid var(--line);border-radius:var(--r-md)}
.lc-tag{position:absolute;left:10px;top:10px;background:var(--card)}
.lc-now{width:100%;display:flex;flex-direction:column;gap:6px}
.lc-st.off::before{background:transparent;box-shadow:inset 0 0 0 1.5px currentColor}
.lc .row{min-height:52px;padding:8px 14px}
.lc .frow{min-height:52px}
.lc-fold{display:none}
.lc .rb .st,.lc .rb .rf{margin-right:4px}
@container (min-width:600px) and (max-width:999px){
  .lc-top{height:calc(var(--h)/2 - 61px);padding:12px 24px;align-items:center;justify-content:center}
  .lc-prev{width:auto;height:100%;flex:none}
  .lc-now{max-width:520px}
  .lc-bot{flex-direction:row}
  .lc-ctl{flex:1;min-width:0;padding:16px 12px 0 24px}
  .lc-side{flex:1;min-width:0;padding:16px 24px 0 12px}
  .lc-fold{display:block;position:absolute;left:0;right:0;top:50%;border-top:1px dashed var(--ink3);z-index:5;pointer-events:none}
  .lc-fold span{position:absolute;right:10px;top:-7px;font:10px/1 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;background:var(--page);padding:2px 4px;color:var(--ink3)}
  .lc .ov.cw{align-items:flex-end;padding-bottom:28px}
}
@container (min-width:1000px){
  .lc-body{flex-direction:row}
  .lc-top{flex:1.7;min-width:0;padding:24px 24px 24px 32px}
  .lc-bot{flex:1;min-width:340px;max-width:440px;border-left:1px solid var(--line)}
  .lc-ctl{padding:24px 24px 0}
  .lc-side{padding:12px 24px 8px}
  .lc .toast{left:50%}
}`;
  /** The control room: a full-screen RiseScreen. No masthead, no bottom nav, no rail. */
  const room = ({ title, sub, status, top, list, side = '', cta = '', overlay = '', toastHtml = '', bar = '' }) =>
    `<div class="rise lc"><div class="rb">${ib('x')}<h2>${title}<small>${sub}</small></h2>${status}</div>${bar}<div class="lc-body"><div class="lc-top">${top}</div><div class="lc-bot"><div class="lc-ctl">${list}</div><div class="lc-side">${side}<span class="sp"></span>${cta ? `<div class="cta-bar">${cta}</div>` : ''}</div></div></div><div class="lc-fold"><span>Fold</span></div>${toastHtml}${overlay}</div>`;
  const stLive = '<span class="st ok lc-st">Live</span>';
  const stOff = '<span class="st q lc-st off">Not live</span>';
  const stLost = `<span class="rf">${ic('wifi-off', 14)}Connection lost</span>`;
  const stUnknown = readFailed("Couldn't check");
  const prev = (label) => `<div class="ph lc-prev"><span class="badge lc-tag">Channel 1</span><span class="pl">${label}</span></div>`;
  const camHead = `<div class="rowf"><span class="lab" style="flex:1">Cameras</span><span class="q num">${count('n of n', 'camera channels read')}</span></div>`;
  const cams = (lost = false) => `${camHead}${rows(
    row({ t: 'Camera 1', s: 'Aisle', e: st('On screen', 'acc'), on: true }),
    row({ t: 'Camera 2', s: 'Stage left', e: st(lost ? 'Last seen ready' : 'Ready', lost ? 'q' : 'ok') }),
    row({ t: 'Camera 3', s: 'Entrance', e: `<span class="rf">${ic('video-off', 14)}No signal</span>` }),
  )}`;
  const side = `<div class="card rows"><div class="frow"><div class="l">Guests pick their view</div><span class="sw2 on"></span></div>${row({ t: 'Overlays', s: 'Logo · Event QR', chev: true })}</div>`;
  const goLive = (state = '') => btn(state === 'working' ? 'Going live…' : 'Go live', { icon: state === 'working' ? null : 'radio', rank: 'main', cls: `cta${state === 'working' ? ' wait' : ''}` });
  const endLive = (cls = '') => btn('End live', { icon: 'square', cls: `cta dngr ${cls}` });
  const host = (o) => room({ title: 'Live Watch', sub: 'Carmina and Paolo', side, ...o });

  const full = host({ status: stOff, top: prev('preview · what guests will see'), list: cams(), cta: goLive() });
  const emptyS = host({ status: stOff, top: prev('preview · no camera on screen'), list: `${camHead}<div class="card">${empty({ fact: 'No cameras yet', action: 'Add a camera', icon: 'plus' })}</div>` });
  const failed = host({ status: stUnknown, top: prev('preview'), list: errorState({ broke: "Couldn't read your cameras", kept: 'Your stream is unchanged.' }) });
  const loading = host({ status: sk(64, 12),
    top: `<span class="sk lc-prev" style="height:auto"></span>`,
    list: `<div class="rowf"><span class="lab" style="flex:1">Cameras</span>${sk(40, 12)}</div>${rows(...[150, 130, 160].map((w) => `<div class="row"><div class="t" style="display:flex;flex-direction:column;gap:8px">${sk(w, 13)}${sk(70, 10)}</div>${sk(56, 12)}</div>`))}`,
    side: `<div class="card rows"><div class="frow"><div class="l">Guests pick their view</div>${sk(44, 26, 'border-radius:var(--r-full)')}</div><div class="row"><div class="t"><b>Overlays</b>${sk(90, 10, 'margin-top:8px')}</div></div></div>`,
    cta: sk('100%', 52, 'border-radius:var(--r-full)') });
  const working = host({ status: stOff, top: prev('preview · what guests will see'), list: cams(), cta: goLive('working') });
  const live = host({ status: stLive, top: `${prev('program · what guests see now')}<div class="rowf q">Live since ${slot('time', 'stream state read')}</div>`, list: cams(), cta: endLive() });
  const confirm = sheet({ title: 'End the live?', auto: true, close: false, place: 'cw', body: '<p>Guests stop watching at once. This cannot be undone.</p>', footer: `${btn('End live', { icon: 'square', rank: 'main', cls: 'cta dngr' })}${btn('Cancel', { cls: 'cta' })}` });
  const liveConfirm = host({ status: stLive, top: `${prev('program · what guests see now')}<div class="rowf q">Live since ${slot('time', 'stream state read')}</div>`, list: cams(), cta: endLive(), overlay: confirm });
  const ended = host({ status: stOff, top: prev('preview · what guests will see'), list: cams(), cta: goLive(), toastHtml: toast('Live ended') });
  const lost = host({ status: stLost, bar: `<div class="offbar">${ic('wifi-off', 16)}<span>Trying to connect again</span></div>`, top: `${prev('last frame · before the connection dropped')}<div class="rowf q">Your stream may still be live.</div>`, list: cams(true), cta: endLive('off') });
  const goFailed = host({ status: stOff, top: prev('preview · what guests will see'), list: cams(), cta: goLive(), toastHtml: toast('That did not go live. Nothing changed.', { bad: true, retry: true }) });
  const lockRow = host({ status: stOff, top: prev('preview · what guests will see'), list: `${camHead}${rows(
    row({ t: 'Camera 1', s: 'Aisle', e: st('On screen', 'acc'), on: true }),
    row({ t: 'Camera 2', s: 'Stage left', e: st('Ready', 'ok') }),
    row({ lead: ic('lock', 18), t: 'Broadcast every camera', s: slot('plan name', 'platform_retail_catalog_v2'), eb: peso('platform_retail_catalog_v2'), chev: true }),
  )}`, cta: goLive() });
  const overlays = sheet({ title: 'Overlays', auto: true, body: `<div class="card rows">${['Logo', 'Lower third', 'Event QR'].map((w, i) => `<div class="frow"><div class="l">${w}</div><span class="sw2${i !== 1 ? ' on' : ''}"></span></div>`).join('')}</div>`, footer: btn('Done', { rank: 'main', cls: 'cta' }) });
  const overlaysOpen = host({ status: stOff, top: prev('preview · what guests will see'), list: cams(), cta: goLive(), overlay: overlays });

  // Supplier on-the-day live page: the same room, following the couple's program
  const nowCard = (o = {}) => `<div class="card pad lc-now"><div class="lab">Now</div><div class="hero-n">${o.now || 'Cocktails'}</div><div class="q">${o.line || `Up next · Dinner service · ${slot('time', 'event program')}`}</div></div>`;
  const run = `<div class="rowf"><span class="lab" style="flex:1">Run of show</span></div>${rows(
    row({ t: 'Ceremony', s: slot('time', 'event program'), e: st('Done', 'q') }),
    row({ t: 'Cocktails', s: slot('time', 'event program'), e: st('Now', 'acc'), on: true }),
    row({ t: 'Dinner service', s: slot('time', 'event program'), e: st('Up next', 'q') }),
  )}`;
  const supSide = `<div class="card rows">${row({ t: 'Guests coming', eb: count('n', 'headcountForBasis') })}</div>`;
  const tools = btn('Your tools', { icon: 'wrench', cls: 'cta' });
  const sup = (o) => room({ title: 'Event day', sub: 'Claire and Indalecio', side: supSide, cta: tools, ...o });
  const supFull = sup({ status: stLive, top: nowCard(), list: run });
  const supLost = sup({ status: `<span class="rf">${ic('wifi-off', 14)}Reconnecting…</span>`, bar: `<div class="offbar">${ic('wifi-off', 16)}<span>Showing the program as last read</span></div>`, top: nowCard({ line: `Last read · ${slot('time', 'event program')}` }), list: run });
  const supFailed = sup({ status: stUnknown, top: `<div class="lc-now">${errorState({ broke: "Couldn't read the couple's program", kept: 'Your booking is unchanged.' })}</div>`, list: '', side: '', cta: '' });

  const sizeRow = (fam, inner, dark, notes = {}) => strip(
    fr('p320', fam, dark, 'Full', inner, notes.p320 || ''),
    frame({ size: 'fold', fam, dark, title: 'Full · half-open', note: notes.fold || '' }, inner),
    fr('t1024', fam, dark, 'Full', inner, notes.t1024 || ''),
    fr('d1280', fam, dark, 'Full', inner, notes.d1280 || ''));

  return board({
    file: 'layout-live-control.html', title: 'Live control room', kind: 'Layout 8 of 14', css,
    lede: 'A full-screen room for running something while it happens: Live Watch for a host, the event day for a supplier. A status head, the program, the list of sources or moments, and one main button at the thumb.',
    r0: {
      exists: 'No drawing on the current look. The only control-room drawings are from July to October: <code>live_studio_control_2026-07-25.html</code>, <code>papic_controller_one_page_2026-10-23.html</code>. Their rule is kept: full screen, no app bars, no scrolling. Shipped: <code>app/panood/control/[eventId]/page.tsx</code>, <code>on-the-day/live/[eventId]/_components/event-day-body.tsx</code>, <code>RiseScreen</code>, <code>Sheet</code>, <code>ReadFailed</code>.',
      missing: 'Everything in today\'s tokens: a status that separates live, not live, connection lost and could not check. One main button. The confirm for ending. Dark. Half-open foldable, tablet and desktop.',
      delta: 'New board, smallest honest proposal, built only from house pieces. Today\'s screens are in Now. No new control: RiseScreen, rows, switches, one ActionButton, the confirm Sheet.',
    },
    proposed:
      section('Four states at 390', 'Example: <code>/panood/control/[eventId]</code>. The room is a RiseScreen: no masthead, no bottom nav. Status is a dot and a word, never colour alone. In dark the head carries the glow and the page is flat.',
        statesRows('ev', { full, empty: emptyS, failed, loading }, { note: {
          full: 'Not live, ready. Tap a camera row to put it on screen. One main button at the thumb.',
          empty: 'One line, one action. Go live waits until there is a camera.',
          failed: 'The status says "Couldn\'t check". Go live and End are withheld until the read works.',
          loading: 'Ghost. Known words show; the status is a grey block, never "Not live".',
        } })) +
      section('Going live and ending', 'Go live is the one main button. While live there is no main button: End live is a danger word at the thumb. Ending cannot be undone, so it asks once, on the confirm Sheet, with one filled danger answer and a neutral Cancel.',
        strip(
          fr('p390', 'ev', false, 'Going live · working', working, 'The button names its step. No spinner.'),
          fr('p390', 'ev', false, 'Live', live, 'Dot and word in the head. Program slot labelled.'),
          fr('p390', 'ev', false, 'End · confirm Sheet', liveConfirm, 'Sheet, Move 320 Spring. The only filled danger button.'),
          fr('p390', 'ev', false, 'Ended · toast', ended, 'A clear result. Toast from the bottom.'),
        ) +
        strip(
          fr('p390', 'ev', true, 'Live', live),
          fr('p390', 'ev', true, 'End · confirm Sheet', liveConfirm),
          frame({ size: 'fold', fam: 'ev', dark: true, title: 'End · confirm, half-open', note: 'The confirm opens below the fold, with the controls.' }, liveConfirm),
        )) +
      section('Connection lost is not "Not live"', 'When the room loses its connection it does not know the state, so it never says "Not live". It keeps the last frame, says the stream may still be live, and holds End until the connection is back. A failed Go live says nothing changed.',
        strip(
          fr('p390', 'ev', false, 'Connection lost', lost, 'Offline bar + status word + the last frame, labelled.'),
          fr('p390', 'ev', false, 'Not live', full, 'For comparison: a known, calm state.'),
          fr('p390', 'ev', false, 'Go live failed · toast', goFailed, 'Plain reason and Try again. The old state is back.'),
          fr('p390', 'ev', true, 'Connection lost', lost),
        )) +
      section('A locked part and a row sheet', 'A locked part is one honest row with a lock, the plan name and the price, both read from the catalogue. It is never a second accent button. Overlays open as a row sheet.',
        strip(
          fr('p390', 'ev', false, 'Locked row', lockRow, 'Opens the lock card. Plan and price are read.'),
          fr('p390', 'ev', false, 'Overlays · row sheet', overlaysOpen, 'Sheet at half. Switches save as they flip.'),
          fr('p390', 'ev', true, 'Overlays · row sheet', overlaysOpen),
        )) +
      section('Supplier · the event day', 'Example: <code>/vendor-dashboard/on-the-day/live/[eventId]</code>. The same room. The program slot is the moment happening now, the list is the run of show. A supplier follows the couple\'s program and does not start or end it, so there is no main button: the thumb holds one neutral door.',
        strip(
          fr('p390', 'sup', false, 'Full', supFull, 'Times and the guest count are read.'),
          fr('p390', 'sup', false, 'Reconnecting', supLost, 'The last read program stays, and says so.'),
          fr('p390', 'sup', false, 'Failed read', supFailed, 'Three beats. Never an empty program.'),
          fr('p390', 'sup', true, 'Full', supFull),
          fr('p390', 'sup', true, 'Reconnecting', supLost),
        )) +
      section('Every screen size (K5)', 'Phone: one column, the button at the thumb. Half-open foldable: the preview on the top half, the controls on the bottom half, nothing across the fold (K5.3). Tablet and desktop: the preview on the left, the controls on the right. Full screen at every size: no rail.',
        sizeRow('ev', full, false, { p320: 'Same order as 390.', fold: 'Preview above the fold. Controls below it.', t1024: 'Preview left, controls right.', d1280: 'Preview left, controls right.' }) +
        sizeRow('ev', live, true) +
        strip(frame({ size: 'fold', fam: 'sup', title: 'Supplier · half-open' }, supFull), fr('d1280', 'sup', false, 'Supplier', supFull), frame({ size: 'fold', fam: 'sup', dark: true, title: 'Supplier · half-open' }, supFull), fr('d1280', 'sup', true, 'Supplier', supFull))),
    now: nowView(
      [nowFig('control', 'Live Watch controller today · /panood/control/[eventId] at 375'), nowFig('day', 'Supplier event day today · /vendor-dashboard/on-the-day/live/[eventId] at 375')],
      [
        'There is no drawing of a control room on the current look. These two shots are what ships.',
        'P1. Live Watch: the how-it-works text is squeezed into a column one word wide. Tiny mono labels and dashed boxes.',
        'No single main button: the "We\'re on air" switch and the accent "Unlock" bar compete.',
        'The setup sheet is a hand-built modal, not the house Sheet. The area stays light in dark mode.',
        'An overlay button is labelled "Monogram". The house word is Logo.',
        'The status pill reads "Off air", "On air" or "Not checked". A failed check already says so in words: keep that.',
        'P2. Supplier event day: a grey offline box with a four-line caption and a switched-off "Update now" on top.',
        'P3. Supplier event day: the head holds back, a picker, a chat icon and ⓘ at 375, and the picker label is cut short.',
        'Shots carry fixture prices and counts. None is lettered on this board.',
      ], 'What ships today'),
    notes: `<h3>Screens this layout covers</h3>${urlTable([
      ['Host', 4, ['/panood/control/[eventId]', '/panood/program/[eventId]', '/dashboard/[eventId]/live', '/dashboard/[eventId]/studio/patiktok/booth']],
      ['Supplier', 2, ['/vendor-dashboard/on-the-day/live/[eventId]', '/vendor-dashboard/on-the-day/live/[eventId]/papic']],
      ['Guest', 3, ['/live', '/live/screen', '/wall/[eventId]']],
    ])}
      <h3>Rules this board follows</h3>${li([
        'K1: one main button per screen. Danger is a word, filled only as the one answer of a confirm.',
        'K3: the confirm and the row sheet are the house Sheet on the one backdrop.',
        'Honest states: live, not live, connection lost and could not check each have their own word and shape. A failed read never renders as "Not live".',
        'K2: in dark the head carries the glow and the page is flat.',
        'K5.3: half-open, content on the top half and controls on the bottom half. Nothing important across the fold.',
        'Never a typed price, count or time: each is a slot that names its reader.',
        'Kept from the July ruling: the room is full screen, with no app bars and no page scroll.',
      ])}
      <h3>What it removes</h3>${li([
        'The how-it-works card, the dashed boxes and the mono channel captions.',
        'The accent "Unlock" bar pinned over the page. It becomes one locked row.',
        'The hand-built setup modal.',
        'The word "Monogram" on the overlay switch.',
        'The supplier\'s four-line offline box and its switched-off button.',
      ])}
      <h3>Open questions for the owner</h3>${li([
        '<b>No approved drawing.</b> This is a first proposal. It needs the owner\'s OK before any build.',
        '<b>The words.</b> Drawn as "Live" and "Not live". Today the screen says "On air" and "Off air". Pick one pair.',
        '<b>Is ending final?</b> Drawn as final, with a confirm. Today "We\'re off air" is a switch that can be flipped back. If a stream can restart, End needs no confirm and gets Undo instead.',
        '<b>Cancel on the confirm.</b> Drawn with a neutral Cancel, as this layout\'s brief asks. The Confirm sheet piece board draws no Cancel. One rule is needed.',
        '<b>Live Watch through the couple\'s own YouTube channel.</b> Today the host starts the stream elsewhere and then flips the switch. "Go live" is drawn as that same act. Confirm.',
        '<b>Supplier main button.</b> The supplier event day has no single act today. Drawn with none. Should one tool be the main button?',
        '<b>The colour of Live.</b> Drawn with the OK colour plus the word. A red "on air" would use the danger colour, which is reserved.',
        '<b>Landscape phone.</b> Not ruled by K5. Not drawn.',
      ])}`,
  });
}

// ═════════════════════════ 11 · Numbers / insights ═════════════════════════
function numbers() {
  const css = `${SEG_CSS}
.nm-hero{display:flex;flex-direction:column;gap:8px}
.nm-hrow{display:flex;align-items:center;gap:12px;min-height:34px}
.nm-hrow .hero-n{flex:1;min-width:0}
.nm-spark{width:104px;height:32px;color:var(--acc);flex:none}
.nm-mini{width:64px;height:16px;color:var(--ink3);display:block;margin:4px 0 0 auto}
.nm-car{display:flex;gap:12px;margin-right:-16px;overflow:hidden;flex:none}
.nm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.nm-card{flex:none;width:min(340px,calc(100% - 28px));height:320px;padding:18px;display:flex;flex-direction:column;gap:12px}
.nm-grid .nm-card,.nm-big .nm-card{width:auto}
.nm-ch{height:24px;display:flex;align-items:center;gap:8px;flex:none}
.nm-ch b{flex:1;font-size:15px;font-weight:700;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm-cn{height:44px;display:flex;align-items:center;gap:8px;font-size:22px;font-weight:700;flex:none}
.nm-cn .q{font-weight:400;font-size:15px}
.nm-cn .nm-per{font-size:13px;white-space:nowrap}
.nm-cn .sp{flex:1}
.nm-pic{height:144px;display:flex;flex-direction:column;color:var(--acc);min-height:0;flex:none}
.nm-cl{height:36px;overflow:hidden;flex:none}
.nm-line{flex:1;min-height:0;width:100%;display:block;border-bottom:1px solid var(--line);overflow:visible}
.nm-ax{display:flex;justify-content:space-between;height:22px;align-items:flex-end;font-size:11px;color:var(--ink3);flex:none}
.nm-bars{flex:1;min-height:0;display:flex;align-items:flex-end;gap:4px;border-bottom:1px solid var(--line)}
.nm-bars i{flex:1;max-width:22px;background:currentColor;border-radius:var(--r-xs) var(--r-xs) 0 0}
.nm-rank{display:flex;flex-direction:column;justify-content:space-between;height:100%;color:var(--ink)}
.nm-rank div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;font-size:13px;align-items:center}
.nm-rank i{grid-column:1/-1;height:6px;border-radius:var(--r-xs);background:var(--acc)}
.nm-key{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--ink3);white-space:nowrap}
.nm-key i{width:14px;border-top:2px solid var(--acc)}
.nm-key.d i{border-top:2px dashed var(--ink3)}
.nm-ink{color:var(--ink3)}
.adm .nm-pic,.adm .nm-spark{color:var(--ink)}
.adm .nm-rank i{background:var(--ink)}
.adm .nm-key i{border-top-color:var(--ink)}
.nm-state{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px;align-items:flex-start;color:var(--ink)}
.nm-big{padding:12px 0 0;display:flex;flex-direction:column;gap:12px}
.nm-big .nm-card{height:auto}.nm-big .nm-pic{height:200px}
.nm-stagec{flex:1;display:flex;flex-direction:column;gap:12px;padding:16px}
.nm-stagec .nm-card{width:auto}`;
  // Sample shapes only. Every value beside them is a slot.
  const P1 = '0,74 25,70 50,72 75,58 100,62 125,48 150,52 175,40 200,44 225,30 250,34 275,22 300,18';
  const P0 = '0,82 25,80 50,76 75,74 100,70 125,66 150,64 175,60 200,58 225,52 250,50 275,46 300,42';
  const P2 = '0,60 25,52 50,66 75,48 100,58 125,44 150,62 175,50 200,40 225,54 250,38 275,46 300,36';
  const poly = (pts, extra = '') => `<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"${extra}/>`;
  const sparkSvg = (cls, pts) => `<svg class="${cls}" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${poly(pts)}</svg>`;
  const lineSvg = (pts, last) => `<svg class="nm-line" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">${last ? `<g class="nm-ink">${poly(last, ' stroke-dasharray="4 4" stroke-width="1.5"')}</g>` : ''}${poly(pts)}</svg>`;
  const axis = (a, b, c) => `<div class="nm-ax"><span>${a}</span><span>${b}</span><span>${c}</span></div>`;
  const bars = (hs) => `<div class="nm-bars">${hs.map((h) => `<i style="height:${h}%"></i>`).join('')}</div>`;
  const gcard = ({ title, period = '', value, pic, line, key = '' }) =>
    `<div class="card nm-card"><div class="nm-ch"><b>${title}</b></div><div class="nm-cn num">${value}${key || period ? `<span class="sp"></span>${key || `<span class="q nm-per">${period}</span>`}` : ''}</div><div class="nm-pic">${pic}</div><div class="q nm-cl">${line}</div></div>`;
  const hero = ({ lab, value, line, pts, extra = '' }) => `<div class="card pad nm-hero"><div class="lab">${lab}</div><div class="nm-hrow"><div class="hero-n num">${value}</div>${pts ? sparkSvg('nm-spark', pts) : ''}</div>${line ? `<div class="q">${line}</div>` : ''}${extra}</div>`;
  const mini = (pts) => sparkSvg('nm-mini', pts);

  // Supplier Business
  const SF = 'lib/vendor-funnel';
  const supHero = hero({ lab: 'Booked · 1–30 Nov', value: slot('count', SF, true), line: `${peso('lib/php.ts · formatPhp')} booked`, pts: P1 });
  const supList = rows(
    row({ t: 'Looked at you', s: 'Couples who opened your page', eb: count('n', SF), e: mini(P2), chev: true }),
    row({ t: 'Asked', s: `Usually replies in ${slot('time', 'lib/vendor-reply-time')}`, eb: count('n', SF), e: mini(P0), chev: true }),
  );
  const cLooked = gcard({ title: 'Looked at you', period: '1–30 Nov', key: `<span class="nm-key"><i></i>This year</span><span class="nm-key d"><i></i>Last year</span>`, value: `${count('n', 'lib/vendor-growth-series')}<span class="q">looked</span>`, pic: `${lineSvg(P1, P0)}${axis('1 Nov', '15 Nov', '30 Nov')}`, line: slot('one sentence, in words', 'lib/analytics-vs-last-year') });
  const cAsked = gcard({ title: 'Asked', period: '1–30 Nov', value: `${count('n', 'lib/vendor-inquiry-analytics')}<span class="q">asked</span>`, pic: `${lineSvg(P2)}${axis('1 Nov', '15 Nov', '30 Nov')}`, line: slot('one sentence, in words', 'lib/vendor-inquiry-analytics') });
  const cBooked = gcard({ title: 'Bookings by month', period: 'Dec–Nov', value: `${count('n', 'lib/vendor-booking-series')}<span class="q">booked</span>`, pic: `${bars([28, 36, 40, 22, 18, 30, 26, 44, 52, 60, 74, 88])}${axis('Dec', 'May', 'Nov')}`, line: slot('one sentence, in words', 'lib/vendor-booking-series') });
  const cFrom = gcard({ title: 'Where bookings come from', period: '1–30 Nov', value: `${slot('top source', 'lib/vendor-source-attribution')}`, pic: `<div class="nm-rank">${[['Setnayan search', 88], ['Your shop link', 46], ['Browsing a category', 30], ["A friend's share", 12]].map(([w, p]) => `<div><span>${w}</span><b class="num">${count('n', 'lib/vendor-source-attribution')}</b><i style="width:${p}%"></i></div>`).join('')}</div>`, line: slot('one sentence, in words', 'lib/vendor-source-attribution') });
  const supCards = [cLooked, cAsked, cBooked, cFrom];
  const supPage = ({ heroHtml = supHero, list = supList, cards = supCards, overlay = '', segOn = 0 } = {}) => shell({
    fam: 'sup', on: 'Shop', back: true, title: 'Business', actions: seg(['30 days', '12 months'], segOn),
    list: `${heroHtml}${list}${cards.length ? `<div class="only-phone col-g" style="flex:none"><div class="lab">Graphs</div><div class="nm-car">${cards.slice(0, 2).join('')}</div></div>` : ''}`,
    detail: cards.length ? `<div class="lab" style="padding-top:4px">Graphs</div><div class="nm-grid">${cards.join('')}</div>` : '', overlay });
  const supFull = supPage();
  const supEmpty = supPage({ heroHtml: `<div class="card">${empty({ fact: 'Nothing booked in these days yet', action: 'Show 12 months', icon: 'calendar' })}</div>`, cards: [] });
  const supFailed = supPage({
    heroHtml: `<div class="card pad nm-hero"><div class="lab">Booked · 1–30 Nov</div><div class="hero-n">${readFailed("Couldn't read")}</div><div class="rowf">${btn('Try again', { icon: 'rotate-cw', rank: 'main' })}</div></div>`,
    list: rows(row({ t: 'Looked at you', s: 'Couples who opened your page', eb: count('n', SF), e: mini(P2), chev: true }), row({ t: 'Asked', s: 'Couples who sent a message', eb: readFailed() })),
    cards: [gcard({ title: 'Looked at you', period: '1–30 Nov', value: readFailed("Couldn't read"), pic: `<div class="nm-state"><span class="q">This graph did not load.</span>${btn('Try again', { icon: 'rotate-cw' })}</div>`, line: '' }), cAsked] });
  const gk = gcard({ title: 'Looked at you', period: '1–30 Nov', value: sk(90, 22), pic: sk('100%', 144, 'border-radius:var(--r-sm)'), line: `${sk('90%', 11)}` });
  const supLoading = supPage({
    heroHtml: `<div class="card pad nm-hero"><div class="lab">Booked · 1–30 Nov</div><div class="nm-hrow">${sk(120, 30)}<span class="sp"></span>${sk(104, 32)}</div>${sk(140, 12)}</div>`,
    list: rows(`<div class="row"><div class="t"><b>Looked at you</b><span>Couples who opened your page</span></div>${sk(44, 14)}</div>`, `<div class="row"><div class="t"><b>Asked</b>${sk(130, 10, 'margin-top:8px')}</div>${sk(44, 14)}</div>`),
    cards: [gk, gcard({ title: 'Asked', period: '1–30 Nov', value: sk(90, 22), pic: sk('100%', 144, 'border-radius:var(--r-sm)'), line: sk('90%', 11) }), gcard({ title: 'Bookings by month', period: 'Dec–Nov', value: sk(90, 22), pic: sk('100%', 144, 'border-radius:var(--r-sm)'), line: sk('90%', 11) })] });
  const supWhole = shell({ fam: 'sup', on: 'Shop', back: true, title: 'Business', list: errorState({ broke: "Couldn't read your shop", kept: 'Nothing was changed.' }) });
  const opened = rise({ title: 'Looked at you', body: `<div class="nm-big">${gcard({ title: 'Three years', period: 'Jan–Dec', key: `<span class="nm-key"><i></i>2026</span><span class="nm-key d"><i></i>2025</span>`, value: `${count('n', 'lib/vendor-growth-series')}<span class="q">this year</span>`, pic: `${lineSvg(P1, P0)}${axis('Jan', 'Jun', 'Dec')}`, line: slot('one sentence, in words', 'lib/analytics-vs-last-year') })}${rows(row({ t: '2026', eb: count('n', 'lib/vendor-growth-series') }), row({ t: '2025', eb: count('n', 'lib/vendor-growth-series') }), row({ t: '2024', eb: count('n', 'lib/vendor-growth-series') }))}${rows(row({ t: slot('one recommendation', 'lib/vendor-growth-recs'), chev: true }))}</div>` });
  const supOpened = supPage({ overlay: opened });

  // One card shape, every state (bare stage)
  const stage = (card) => `<div class="col"><div class="nm-stagec">${card}</div></div>`;
  const cEmpty = gcard({ title: 'Bookings by month', period: 'Dec–Nov', value: '<span class="q" style="font-weight:400;font-size:15px">Nothing booked yet</span>', pic: `<div class="nm-bars"></div>${axis('Dec', 'May', 'Nov')}`, line: '' });
  const cFail = gcard({ title: 'Asked', period: '1–30 Nov', value: readFailed("Couldn't read"), pic: `<div class="nm-state"><span class="q">This graph did not load.</span>${btn('Try again', { icon: 'rotate-cw' })}</div>`, line: '' });
  const cNot = gcard({ title: 'Error rate', period: '', value: '<span class="q" style="font-weight:400;font-size:15px">Not measured yet</span>', pic: `<div class="nm-line"></div>${axis('', '', '')}`, line: '' });

  // Admin App performance
  const AF = 'lib/telemetry/fault-issues.server · readFaultIssues';
  const AL = 'lib/telemetry/load-timing.server · fetchLoadTimeStats';
  const admPin = `${sel('App health')}${sel('Last 24 hours')}<span class="sp"></span>`;
  const admHero = hero({ lab: 'Problems · 5 Dec 2 pm to 6 Dec 2 pm', value: slot('count', AF, true), pts: P2 });
  const admList = rows(
    row({ t: 'Page loads · p50', s: 'Half of loads are faster', eb: slot('ms', AL), e: mini(P0), chev: true }),
    row({ t: 'Page loads · p95', s: 'Slowest one in twenty', eb: slot('ms', AL), e: mini(P2), chev: true }),
  );
  const aLoads = gcard({ title: 'Page loads (p50 / p95)', period: '24 hours', key: `<span class="nm-key"><i></i>p50</span><span class="nm-key d"><i></i>p95</span>`, value: `${slot('ms', AL)}<span class="q">p50</span>`, pic: `${lineSvg(P0.replace(/,(\d+)/g, (m, y) => `,${Math.min(96, +y + 8)}`), P2.replace(/,(\d+)/g, (m, y) => `,${Math.max(6, +y - 26)}`))}${axis('2 pm', '2 am', '2 pm')}`, line: slot('one sentence, in words', AL) });
  const aProb = gcard({ title: 'Problems by hour', period: '24 hours', value: `${slot('count', AF)}<span class="q">problems</span>`, pic: `${bars([12, 8, 6, 4, 4, 2, 6, 10, 22, 30, 26, 18, 14, 20, 34, 28, 16, 12, 10, 14, 18, 12, 8, 6])}${axis('2 pm', '2 am', '2 pm')}`, line: slot('one sentence, in words', AF) });
  const admCards = [aLoads, aProb, cNot];
  const admPage = ({ heroHtml = admHero, list = admList, cards = admCards } = {}) => shell({ fam: 'adm', on: 'Insights', title: 'Insights', pin: admPin,
    list: `${heroHtml}${list}${cards.length ? `<div class="only-phone col-g" style="flex:none"><div class="lab">Graphs</div><div class="nm-car">${cards.slice(0, 2).join('')}</div></div>` : ''}`,
    detail: cards.length ? `<div class="lab" style="padding-top:4px">Graphs</div><div class="nm-grid">${cards.join('')}</div>` : '' });
  const admFull = admPage();
  const admFailed = admPage({ heroHtml: `<div class="card pad nm-hero"><div class="lab">Problems · 5 Dec 2 pm to 6 Dec 2 pm</div><div class="hero-n">${readFailed("Couldn't read")}</div><div class="rowf">${btn('Try again', { icon: 'rotate-cw', rank: 'main' })}</div></div>`,
    list: rows(row({ t: 'Page loads · p50', s: 'Half of loads are faster', eb: readFailed() }), row({ t: 'Page loads · p95', s: 'Slowest one in twenty', eb: readFailed() })), cards: [] });

  // Host Budget: the same hero rule
  const RM = 'resolveEventMoney';
  const budget = shell({ on: 'Today', title: 'Budget',
    list: `${hero({ lab: 'Still owed · as of 6 Dec', value: peso(RM, true), line: `${peso(RM)} left of target` })}${rows(row({ t: 'Target', eb: peso('events_host.estimated_budget_centavos') }), row({ t: 'Agreed', eb: peso(RM) }), row({ t: 'Paid', eb: peso(RM) }))}<div class="lab">Due next</div>${rows(row({ t: 'Lira Catering', s: 'Reservation fee · 14 Dec', eb: peso('event_vendor_money_read'), chev: true }), row({ t: 'Studio Amihan', s: 'Hidden by the supplier', eb: '—' }))}`,
    thumb: `${ib('sliders-horizontal', 'fill')}<span class="sp"></span>${ib('search', 'fill')}${btn('Record', { icon: 'plus', rank: 'main' })}` });

  // Phone frames are 844 tall (a common 390 phone) so one whole card shows before the page scrolls.
  const PH = 844;
  const states4 = (fam, s, note = {}) => [false, true].map((dark) => strip([['full', 'Full'], ['empty', 'Empty'], ['failed', 'Failed read'], ['loading', 'Loading']].filter(([k]) => s[k]).map(([k, label]) => fr('p390', fam, dark, label, s[k], dark ? '' : note[k] || '', PH)))).join('');
  const sizeRow = (fam, pageFn, cards, dark, notes = {}) => strip(
    fr('p320', fam, dark, 'Full', pageFn({ cards }), notes.p320 || '', 900),
    fr('fold', fam, dark, 'Full', pageFn({ cards: cards.slice(0, 2) }), notes.fold || '', 870),
    fr('t1024', fam, dark, 'Full', pageFn({ cards: cards.slice(0, 2) }), notes.t1024 || '', 860),
    fr('d1280', fam, dark, 'Full', pageFn({ cards }), notes.d1280 || '', 860));

  return board({
    file: 'layout-numbers.html', title: 'Numbers and insights', kind: 'Layout 11 of 14', css,
    lede: 'A page that reports how something is doing: supplier Business, admin Insights, host Budget. One number is large at the top, the others sit smaller in one hairline list, and every graph wears the same card shape.',
    r0: {
      exists: 'Approved: <code>analytics_one_shape_2026-11-21/analytics-one-shape.html</code> (one card shape: head 24 · number 44 · picture 144 · line 36, press opens three years). Shipped: <code>OneAnalyticsSection</code>, <code>performance/_components/business-doing.tsx</code>, <code>lib/vendor-funnel.ts</code>, <code>lib/analytics-vs-last-year.ts</code>, <code>ReadFailed</code>.',
      missing: 'The page around the cards. The approved drawing is two days older than Part I: it has no hero number, no named period and it shows "+%" above the picture. No failed read per card. No supplier 2027 colours. No admin frame.',
      delta: 'The approved card is kept as it is. This board wraps it in the Part I page: one hero number, a hairline list, then the cards. It adds the card\'s empty, failed and loading states and the two-pane and desktop layouts.',
    },
    proposed:
      section('Supplier Business · four states', 'Example: <code>/vendor-dashboard/shop/business</code>. The hero is Booked. The period is named in dates. The sparkline sits beside the number. Graph shapes here are sample shapes: every value is read and drawn as a slot.',
        states4('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading }, {
          full: 'One hero · two quiet rows · the cards. Days switch: PillSelector. No main button: the page only reads.',
          empty: 'One line, one action that widens the days.',
          failed: 'The hero says "Couldn\'t read", never 0. The rows that read stay true.',
          loading: 'Ghost. Titles and the period show; numbers are grey blocks. Sheen 1400.',
        })) +
      section('One card shape, every state', 'The approved card: head 24, number row 44, picture 144, line 36, on every graph. The dates sit on the axis or beside the number. One series, one colour: the accent, or ink in admin. Hairline baseline, tabular numbers, no fill, no percent pill. "Not measured yet" is its own state.',
        strip(
          frame({ fam: 'sup', h: 368, title: 'Line · this year and last', note: 'Two lines, so a key. Last year is dashed and muted.' }, stage(cLooked)),
          frame({ fam: 'sup', h: 368, title: 'Bars', note: 'Rounded tops, anchored to the baseline.' }, stage(cBooked)),
          frame({ fam: 'sup', h: 368, title: 'Ranked', note: 'Thin bars. The words stay in ink.' }, stage(cFrom)),
          frame({ fam: 'sup', h: 368, title: 'Empty' }, stage(cEmpty)),
          frame({ fam: 'sup', h: 368, title: 'Failed read', note: 'Fails alone. The other cards stay.' }, stage(cFail)),
          frame({ fam: 'adm', h: 368, title: 'Not measured yet', note: 'Never drawn as 0 or as a failure.' }, stage(cNot)),
        ) +
        strip(
          frame({ fam: 'sup', dark: true, h: 368, title: 'Line · this year and last' }, stage(cLooked)),
          frame({ fam: 'sup', dark: true, h: 368, title: 'Bars' }, stage(cBooked)),
          frame({ fam: 'sup', dark: true, h: 368, title: 'Failed read' }, stage(cFail)),
          frame({ fam: 'adm', dark: true, h: 368, title: 'Not measured yet' }, stage(cNot)),
        )) +
      section('A row or a card opened', 'As approved: a press opens the graph full screen with three years and one recommendation. RiseScreen, Move 320 Spring. On two panes the same graph shows in the right pane instead.',
        strip(fr('p390', 'sup', false, 'Opened · RiseScreen', supOpened, 'One line per year. Yearly totals are read.', PH), fr('p390', 'sup', true, 'Opened · RiseScreen', supOpened, '', PH), fr('p390', 'sup', false, 'The whole page failed', supWhole, 'ErrorState, three beats. The shell stays.', PH))) +
      section('Admin Insights', 'Example: <code>/admin/app-performance</code>. The same page in the monochrome admin look. One masthead, one hero, View and period as two dropdowns (PickMenu). A number that is not measured yet says so.',
        states4('adm', { full: admFull, failed: admFailed }, { full: 'Hero: Problems. The series colour is ink.', failed: 'Each value says "Couldn\'t read". None shows 0.' })) +
      section('Host Budget · the same rule', 'Example: <code>/dashboard/[eventId]/budget</code>. The approved Budget list (3 Dec) is unchanged. Only its four equal numbers change: Still owed is the hero, the other three sit in one hairline list. A hidden amount draws a dash.',
        strip(fr('p390', 'ev', false, 'Budget', budget, 'Every amount comes from the one reader.'), fr('p390', 'ev', true, 'Budget', budget))) +
      section('Every screen size (K5)', 'Phone: one column, the cards as one row to swipe. Foldable open and tablet: numbers on the left, graphs on the right. Desktop: the rail, the numbers, and the graphs two across. The card keeps its height at every width.',
        sizeRow('sup', supPage, supCards, false, { p320: 'Drawn tall to show one whole card.', fold: 'List left, graphs right.', t1024: 'Rail + two panes.', d1280: 'Rail + two panes, graphs two across.' }) +
        sizeRow('sup', supPage, supCards, true) +
        strip(fr('fold', 'adm', false, 'Admin', admPage({ cards: admCards.slice(0, 2) }), '', 930), fr('d1280', 'adm', false, 'Admin', admFull, '', 860), fr('fold', 'adm', true, 'Admin', admPage({ cards: admCards.slice(0, 2) }), '', 930), fr('d1280', 'adm', true, 'Admin', admFull, '', 860))),
    now: nowView(
      [nowFig('business', 'Supplier Business today · 375'), nowFig('insights', 'Admin Insights today · 375')],
      [
        'Supplier Business: the big heading "How is my business doing" stands where a masthead should be. The first line packs three numbers into one sentence.',
        'P2. At 1280 the month bars did not draw: blank space over the caption.',
        'P2. Bars grow on four speeds that are not in the motion standard. Five pulse or spin loaders in the tree.',
        'Admin Insights: two mastheads stacked ("Insights", then "Numbers").',
        'P1. Admin overview: 7 equal tiles and 14 chart cards, two with no data, green and red percent pills in raw hex, a raw select with "Apply".',
        '"Uptime" and "Error rate" are not measured yet and show a dash.',
        'Host Budget: four equal numbers with ⓘ. A tour opens over them on the first visit.',
        'Shots carry fixture prices and counts. None is lettered on this board.',
      ]),
    notes: `<h3>Screens this layout covers</h3>${urlTable([
      ['Supplier', 5, ['/vendor-dashboard/shop/business', '/vendor-dashboard/track-record', '/vendor-dashboard/(.)track-record', '/vendor-dashboard/deep-search', '/vendor-dashboard/shop/badges']],
      ['Admin', 3, ['/admin/app-performance', '/admin/app-performance?tab=offline', '/admin/money']],
      ['Host', 1, ['/dashboard/[eventId]/budget']],
    ])}
      <h3>Rules this board follows</h3>${li([
        'Part I rule 3: one hero metric, large, at the top. The others are smaller, in one hairline list. Never a row of equal number cards.',
        'Part I: the exact period in dates, tabular numbers, a sparkline in place of percent pills, hairlines and no shadows.',
        'One reader per number (CLAUDE.md § 4). Each slot names its reader: <code>resolveEventMoney</code>, <code>lib/vendor-funnel</code>, <code>lib/php.ts</code>.',
        'Honest states: empty, not measured, failed and loading never look alike. A failed number says "Couldn\'t read".',
        'Graphs: one series in the accent or ink, a key only when there are two lines, words in ink and never in the series colour.',
        'K1: a reading page has no main button. Budget keeps its one, Record.',
        'Motion as approved: the line draws in Rise 700 Settle, bars grow on Spring, a press is Tap 100 and Release 280. Reduced motion: final values at once.',
      ])}
      <h3>What it removes</h3>${li([
        'The "How is my business doing" heading and the three-number sentence.',
        'Equal number tiles on admin and on Budget.',
        'Green and red percent pills, raw hex chart colours, the raw select with "Apply".',
        'The second admin masthead.',
        'Pulse and spin loaders, and the four off-standard bar speeds.',
      ])}
      <h3>Open questions for the owner</h3>${li([
        '<b>Which number is the hero.</b> Drawn as Booked for a supplier, Problems for admin, Still owed for a host. Confirm each.',
        '<b>Days.</b> The approved drawing says "30 days". The shipped switch says "28 days". Drawn as 30 days with the dates named.',
        '<b>The switch.</b> The approved card has a 30 days · 12 months switch inside every card. This board draws one switch for the page, as shipped. Confirm.',
        '<b>"Nothing above the carousel".</b> The 21 Nov approval keeps nothing above the cards. Part I (23 Nov) asks for a hero number on top. This board follows Part I.',
        '<b>"+% vs last year".</b> Approved on 21 Nov as a figure above the picture. Part I prefers a line to a percent pill. Drawn as the dashed line plus one sentence in words. A shop under a year old gets neither.',
        '<b>Admin Insights picker.</b> Drawn as two dropdowns: View and period. The views are today\'s list.',
        '<b>Not checked:</b> whether the analytics read keeps two full years of daily rows for every shop.',
      ])}`,
  });
}

// ═════════════════════════ 13 · Print sheet ═════════════════════════
function printSheet() {
  // The paper is the one place a literal white and a literal ink are right: paper does not follow the theme.
  const css = `${SEG_CSS}
.ps-stage{container-type:size;flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
.hbody>.ps-stage{flex:1}
.ps-paper{container-type:inline-size;flex:none;width:min(100cqw,calc(100cqh*210/297));aspect-ratio:210/297;background:#fff;color:#1A1816;border:1px solid rgb(26 24 22/.3);font-family:var(--f-ui);text-align:left;overflow:hidden}
.ps-paper.big{width:440px}
.ps-in{height:100%;padding:7cqw 8cqw 5cqw;display:flex;flex-direction:column;font-size:2.15cqw;line-height:1.4}
.ps-kick{font:1.7cqw/1.2 var(--f-mono);letter-spacing:.2em;text-transform:uppercase;text-align:center}
.ps-names{font-family:var(--f-hub);font-weight:600;font-size:7cqw;line-height:1.05;text-align:center;margin-top:1cqw}
.ps-date{text-align:center;font-size:2cqw;margin-top:.6cqw}
.ps-rule{border-top:1px solid rgb(26 24 22/.45);margin:2.2cqw 0}
.ps-rule.thick{border-top:.5cqw solid #1A1816;margin:1cqw 0 2.2cqw}
.ps-rule.dbl{border-top:1px solid #1A1816;border-bottom:1px solid #1A1816;height:.8cqw;margin:0 0 2cqw}
.ps-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3cqw 4cqw}
.ps-tb b{display:block;font-size:2.4cqw;font-weight:700;border-bottom:1px solid rgb(26 24 22/.45);padding-bottom:.6cqw;margin-bottom:.8cqw}
.ps-tb span{display:block}
.ps-az{columns:2;column-gap:5cqw}
.ps-az{font-size:1.95cqw}
.ps-az div{display:flex;align-items:baseline;gap:1cqw;break-inside:avoid;padding:.12cqw 0}
.ps-az i{flex:1;border-bottom:1px dotted rgb(26 24 22/.5);transform:translateY(-.5cqw)}
.ps-az b{font-weight:600;font-variant-numeric:tabular-nums}
.ps-dl{display:flex;justify-content:space-between;font:1.7cqw/1.2 var(--f-mono);letter-spacing:.08em;text-transform:uppercase}
.ps-photo{background:rgb(26 24 22/.08);position:relative;border:1px solid rgb(26 24 22/.2)}
.ps-photo span{position:absolute;left:1.4cqw;bottom:1cqw;font:1.5cqw/1.2 var(--f-mono);letter-spacing:.06em;text-transform:uppercase}
.ps-sec{font:600 2.4cqw/1.2 var(--f-ui);letter-spacing:.14em;text-transform:uppercase;text-align:center;margin:3cqw 0 2cqw}
.ps-ch{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2.4cqw}
.ps-ch p{margin:1cqw 0 0;font-size:1.9cqw}
.ps-foot{display:flex;align-items:center;gap:2cqw;font-size:1.8cqw;border-top:1px solid rgb(26 24 22/.45);padding-top:1.6cqw;margin-top:auto;font-variant-numeric:tabular-nums}
.ps-foot .sp{flex:1}
.ps-qr{width:15cqw;aspect-ratio:1;flex:none;background:#fff;border:.4cqw solid #1A1816;position:relative;display:grid;place-items:center;font:1.5cqw/1 var(--f-mono);letter-spacing:.08em}
.ps-qr i{position:absolute;width:26%;height:26%;border:.7cqw solid #1A1816}
.ps-qr i:nth-child(1){left:8%;top:8%}.ps-qr i:nth-child(2){right:8%;top:8%}.ps-qr i:nth-child(3){left:8%;bottom:8%}
.ps-paper .slot{font-size:1.8cqw;padding:.5cqw .9cqw;border-radius:.6cqw}
.ps-ghost{display:flex;flex-direction:column;gap:3cqw;align-items:center}
.ps-facts{display:flex;flex-direction:column}
.ps-warn{display:flex;align-items:center;gap:8px;font-size:14px;flex:none}
.ps-warn svg{color:var(--warn)}
.ps-warn>.t{flex:1;min-width:0}
.ps-paper .sk{background:rgb(26 24 22/.1)}
.ps-2{display:flex;flex-direction:column;gap:14px}
.hbody>.ps-2{flex:1;min-height:0}
.ps-2>.ps-stage{flex:1;min-height:0}
.ps-left{display:flex;flex-direction:column;gap:12px;flex:none}
.ps-rules{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 24px;max-width:1100px;margin-top:8px}
.ps-rules>div{border-top:1px solid var(--b-line);padding:10px 0}
.ps-rules b{display:block}.ps-rules span{font-size:13px;color:var(--b-mute)}
@container (min-width:600px){
  .cta-bar:has(.ps-ph){display:none}
  .ps-2{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:24px}
}`;
  const TABLES = [['Table 1', ['Ana Reyes', 'Miguel Cruz', 'Bea Santos', 'Jose Reyes', 'Liza Tan']], ['Table 2', ['Carmela Reyes', 'Paolo Lim', 'Rina Uy', 'Marco Sy', 'Ines Go']], ['Table 3', ['Tomas Cruz', 'Nena Cruz', 'Luis Ramos', 'Clara Ramos', 'Jun Dela Paz']], ['Table 4', ['Maya Ong', 'Rafa Ong', 'Bing Chua', 'Tess Chua', 'Noel Yap']], ['Table 5', ['Dina Lao', 'Carlo Lao', 'Mila Sison', 'Ed Sison', 'Joy Aquino']], ['Table 6', ['Vic Santos', 'Lorna Santos', 'Pia Gomez', 'Ben Gomez', 'Sol Diaz']]];
  TABLES.push(['Table 7', ['Aida Roque', 'Nilo Roque', 'Gina Abad', 'Rey Abad', 'Fe Luna']], ['Table 8', ['Art Mendoza', 'Cora Mendoza', 'Dan Ferrer', 'Lyn Ferrer', 'Omar Vega']], ['Table 9', ['Belen Castro', 'Ramon Castro', 'Tina Flores', 'Gil Flores', 'Sam Navarro']], ['Table 10', ['Elsa Pascual', 'Rudy Pascual', 'Kat Rivera', 'Leo Rivera', 'Mon Salazar']], ['Table 11', ['Chit Torres', 'Ador Torres', 'Jen Valdez', 'Rob Valdez', 'Susan Yu']], ['Table 12', ['Baby Zamora', 'Tony Zamora', 'Weng Bautista', 'Jojo Bautista', 'Alma Cortez']]);
  const lastFirst = (n) => { const i = n.indexOf(' '); return `${n.slice(i + 1)}, ${n.slice(0, i)}`; };
  const AZ = TABLES.flatMap(([t, ns]) => ns.map((n) => [lastFirst(n), t])).sort((a, b) => a[0].localeCompare(b[0]));
  const head = `<div class="ps-kick">Find your table</div><div class="ps-names">Ana &amp; Miguel</div><div class="ps-date">March 13, 2027</div><div class="ps-rule"></div>`;
  const foot = (reader) => `<div class="ps-foot"><span>${slot('n seated', 'lib/seating.ts')}</span><span class="sp"></span><span>Page ${slot('n of n', reader)}</span></div>`;
  const paper = (inner, big = false) => `<div class="ps-paper${big ? ' big' : ''}"><div class="ps-in">${inner}</div></div>`;
  const chartTable = `${head}<div class="ps-cols">${TABLES.map(([t, ns]) => `<div class="ps-tb"><b>${t}</b>${ns.map((n) => `<span>${n}</span>`).join('')}</div>`).join('')}</div>${foot('lib/print-entrance-chart.ts')}`;
  const chartAz = `${head}<div class="ps-az">${AZ.map(([n, t]) => `<div><span>${n}</span><i></i><b>${t}</b></div>`).join('')}</div>${foot('lib/print-entrance-chart.ts')}`;
  const qr = (label = 'QR') => `<div class="ps-qr"><i></i><i></i><i></i>${label}</div>`;
  const keepsake = `<div class="ps-rule dbl"></div><div class="ps-kick">Set na 'yan · Commemorative Edition</div><div class="ps-names">Ana &amp; Miguel</div><div class="ps-rule" style="margin-bottom:1cqw"></div><div class="ps-dl"><span>Tagaytay</span><span>The Wedding</span><span>March 13, 2027</span></div><div class="ps-rule thick"></div><div class="ps-photo" style="aspect-ratio:16/8"><span>photo · the lead picture</span></div><div class="ps-sec">As the Day Unfolded</div><div class="ps-ch">${['ceremony', 'first dance', 'send-off'].map((w) => `<div><div class="ps-photo" style="aspect-ratio:4/3"><span>photo · ${w}</span></div><p>${slot('time', 'keepsake-layout.ts')}</p></div>`).join('')}</div><div class="ps-sec">What They Said</div><div style="text-align:center">${slot('a guest wish, in their words', 'keepsake-layout.ts')}</div><div class="ps-foot">${qr()}<span><b>Scan to watch</b><br>Powered by Setnayan</span><span class="sp"></span><span>Page ${slot('n of n', 'a4-pagination')}</span></div>`;

  // The on-screen page: host seat chart
  const pin = (lay = 0) => `${seg(['By table', 'A to Z'], lay)}${sel('A4')}<span class="sp"></span>`;
  const buttons = (state = '') => `<div class="eq ps-ph">${btn('Download PDF', { icon: 'download' })}${btn(state === 'working' ? 'Making your chart…' : 'Print', { icon: state === 'working' ? null : 'printer', rank: 'main', cls: state === 'working' ? 'wait' : '' })}</div>`;
  const facts = (state = '') => `<div class="only-wide col-g" style="flex:none"><div class="card pad ps-facts"><div class="kv"><span>Paper</span><b>A4 · upright</b></div><div class="kv"><span>Pages</span><b class="num">${count('n', 'lib/print-entrance-chart.ts')}</b></div><div class="kv"><span>Seated</span><b class="num">${count('n', 'lib/seating.ts')}</b></div><div class="kv"><span>Not seated yet</span><b class="num">${count('n', 'lib/seating.ts')}</b></div></div>${btn(state === 'working' ? 'Making your chart…' : 'Print', { icon: state === 'working' ? null : 'printer', rank: 'main', cls: `cta${state === 'working' ? ' wait' : ''}` })}${btn('Download PDF', { icon: 'download', cls: 'cta' })}</div>`;
  const stage = (p) => `<div class="ps-stage">${p}</div>`;
  const page = ({ p = paper(chartTable), lay = 0, state = '', extra = '', overlay = '', toastHtml = '' } = {}) => shell({
    on: 'Guests', back: true, title: 'Entrance seating chart', pin: pin(lay),
    list: `${extra}${facts(state)}<div class="only-phone ps-stage">${p}</div>`, detail: stage(p), cta: buttons(state), overlay, toast: toastHtml });
  const full = page();
  const emptyS = shell({ on: 'Guests', back: true, title: 'Entrance seating chart', list: `<div class="card">${empty({ fact: 'No one is seated yet', action: 'Open Seat plan', icon: 'armchair' })}</div>` });
  const failed = shell({ on: 'Guests', back: true, title: 'Entrance seating chart', list: errorState({ broke: "Couldn't read your guest list", kept: 'Your seat plan is unchanged.' }) });
  const ghostPaper = paper(`<div class="ps-ghost">${sk('30%', 0, 'height:1.6cqw')}${sk('60%', 0, 'height:6cqw')}${sk('24%', 0, 'height:1.8cqw')}</div><div class="ps-rule"></div><div class="ps-cols">${[0, 1, 2, 3, 4, 5].map(() => `<div style="display:flex;flex-direction:column;gap:1.4cqw">${sk('70%', 0, 'height:2.4cqw')}${[80, 64, 72, 58].map((w) => sk(`${w}%`, 0, 'height:1.6cqw')).join('')}</div>`).join('')}</div>`);
  const loading = shell({ on: 'Guests', back: true, title: 'Entrance seating chart', pin: pin(), list: `<div class="ps-stage">${ghostPaper}</div>`, cta: `<div class="eq">${sk('100%', 40, 'border-radius:var(--r-full)')}${sk('100%', 40, 'border-radius:var(--r-full)')}</div>` });
  const working = page({ state: 'working' });
  const done = page({ toastHtml: toast('Sent to your downloads').replace('class="toast', 'style="--tb:148px" class="toast') });
  const failMake = page({ toastHtml: toast("Couldn't make the PDF. Nothing changed.", { bad: true, retry: true }).replace('class="toast', 'style="--tb:148px" class="toast') });
  const tooLong = page({ extra: `<div class="ps-warn">${ic('triangle-alert', 18)}<span class="t">Too long for A4.</span>${btn('Use A3')}</div>` });
  const sizeSheet = sheet({ title: 'Paper size', auto: true, body: `<div style="margin:0 -8px">${['A4 · 210 × 297 mm', 'A3 · 297 × 420 mm', 'A2 · 420 × 594 mm'].map((w, i) => `<div class="mi${i === 0 ? ' on' : ''}"><span>${w}</span><span class="sp"></span>${i === 0 ? ic('check', 18) : ''}</div>`).join('')}</div>` });
  const pick = page({ overlay: sizeSheet });
  const azPage = page({ p: paper(chartAz), lay: 1 });

  // Guest keepsake (/[slug]/print): the same page inside the Event Hub theme
  const hubPage = (o) => hubShell({ title: 'Print keepsake', noNav: true, ...o });
  const keep = hubPage({ body: `<div class="ps-2"><div class="ps-left"><div class="rowf">${seg(['A4 booklet', 'A3 sheet'], 0)}</div><div class="only-wide col-g">${btn('Print', { icon: 'printer', rank: 'main', cls: 'cta' })}${btn('Download PDF', { icon: 'download', cls: 'cta' })}</div></div>${stage(paper(keepsake))}</div>`, cta: `<div class="eq ps-ph">${btn('Download PDF', { icon: 'download' })}${btn('Print', { icon: 'printer', rank: 'main' })}</div>` });
  const keepEmpty = hubPage({ body: `<div class="card">${empty({ fact: 'This keepsake is not ready to print yet', action: 'Open my invitation', icon: 'mail-open' })}</div>` });

  const bigFig = (inner, title, note) => `<figure class="fig">${paper(inner, true)}<figcaption class="cap" style="--capw:440px"><b>${title}</b><i>A4 upright</i>${note ? `<br>${note}` : ''}</figcaption></figure>`;
  const sizeRow = (dark, notes = {}) => strip(['p320', 'fold', 't1024', 'd1280'].map((s) => fr(s, 'ev', dark, 'Full', full, notes[s] || '')));

  return board({
    file: 'layout-print-sheet.html', title: 'Print sheet', kind: 'Layout 13 of 14', css,
    lede: 'Two parts. The page on screen shows the paper and offers one main button, Print. The paper itself is black ink on white, at every size and in dark mode too. Seat charts, QR sheets, keepsakes and receipts wear it.',
    r0: {
      exists: 'Approved: <code>table_prints_tent_vip_2026-12-05/index.html</code> (A4 layouts, "Page n of n", codes on every card) and <code>supplier_prints_2026-11-05/</code> (prints by purpose and size, QR decodes to the real address). Shipped: <code>seating/chart/_components/entrance-chart.tsx</code>, <code>lib/print-entrance-chart.ts</code>, <code>app/[slug]/print/print-toolbar.tsx</code>, <code>PillSelector</code>, <code>PickMenu</code>.',
      missing: 'One rule for every printable: what the screen page holds, what never prints, how a QR prints, where the page number goes. Lists that print as tables have no drawing. Three different print triggers ship today.',
      delta: 'No new look for the approved table prints. This board adds the shared frame around them: one on-screen page with one Print button, and one set of paper rules, shown on the seat chart and the guest keepsake.',
    },
    proposed:
      section('The page on screen · four states', 'Example: <code>/dashboard/[eventId]/seating/chart</code>. The shell, one pinned row (Layout as a PillSelector, paper size as a dropdown), the paper, and two ranked buttons at the thumb: Print is the main button, Download PDF is neutral. In dark the app goes dark and the paper stays white.',
        statesRows('ev', { full, empty: emptyS, failed, loading }, { note: {
          full: 'The preview is the real first page, to scale.',
          empty: 'Nothing to print yet. One line, one action. No paper, no Print.',
          failed: 'Never a blank sheet. Three beats, one Try again.',
          loading: 'Ghost paper mirrors the sheet. Sheen 1400.',
        } })) +
      `<section class="sec"><h2>The paper</h2><p>A4 upright, drawn to scale. These sheets are the same in light and dark. The white and the ink here are literal values: paper does not follow the theme.</p><div class="strip">${bigFig(chartTable, 'Seat chart · By table', 'Names in three columns. Hairline rules. No colour.')}${bigFig(chartAz, 'Seat chart · A to Z', 'Table aligned right. Tabular numbers.')}${bigFig(keepsake, 'Guest keepsake · page 1', 'Photos are slots. The QR is ink on white, last on the page.')}</div>
      <div class="ps-rules">
        <div><b>Ink on white</b><span>Words and rules print in ink <code>#1A1816</code> on white <code>#fff</code>. No accent colour, no theme colour, no shadow.</span></div>
        <div><b>QR codes</b><span>Always ink on white with a quiet margin. Each decodes to the real address. Never tinted, never on a photo.</span></div>
        <div><b>What never prints</b><span>The shell, the bars, buttons, toasts and the pinned row. Only the sheet reaches the paper.</span></div>
        <div><b>Rules and numbers</b><span>Hairline rules only. Tabular numbers. "Page n of n" at the foot of every page, read from the pagination.</span></div>
        <div><b>Margins</b><span>Drawn at about 15 mm. Nothing sits closer to the edge, so home printers do not clip it.</span></div>
        <div><b>Slots</b><span>Counts, times and page numbers are dashed slots here. In the app they are read, never typed.</span></div>
      </div></section>` +
      section('Steps and pop-ups', 'Print opens the browser\'s print box. A slow file names its step in the button. Paper size is a dropdown that rises as a sheet on a phone (PickMenu). A list too long for the paper says so and offers the next size.',
        strip(
          fr('p390', 'ev', false, 'Making the file', working, 'The button names its step. No spinner.'),
          fr('p390', 'ev', false, 'Done · toast', done, 'Toast from the bottom, Move 320 Spring.'),
          fr('p390', 'ev', false, 'Did not work · toast', failMake, 'Plain reason and Try again.'),
          fr('p390', 'ev', false, 'Too long for the paper', tooLong, 'One line and one neutral button.'),
          fr('p390', 'ev', false, 'Paper size · Dropdown', pick, 'PickMenu. Rises as a sheet, Move 320.'),
          fr('p390', 'ev', false, 'Layout · A to Z', azPage, 'PillSelector. The picked view is ink.'),
        ) +
        strip(fr('p390', 'ev', true, 'Making the file', working), fr('p390', 'ev', true, 'Paper size · Dropdown', pick), fr('p390', 'ev', true, 'Layout · A to Z', azPage))) +
      section('Guest keepsake', 'Example: <code>/[slug]/print</code>. The same page inside the Event Hub, in the couple\'s theme: two themes shown, no dark. The paper is still white. A keepsake that is not ready gets one line and the "Open my invitation" button (E8).',
        strip(fr('p390', 'hub', false, 'Keepsake · full', keep, 'Back to the Hub in the head. One main button.'), fr('p390', 'hub', false, 'Keepsake · not ready', keepEmpty), fr('p390', 'hub2', false, 'Keepsake · full', keep), fr('fold', 'hub', false, 'Keepsake · foldable open', keep, 'Buttons left, paper right.'))) +
      section('Every screen size (K5)', 'Phone: the paper fills the column and the two buttons sit at the thumb. Foldable open and tablet: the facts and the buttons on the left, the paper on the right. Desktop: the rail, the facts, the paper. The paper always keeps its shape.',
        sizeRow(false, { p320: 'The paper shrinks to fit. Nothing is cut.', fold: 'Facts and buttons left, paper right.', t1024: 'Rail + two panes.', d1280: 'Rail + two panes.' }) + sizeRow(true)),
    now: nowView(
      [nowFig('chart', 'Entrance seating chart today · 375'), nowFig('invprint', 'Invitation QR print sheet today · 375')],
      [
        'Three different print triggers ship: a "Print production sheet" button, "Save PDF", and text that says to press ⌘P or Ctrl+P.',
        'Entrance seating chart: P3 framed back pill. The preview is mostly blank paper. LCP 6.6 s. No loading state in the folder.',
        'The empty chart draws a whole blank sheet with two small lines on it.',
        'Invitation QR sheet: P2 the print grid overflows 375 and the cards are cut off on the right.',
        'Papic crew poster: P2 the poster preview is wider than the phone.',
        'Camera join cards: P2 33 s to show the empty line.',
        'The guest keepsake <code>/[slug]/print</code> could not be reached by the audit without a guest link. Its words here come from the code.',
      ]),
    notes: `<h3>Screens this layout covers</h3>${urlTable([
      ['Host', 4, ['/dashboard/[eventId]/seating/chart', '/dashboard/[eventId]/invitation/print', '/dashboard/[eventId]/studio/papic/crew/poster', '/dashboard/[eventId]/studio/panood/cameras/print']],
      ['Guest', 4, ['/[slug]/print', '/receipts/[receiptId]', '/receipts/order/[orderId]', '/receipts/payment/[paymentId]']],
    ])}
      <h3>Rules this board follows</h3>${li([
        'K1: Print is the one main button. Download PDF is neutral. Every other control is a dropdown, a switch or a link.',
        'The paper is ink <code>#1A1816</code> on white, in light and in dark. This is the one place a literal white and ink are right. App code still reads them from the print stylesheet, not from a component.',
        'QR codes print ink on white, as the 5 Nov prints rule says, and decode to the real address.',
        'Honest states: nothing to print is one line and one action. A failed read never draws a blank sheet.',
        'Part I: hairlines, no shadows, tabular numbers, exact words. No count or page number is typed.',
        'K5: the paper keeps its shape at every width. Two panes from 600.',
      ])}
      <h3>What it removes</h3>${li([
        'The "press ⌘P / Ctrl+P" instruction text.',
        '"Save PDF" as the only button, and the round print button in a head.',
        'The gold kicker on the printed chart.',
        'The blank sheet shown when no one is seated.',
        'Print grids that overflow the phone.',
      ])}
      <h3>Open questions for the owner</h3>${li([
        '<b>Print or Save PDF.</b> Today the seat chart\'s one button is "Save PDF". This board makes Print the main button and "Download PDF" the second. Confirm the pair and the words.',
        '<b>Themed prints.</b> The approved table prints (5 Dec) and the 15 supplier looks (5 Nov) print in colour, with gold and theme pictures. This board\'s ink-on-white rule is drawn for sheets that are lists, codes and records. Should themed keepsakes and table prints keep their colour?',
        '<b>The keepsake.</b> It is an A3 sheet or an A4 booklet with photos. Drawn in ink with photo slots. Its real page was not reached by the audit.',
        '<b>Margins.</b> Drawn at about 15 mm. No standard states a print margin or a bleed.',
        '<b>Receipts.</b> Three receipt URLs sit in this layout. No receipt is drawn here. They would wear the same paper rules.',
        '<b>Caterer production sheet.</b> The layout map lists it under another layout, but it prints. It should follow these paper rules too.',
      ])}`,
  });
}

export const LAYOUTS_C = [guestHubPage, liveControl, numbers, printSheet];
