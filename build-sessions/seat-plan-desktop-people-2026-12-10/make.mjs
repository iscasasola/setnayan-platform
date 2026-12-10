// Seat plan · People in List view — tables on the left, guests to seat on the right (owner's "simplest version",
// 10 Dec 2026). `node make.mjs` writes index.html (script-free). Drawing only: no app code reads this.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FONT = '../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk';

/* ── icons (Lucide shapes, stroke 1.75) ── */
const P = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  move: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  unseat: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/>',
  grip: '<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  retry: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  okc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  pointer: '<path d="M4 4l7.07 17 2.51-7.39L21 11.07z"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};
const ico = (k, s = 16) =>
  `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;
const ini = (n) => n.split(' ').filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
const dot = (side) => `<i class="dot ${side === 'b' ? 'bride' : side === 'g' ? 'groom' : 'both'}"></i>`;

/* ── people ── */
// [name, side, group, plusCount]
const TO_SEAT = [
  ['Tess Lim', 'b', 'Barkada'],
  ['Miguel Cruz', 'g', 'Office', 2],
  ['Lorna Dizon', 'b', 'Family'],
  ['Paolo Reyes', 'g', 'Barkada'],
  ['Kat Mendoza', 'b', 'Choir'],
  ['Jun Villanueva', 'g', 'Family'],
  ['Bea Ocampo', 'o', 'Barkada'],
  ['Mark Tan', 'g', 'Office'],
  ['Celia Ramos', 'b', 'Family'],
  ['Dindo Aquino', 'g', 'Family'],
  ['Ivy Bautista', 'b', 'Choir'],
  ['Noel Garcia', 'g', 'Office'],
  ['Rica Flores', 'b', 'Barkada'],
  ['Andoy Pascual', 'g', 'Family'],
  ['Liza Torres', 'b', 'Choir'],
  ['Gab Navarro', 'o', 'Barkada'],
]; // 16 rows · 18 people (Miguel brings 2)
// Table 5's people: [name, side, group, bringerShort]
const TABLE5 = [
  ['Carlo Santos', 'g', 'Office'],
  ['Joy Santos', 'b', 'Office', 'Carlo'],
  ['Edwin Lopez', 'g', 'Office'],
  ['Grace Lopez', 'b', 'Office'],
  ['Arnel Sy', 'g', 'Barkada'],
  ['Pia Sy', 'b', 'Barkada'],
  ['Toni Rivera', 'o', 'Barkada'],
];
const FIRSTS = ['Ana', 'Ben', 'Cris', 'Dina', 'Eli', 'Fe', 'Gino', 'Hazel', 'Ian', 'Joan', 'Ken', 'Lea', 'Mon', 'Nina', 'Oca', 'Pat'];
const FULL = [10, 10, 10, 9, 7, 10, 8, 10, 9, 6, 6, 7];
const ALL = Array(12).fill(10);
const SIDES = 'bgbgbgobgb';

/* ── a table card (seat-list.tsx › card / tableCard, drawn as shipped) ── */
function tableCard(i, seated, o = {}) {
  const id = i + 1;
  const cap = 10;
  const full = seated >= cap;
  const free = cap - seated;
  const name = `Table ${id}`;
  let cls = 'card';
  let foot = '';
  if (o.over) {
    cls += ' over';
    foot = `<span class="cfoot accentWord">${o.overName} lands on seat ${seated + 1}</span>`;
  } else if (o.overFull) {
    foot = `<span class="cfoot">${name} is full</span>`;
  } else if (o.pick) {
    if (full) cls += ' dim';
    foot = full ? `<span class="cfoot">Full</span>` : `<span class="cfoot accentWord">Tap to seat at seat ${seated + 1}</span>`;
  }
  const title = `<span class="ctitle">${name}${id === 1 ? ' <span class="vip">VIP</span>' : ''}</span>`;
  if (o.expanded) {
    const mini = miniPlan(id, o.phone ? 104 : 132);
    const rows = o.expanded.map((p, k) => seatRow(p, k + 1, { hover: o.hoverAt === k, lit: o.litAt === k, phone: o.phone })).join('');
    const empty = free > 0 ? emptyRow(free, seated + 1) : '';
    return `<div class="${cls} open${o.phone ? '' : ' span'}"><span class="ohead"><span class="ohText">${title}<span class="ctally">${seated} of ${cap} seats</span></span>${mini}<span class="chev">${ico('up', 18)}</span></span><div class="seatRows${o.phone ? '' : ' two'}">${rows}${empty}</div></div>`;
  }
  const faces = Array.from({ length: cap }, (_, c) => (o.added && c >= seated - o.added.length && c < seated ? `<span class="face sg">${o.added[c - (seated - o.added.length)]}</span>` : c < seated ? `<span class="face s${SIDES[(c + i) % 10]}">${FIRSTS[(c + i) % 16][0]}${'ABCDEFGHIJKLMNOP'[(c * 3 + i) % 16]}</span>` : '<span class="face empty"></span>')).join('');
  const pop = o.pop ? plusPop(o.pop) : '';
  return `<div class="${cls}"><span class="chead">${title}<span class="ctally">${seated} of ${cap} seats</span></span><span class="faces">${faces}</span>${foot}${pop}</div>`;
}
// 🧭 The open card's small plan (owner: "a small 2D Plan of just the tables and show where that table is"): the room's
// outline and every table in its 2D shape and place (the sweetheart long, the rounds round), no chairs, no names. The open
// table is lit with the accent outline. It reads from what the editor already holds (as seat-mini-map.tsx does).
function miniPlan(lit, w) {
  let t = `<rect x="2" y="2" width="296" height="146" rx="8" class="mRoom"/>`;
  t += `<rect x="122" y="12" width="56" height="12" rx="3" class="mTbl"/>`;
  for (let i = 0; i < 12; i++) {
    const cx = 34 + (i % 6) * 46.5;
    const cy = 62 + Math.floor(i / 6) * 50;
    t += `<circle cx="${cx}" cy="${cy}" r="15" class="${lit === i + 1 ? 'mLit' : 'mTbl'}"/>`;
  }
  return `<svg class="mini" width="${w}" height="${Math.round(w / 2)}" viewBox="0 0 300 150" role="img" aria-label="Where Table ${lit} is in the room">${t}</svg>`;
}
function seatRow([name, side, group, bringer], seat, { hover = false, lit = false, phone = false } = {}) {
  const meta = [`Seat ${seat}`, bringer ? `${bringer}’s +1` : group].join(' · ');
  return `<div class="row${bringer ? ' joined' : ''}${hover ? ' hover' : ''}${lit ? ' lit' : ''}">
    <span class="ava">${ini(name)}</span>
    <span class="who"><span class="nm">${dot(side)}<span class="nmt">${name}</span></span><span class="meta">${meta}</span></span>
    <span class="acts">${hover && !phone ? `<span class="btn danger">${ico('unseat', 15)}Remove</span>` : ''}</span>
  </div>`;
}
function emptyRow(free, from) {
  const words = free === 1 ? `Seat ${from}` : `Seats ${from} to ${from + free - 1}`;
  return `<div class="row"><span class="ava emptyAva"></span><span class="who"><span class="nm"><span class="nmt">${free} empty ${free === 1 ? 'seat' : 'seats'}</span></span><span class="meta">${words}</span></span><span></span></div>`;
}
// "Bring Miguel's +1s?" — a small question on the card it landed on (not a modal: the page stays live behind it).
// Asked ONLY when the table can't fit the guest and all their +1s (ruling 10 Dec). A normal seat never asks.
function plusPop({ name, table, free, plus }) {
  const fits = free - 1;
  return `<div class="pop" role="dialog" aria-label="${table} has ${free} free chairs">
    <p class="popT">${table} has ${free} free chairs.</p>
    <p class="popL">Seat ${name} and ${fits} of his ${plus}?</p>
    <div class="popB"><span class="obtn">Seat ${name} + ${fits}</span><span class="btn">Pick another table</span></div>
  </div>`;
}
const toast = (words) => `<div class="toast">${words}</div>`;

/* ── the guests-to-seat list (the details panel's MemberRow, trimmed) ── */
function guestRow([name, side, group, plus], o = {}) {
  return `<div class="grow${o.picked ? ' picked' : ''}${o.lifted ? ' lifted' : ''}">
    ${o.phone ? '' : o.readOnly ? '<span></span>' : `<span class="grip">${ico('grip', 16)}</span>`}
    <span class="ava sm">${ini(name)}</span>
    <span class="who"><span class="nm">${dot(side)}<span class="nmt">${name}</span>${plus ? `<span class="plus">+${plus}</span>` : ''}</span><span class="meta">${group}</span></span>
    ${o.table ? `<span class="badge">${o.table}</span>` : '<span></span>'}
  </div>`;
}
function guestList({ count, q = '', rows = TO_SEAT, line = '', picked = null, lifted = null, phone = false, hits = null }) {
  const search = `<label class="search">${ico('search', 16)}<span class="${q ? 'typed' : 'ph'}">${q || 'Search people…'}</span>${q ? `<span class="clear">${ico('x', 16)}</span>` : ''}</label>`;
  const list = hits
    ? hits.map((h) => guestRow(h, { table: h[4], phone })).join('')
    : rows.map((r) => guestRow(r, { picked: picked === r[0], lifted: lifted === r[0], phone })).join('');
  return {
    search,
    line: line ? `<p class="cLine">${line}</p>` : '',
    list: `<div class="glist">${list}</div>`,
    head: `<header class="cHead"><h3>To seat</h3><span class="count">${count}</span></header>`,
  };
}

/* ── chrome ── */
const seg = (items, on, cls = '') => `<div class="seg ${cls}">${items.map((t, i) => `<span class="${i === on ? 'on' : ''}">${t}</span>`).join('')}</div>`;
// 🧭 ONE bar (owner + controller, 10 Dec): Room · Tables · People · 3D replaces both “List · 2D · 3D” and the steps bar.
// Room = 2D Room step · Tables = 2D Tables step · People = the List (this drawing) · 3D = look only. White thumb, no ticks.
const MODES = ['Room', 'Tables', 'People', '3D'];
const mode = (on, cls = '') => seg(MODES, on, `mode ${cls}`);
function topDesk({ changes, failed }) {
  return `<div class="top"><div class="cmd">${seg(['Guests', 'Seats'], 1)}${mode(2)}<span class="sp"></span><span class="round">${ico('x', 18)}</span>${failed ? '' : `<span class="chip"><i class="cdot"></i>${changes} changes</span><span class="main">${ico('check', 16)}Done</span>`}<span class="round">${ico('sliders', 18)}</span></div></div>`;
}
function topPhone({ changes, failed }) {
  return `<div class="top phone"><div class="cmd">${seg(['Guests', 'Seats'], 1, 'small')}<span class="sp"></span><span class="round sm">${ico('x', 17)}</span>${failed ? '' : `<span class="main sm">${ico('check', 15)}Done</span>`}</div><div class="cmd">${mode(2, 'small')}<span class="sp"></span>${failed ? '' : `<span class="chip sm"><i class="cdot"></i>${changes} changes</span>`}</div></div>`;
}
// The picked guest's bar (seat-face-tray.tsx's held line) + their seating priority, the one place it is changed (ruling 10 Dec).
const heldLine = (name, phone = false) => `<div class="held"><span class="heldT"><b>Seating ${name}</b> — tap a table</span><span class="btn">Priority 4${ico('down', 15)}</span>${phone ? `<span class="btn round36" aria-label="Cancel">${ico('x', 15)}</span>` : `<span class="btn">${ico('x', 15)}Cancel</span>`}</div>`;
const ghost = (name, x, y) => `<div class="ghost" style="left:${x}px;top:${y}px"><span class="ava sm">${ini(name)}</span>${name}<span class="cursor">${ico('pointer', 18)}</span></div>`;

/* ── a state = what each surface shows ── */
function cards(st, phone) {
  return st.tables
    .map((n, i) => {
      const id = i + 1;
      const o = { phone, pick: !!st.picked };
      if (st.expand === id) Object.assign(o, { expanded: st.expandPeople, hoverAt: phone ? -1 : st.hoverAt, litAt: phone ? -1 : st.litAt });
      if (st.over === id) Object.assign(o, { over: true, overName: st.dragName.split(' ')[0] });
      if (st.overFull === id) o.overFull = true;
      if (st.addedOn === id) o.added = st.added;
      if (st.popOn === id) o.pop = (phone && st.popPhone) || st.pop;
      return tableCard(i, n, o);
    })
    .join('');
}

function desk(st, w, h, dark) {
  const colW = w >= 1440 ? 400 : 380;
  if (st.failed) {
    return frame(w, h, dark, `${topDesk({ failed: true })}<div class="body fail"><div class="panel failCard"><p class="failT">Couldn’t open the seat plan.</p><span class="main">${ico('retry', 16)}Try again</span></div></div>`, st, 'desk');
  }
  const g = guestList({ ...st.list });
  const left = `<div class="left">${st.picked ? heldLine(st.picked) : ''}<div class="cards">${cards(st, false)}</div></div>`;
  const right = `<aside class="panel col">${g.head}${g.search}${g.line}${g.list}</aside>`;
  const gh = st.dragName ? ghost(st.dragName, st.ghostDesk[0], st.ghostDesk[1]) : '';
  return frame(w, h, dark, `${topDesk({ changes: st.changes })}<div class="body" style="grid-template-columns:minmax(0,1fr) ${colW}px">${left}${right}</div>${gh}${st.toast ? toast(st.toast) : ''}`, st, 'desk');
}

function phone(st, dark) {
  const w = 375;
  const h = 812;
  if (st.failed) {
    return frame(w, h, dark, `${topPhone({ failed: true })}<div class="pbody fail"><div class="panel failCard"><p class="failT">Couldn’t open the seat plan.</p><span class="main">${ico('retry', 16)}Try again</span></div></div>`, st, 'phone');
  }
  const g = guestList({ ...st.list, phone: true });
  let tray;
  if (st.trayOpen) tray = `<div class="tray open"><span class="handle"></span>${g.head}${g.search}${g.line}${g.list}</div>`;
  else if (st.picked || st.dragName) tray = `<div class="tray low"><span class="handle"></span>${g.head}</div>`;
  else tray = `<div class="tray"><span class="handle"></span>${g.head}${st.list.line ? `<p class="cLine tight">${st.list.line}</p>` : ''}${g.search}</div>`;
  const held = st.picked ? `<div class="pheld">${heldLine(st.picked, true)}</div>` : '';
  const gh = st.dragName ? ghost(st.dragName, st.ghostPhone[0], st.ghostPhone[1]) : '';
  return frame(w, h, dark, `${topPhone({ changes: st.changes })}<div class="pbody" style="--scroll:${st.phoneScroll ?? 0}px"><div class="cards one">${cards(st, true)}</div></div>${held}${tray}${gh}${st.toast ? toast(st.toast) : ''}`, st, 'phone');
}

function frame(w, h, dark, inner, st, kind) {
  return `<figure class="shot"><figcaption>${st.label} · ${w} × ${h} · ${dark ? 'dark' : 'light'}</figcaption>
  <section class="board ${kind}${dark ? ' dark' : ''}" style="width:${w}px;height:${h}px" data-board="${st.n}-${st.key}-${w}-${dark ? 'dark' : 'light'}">
    <div class="appbar"><span class="mark">SETNAYAN</span></div>${inner}
  </section></figure>`;
}

/* ── the nine states ── */
const base = { tables: FULL, changes: 3, list: { count: 18 } };
const STATES = [
  { ...base, key: 'full', label: '1 · Full: 120 guests, 12 tables', note: 'Left: every table card, as today, with no “To seat” card. Right: the guests to seat in one place, 16 rows for 18 people (Miguel Cruz brings 2). Phone: the same cards; the tray at the bottom holds the count and the one search.' },
  { ...base, key: 'expanded', label: '2 · One table open (found by search)', note: 'The open card carries a small 2D plan of the tables only (top right): the room’s outline, every table in its shape and place, and Table 5 lit with the accent outline, so where it sits reads at a glance. Only the open card has it. Computer: the search found two seated Santoses, with their table beside the name. Pressing Carlo opened Table 5 in place, and his row is lit for a moment. Each row has its seat number. Joy sits joined to Carlo as his +1, with no line between them. Rows carry no Move: pressing a seated name picks them, the same picked bar as an unseated name, then a card is tapped. Edwin is pressed, so Remove shows on his row only. Only one table is open at a time. Phone: the same card opened by a tap, with Remove on a left swipe as today.', expand: 5, expandPeople: TABLE5, hoverAt: 2, litAt: 0, phoneScroll: 380, list: { count: 18, q: 'Santos', hits: [['Carlo Santos', 'g', 'Office', 0, 'Table 5'], ['Joy Santos', 'b', 'Office', 0, 'Table 5']] } },
  { ...base, key: 'picked', label: '3 · A guest picked: the cards say they can be tapped', note: 'Tess Lim is picked: her row takes the accent outline, and the shipped “Seating …” line says what to do on one line, “Seating Tess Lim — tap a table”, with Cancel. Her seating priority shows here and only here: “Priority 4 ▾” changes the tier, as tapping the P4 chip does today (the chip leaves every row). On the phone, Cancel is the ✕ so the line fits 375. Each card with room says which seat she gets. Full cards dim and say Full. On the phone the tray lowers so the tables show.', picked: 'Tess Lim', list: { count: 18, picked: 'Tess Lim' } },
  { ...base, key: 'drag', label: '4 · Dragging a name onto a card', note: 'Press a name and move it (phone: hold, then drag up). The row fades in place and the name follows the pointer. The card under it lights up (the List’s shipped drop look) and says where she lands. Letting go seats her at once, as an unsaved change: no “Drop here?”. On the phone the tray is open to half the screen, the tables stay visible above it, and the name is held and dragged up onto a card.', dragName: 'Tess Lim', over: 7, ghostDesk: [190, 500], ghostPhone: [110, 250], phoneScroll: 600, trayOpen: true, list: { count: 18, lifted: 'Tess Lim' } },
  { ...base, key: 'plus-ones', label: '5 · +1s come along', tables: FULL.map((n, i) => (i === 9 ? 9 : n)), changes: 4, toast: 'Miguel + 2 seated at Table 10', addedOn: 10, added: ['MC', '+1', '+1'], note: 'Miguel brings 2. Seating him seats them too, in the next free chairs beside him, with no question (today’s behaviour, <code>planSeatDrop</code> carries the party). The seat line says so, in the ink toast. The count drops by 3. To split a +1 off on purpose, drag that +1 to another table afterwards: it is one more unsaved change until Done.', list: { count: 15, rows: TO_SEAT.filter((r) => r[0] !== 'Miguel Cruz') } },
  { ...base, key: 'plus-ones-no-fit', label: '6 · +1s that don’t fit', note: 'Asked only when the table can’t hold him and all his +1s, never on a normal seat. Table 7 has 2 free chairs, so the question, on that card (the page stays live), offers what fits, “Seat Miguel + 1”, or “Pick another table”, which puts the cards back in pick mode. The +1 left over stays to seat, joined to Miguel’s name.', popOn: 7, pop: { name: 'Miguel', table: 'Table 7', free: 2, plus: 2 }, list: { count: 18 } },
  { ...base, key: 'full-table', label: '7 · A full table', note: 'Table 3 is full. A name held over it does not light the card, which says “Table 3 is full” (the shipped words). Letting go there does nothing. When picked, a full card is dimmed and says Full (state 3).', dragName: 'Tess Lim', overFull: 3, ghostDesk: [190, 305], ghostPhone: [120, 360], phoneScroll: 110, list: { count: 18, lifted: 'Tess Lim' } },
  { ...base, key: 'everyone', label: '8 · Everyone seated', tables: ALL, changes: 21, note: 'The count reads 0 and one plain line says so (the shipped line). The search stays: it finds anyone seated, to move them.', list: { count: 0, rows: [], line: 'Everyone who is coming has a seat.' } },
  { ...base, key: 'no-match', label: '9 · A search with no match', note: 'The shipped no-match line. The tables stay as they are. On the phone the tray opens to half the screen while a name is typed.', trayOpen: true, list: { count: 18, q: 'Kuya Ding', rows: [], line: 'No one by that name.' } },
  { key: 'failed', label: '10 · The load failed', failed: true, note: 'One sentence and Try again. No count and no empty list, so nothing can read as “0 to seat”. With nothing to save, Done is not drawn, so Try again is the one fill. (Today’s error card, <code>seating/error.tsx</code>, says three sentences; the brief asks for one.)' },
].map((s, i) => ({ ...s, n: i + 1 }));
// The phone asks state 5 on Table 10 (room for all three).
const phoneOf = (s) =>
  s.key === 'plus-ones' ? { ...s, phoneScroll: 760 } : s.key === 'plus-ones-no-fit' ? { ...s, phoneScroll: 470 } : s.key === 'expanded' ? { ...s, list: { count: 18 } } : s.key === 'picked' ? { ...s, phoneScroll: 300 } : s;

/* ── the 2D frame: two steps, the names read-only ── */
function plan2D(litTable, litChair) {
  let t = `<rect x="8" y="8" width="1184" height="404" rx="10" class="room"/><rect x="470" y="22" width="260" height="34" rx="6" class="stage"/><text x="600" y="45" class="stageT">Stage</text>`;
  t += `<rect x="540" y="78" width="120" height="26" rx="5" class="tbl"/><text x="600" y="96" class="tblT">Sweetheart</text>`;
  t += `<rect x="700" y="68" width="170" height="46" rx="6" class="stage"/><text x="785" y="96" class="stageT">Dance floor</text>`;
  for (let i = 0; i < 12; i++) {
    const cx = 130 + (i % 6) * 188;
    const cy = 190 + Math.floor(i / 6) * 150;
    if (litTable === i + 1) t += `<circle cx="${cx}" cy="${cy}" r="66" class="pick"/>`;
    for (let c = 0; c < 10; c++) {
      const a = (-90 + c * 36) * (Math.PI / 180);
      const taken = (c + 6) % 10 < FULL[i];
      const lit = litTable === i + 1 && litChair === c;
      t += `<circle cx="${(cx + Math.cos(a) * 52).toFixed(1)}" cy="${(cy + Math.sin(a) * 52).toFixed(1)}" r="10" class="${lit ? 'chairLit' : taken ? `chair s${SIDES[(c + i) % 10]}` : 'chairFree'}"/>`;
    }
    t += `<circle cx="${cx}" cy="${cy}" r="34" class="tbl"/><text x="${cx}" y="${cy + 6}" class="tblN">${i + 1}</text>`;
  }
  return `<svg class="planSvg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The 2D plan">${t}</svg>`;
}
// The left rail (seating-editor.tsx › placeList, rows from lib/seat-plan-details.ts): kept in Room, Tables and 3D as the
// room's index, gone in People (the cards ARE the tables list). Pressing an item selects it on the plan.
function rail(on) {
  const item = (label, sub, picked) => `<span class="rItem${picked ? ' on' : ''}"><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</span>`;
  const tables = FULL.map((n, i) => item(`Table ${i + 1}`, `${n}/10 seats · round`, on === i + 1)).join('');
  return `<nav class="panel rail"><p class="rHead">Tables · 12</p>${tables}<p class="rHead">The place</p>${item('Stage')}${item('Dance floor')}<p class="rHead">For your guests</p>${item('Guests’ map', 'Find my table · the way in')}</nav>`;
}
function twoD(dark) {
  const st = { n: 11, key: '2d-read-only', label: '11 · Tables: the rail, the plan, names read-only' };
  const top = `<div class="top"><div class="cmd">${seg(['Guests', 'Seats'], 1)}${mode(1)}<span class="sp"></span><span class="round">${ico('x', 18)}</span><span class="chip"><i class="cdot"></i>3 changes</span><span class="main">${ico('check', 16)}Done</span><span class="round">${ico('sliders', 18)}</span></div></div>`;
  const rows = [['Carlo Santos', 'g', 'Office', 0, 'Table 5'], ['Joy Santos', 'b', 'Office', 0, 'Table 5']].map((r, k) => guestRow(r, { table: r[4], picked: k === 0, readOnly: true })).join('');
  const col = `<aside class="panel col">${'<p class="roHead">120 guests · <b>18 unseated</b></p>'}<label class="search">${ico('search', 16)}<span class="typed">Santos</span><span class="clear">${ico('x', 16)}</span></label><div class="glist">${rows}</div></aside>`;
  return frame(1280, 800, dark, `${top}<div class="body" style="grid-template-columns:190px minmax(0,1fr) 320px">${rail(5)}<div class="panel planBox">${plan2D(5, 8)}</div>${col}</div>`, st, 'desk');
}

/* ── styles ── */
const CSS = `
@font-face{font-family:Hanken;font-weight:400;src:url(${FONT}-400.woff2) format('woff2')}
@font-face{font-family:Hanken;font-weight:500;src:url(${FONT}-500.woff2) format('woff2')}
@font-face{font-family:Hanken;font-weight:600;src:url(${FONT}-600.woff2) format('woff2')}
@font-face{font-family:Hanken;font-weight:700;src:url(${FONT}-700.woff2) format('woff2')}
*{box-sizing:border-box;margin:0}
body{font-family:Hanken,system-ui,sans-serif;background:#E9E6E3;color:#2C2A29;padding:32px;line-height:1.5}
.doc{max-width:1500px;margin:0 auto;display:flex;flex-direction:column;gap:24px}
.doc h1{font-size:30px;line-height:1.08;letter-spacing:-.02em}
.doc h2{font-size:22px;margin-top:16px}
.doc p,.doc li{font-size:15px;max-width:900px}
.doc .quote{border-left:3px solid #C24E25;padding:4px 0 4px 12px;font-style:italic}
.doc table{border-collapse:collapse;font-size:14px;max-width:1200px;background:#fff}
.doc td,.doc th{border:1px solid rgba(44,42,41,.15);padding:8px 10px;text-align:left;vertical-align:top}
.doc code{font-size:13px;background:rgba(44,42,41,.06);padding:1px 4px;border-radius:4px}
.set{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}
.shot{display:flex;flex-direction:column;gap:8px}
.shot figcaption{font-size:13px;font-weight:600;color:#5E5B59}
.note{font-size:14px;color:#3d3a38;max-width:1100px}

.board{--page:#F7F5F4;--card:#FFFFFF;--ink:#2C2A29;--ink2:#55524F;--ink3:#6B6764;--line:rgba(44,42,41,.12);--wash:rgba(44,42,41,.06);--track:rgba(44,42,41,.07);--thumb:#FFFFFF;
  --accent:#C24E25;--onAccent:#FFFFFF;--accentWord:#9D3F1E;--accentTint:rgba(194,78,37,.08);--danger:#B3261E;--dangerWash:rgba(179,38,30,.08);--gold:#A9834B;--goldSoft:rgba(169,131,75,.16);--ok:#2B744A;--glow:none;--shadow:0 1px 2px rgba(44,42,41,.08);--float:0 12px 32px rgba(44,42,41,.18);--held:#2C2A29;--onHeld:#FFFFFF;
  --bride:#b86f8a;--groom:#5b7fb8;
  position:relative;overflow:hidden;background:var(--page);color:var(--ink);font-family:Hanken,system-ui,sans-serif;display:flex;flex-direction:column;border-radius:8px;box-shadow:0 0 0 1px rgba(44,42,41,.12)}
.board.dark{--page:#121110;--card:#1C1A16;--ink:#F7F4EE;--ink2:#D2CCC1;--ink3:#A49E93;--line:rgba(247,244,238,.11);--wash:#26231E;--track:#26231E;--thumb:#3A352E;
  --accent:#EE8456;--onAccent:#1A120C;--accentWord:#F2A07D;--accentTint:rgba(238,132,86,.10);--danger:#F28B82;--dangerWash:rgba(242,139,130,.12);--gold:#CBA766;--goldSoft:rgba(203,167,102,.18);--ok:#7CC49A;--shadow:none;--float:0 12px 32px rgba(0,0,0,.5);--held:#F7F4EE;--onHeld:#1A120C;
  --glow:radial-gradient(120% 95% at 88% -8%,rgba(238,132,86,.40) 0%,rgba(238,132,86,0) 58%),radial-gradient(90% 70% at -10% 110%,rgba(203,167,102,.16) 0%,rgba(203,167,102,0) 60%)}
.i{flex:0 0 auto}
.appbar{height:48px;flex:0 0 auto;display:flex;align-items:center;padding:0 24px;background:var(--card);border-bottom:1px solid var(--line)}
.phone .appbar{height:44px;padding:0 16px}
.mark{font-size:13px;font-weight:600;letter-spacing:.28em;color:var(--gold)}
.top{flex:0 0 auto;background:var(--glow,none),var(--card);padding:10px 16px;display:flex;flex-direction:column;gap:10px;border-bottom:1px solid var(--line)}
.top.phone{gap:8px;padding:8px 16px}
.cmd{display:flex;align-items:center;gap:12px;min-height:44px}
.top.phone .cmd{gap:8px;min-height:38px}
.sp{flex:1}
.seg{display:inline-flex;background:var(--track);border-radius:999px;padding:3px;gap:2px}
.seg span{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 16px;border-radius:999px;font-size:14px;font-weight:500;color:var(--ink2)}
.seg span.on{background:var(--thumb);color:var(--ink);font-weight:600;box-shadow:var(--shadow)}
.seg.small span{height:32px;padding:0 12px;font-size:13px}
.steps.wide{display:flex}
.steps.wide span{flex:1;justify-content:center}
.steps .i{color:var(--ok)}
.round{width:40px;height:40px;border-radius:999px;display:inline-grid;place-items:center;background:var(--card);border:1px solid var(--line);color:var(--ink)}
.round.sm{width:36px;height:36px}
.chip{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);font-size:14px;font-weight:500}
.chip{white-space:nowrap}
.chip.sm{height:34px;font-size:13px;padding:0 10px;gap:6px}
.cdot{width:7px;height:7px;border-radius:50%;background:var(--ink3)}
.main{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 18px;border-radius:999px;background:var(--accent);color:var(--onAccent);font-size:15px;font-weight:600}
.main.sm{height:36px;padding:0 14px;font-size:14px}
.body{flex:1;min-height:0;display:grid;gap:16px;padding:16px}
.left{min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:12px}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}
.cards.one{grid-template-columns:1fr}
.panel{background:var(--card);border:1px solid var(--line);border-radius:12px;min-height:0}
.card{position:relative;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.card.span{grid-column:1/-1}
.card.over{background:linear-gradient(var(--accentTint),var(--accentTint)),var(--card);outline:2px solid var(--accent);outline-offset:-1px}
.card.dim{opacity:.5}
.chead{display:flex;align-items:baseline;gap:8px}
.ctitle{flex:1;font-size:16px;font-weight:600}
.ctally{font-size:13.5px;color:var(--ink2)}
.chev{color:var(--ink3);align-self:center}
.vip{display:inline-block;font-size:10px;font-weight:700;letter-spacing:.06em;color:var(--gold);border:1px solid var(--gold);border-radius:4px;padding:0 4px;vertical-align:2px;margin-left:6px}
.faces{display:flex;flex-wrap:wrap;gap:4px}
.face{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:9.5px;font-weight:700;color:#fff}
.face.sb{background:var(--bride)} .face.sg{background:var(--groom)} .face.so{background:var(--gold)}
.face.empty{border:1.5px dashed var(--ink3);opacity:.45}
.cfoot{font-size:13px;color:var(--ink2);font-weight:500}
.accentWord{color:var(--accentWord);font-weight:600}
.seatRows.two{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(4,auto);grid-auto-flow:column;column-gap:24px}
.row{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:10px;align-items:center;padding:4px 0;border-top:1px solid var(--line);min-height:48px}
.row.joined{border-top:0;margin-left:20px}
.row.hover{background:var(--wash);margin-left:-8px;margin-right:-8px;padding:4px 8px;border-radius:8px}
.row.lit{background:var(--accentTint);margin-left:-8px;margin-right:-8px;padding:4px 8px;border-radius:8px}
.ava{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--goldSoft);color:var(--gold);font-size:12px;font-weight:600;flex:0 0 auto}
.ava.sm{width:32px;height:32px;font-size:11px}
.emptyAva{background:none;border:1.5px dashed var(--ink3);opacity:.6}
.who{min-width:0;display:flex;flex-direction:column}
.nm{display:flex;align-items:center;gap:6px;min-width:0;font-size:15px;font-weight:500}
.nmt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plus{font-size:11px;font-weight:600;color:var(--ink2);border:1px solid var(--line);border-radius:999px;padding:0 6px;margin-left:2px}
.meta{font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.dot.bride{background:var(--bride)} .dot.groom{background:var(--groom)} .dot.both{background:linear-gradient(90deg,var(--bride) 50%,var(--groom) 50%)}
.acts{display:inline-flex;gap:6px}
.btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:999px;background:var(--wash);color:var(--ink);font-size:14px;font-weight:500;white-space:nowrap}
.btn.danger{background:var(--dangerWash);color:var(--danger)}
.obtn{display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:999px;border:2px solid var(--accent);color:var(--accentWord);font-size:14px;font-weight:600;white-space:nowrap}
.col{display:flex;flex-direction:column;padding:4px 16px 0;overflow:hidden}
.cHead{display:flex;align-items:baseline;gap:8px;height:48px;padding-top:12px;flex:0 0 auto}
.cHead h3{font-size:19px;font-weight:600;letter-spacing:-.01em}
.count{font-size:19px;font-weight:700}
.count::before{content:'· ';color:var(--ink3);font-weight:400}
.search{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 14px;border-radius:999px;border:1px solid var(--line);background:var(--page);color:var(--ink3);font-size:15px;flex:0 0 auto}
.search .ph{flex:1} .search .typed{flex:1;color:var(--ink)}
.search .clear{width:36px;height:36px;display:grid;place-items:center;color:var(--ink2)}
.cLine{font-size:14px;color:var(--ink2);padding:14px 0 6px}
.cLine.tight{padding:0 0 8px}
.glist{flex:1;min-height:0;overflow:hidden;padding-top:6px}
.grow{display:grid;grid-template-columns:16px 32px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:52px;border-top:1px solid var(--line);padding:0 4px}
.phone .grow{grid-template-columns:32px minmax(0,1fr) auto}
.grow .grip{color:var(--ink3);opacity:.7}
.grow.picked{outline:2px solid var(--accent);outline-offset:-2px;border-radius:8px;background:var(--accentTint)}
.grow.lifted{opacity:.3}
.badge{font-size:12px;font-weight:600;color:var(--ink2);background:var(--wash);border-radius:4px;padding:2px 8px}
.rail{display:flex;flex-direction:column;gap:2px;padding:8px;overflow:hidden}
.rHead{margin:8px 10px 2px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}
.rItem{display:flex;flex-direction:column;padding:3px 10px;border-radius:8px;font-size:13px;font-weight:500;line-height:1.25}
.rItem small{font-size:11px;color:var(--ink2);font-weight:400}
.rItem.on{background:var(--wash);box-shadow:inset 0 0 0 1.5px var(--accent)}
.held{display:flex;align-items:center;gap:8px;min-height:52px;border-radius:24px;background:var(--held);color:var(--onHeld);padding:6px 6px 6px 16px}
.held>span:first-child{flex:1;min-width:0;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;line-height:1.3}
.board.phone .held>span:first-child{font-size:13px}
.board.phone .held b{font-size:13px}
.held b{font-size:14px} .held small{font-size:13px;opacity:.8}
.held .btn{background:rgba(255,255,255,.14);color:inherit}
.board.dark .held .btn{background:rgba(0,0,0,.08)}
.ohead{display:flex;align-items:flex-start;gap:12px}
.ohText{flex:1;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.mini{flex:0 0 auto;border-radius:6px;background:var(--page)}
.mRoom{fill:none;stroke:var(--line);stroke-width:3}
.mTbl{fill:none;stroke:var(--ink3);stroke-width:3;opacity:.55}
.mLit{fill:var(--accentTint);stroke:var(--accent);stroke-width:6}
.toast{position:absolute;z-index:7;left:50%;bottom:28px;transform:translateX(-50%);background:var(--held);color:var(--onHeld);border-radius:999px;padding:12px 20px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:var(--float)}
.phone .toast{bottom:150px}
.planBox{position:relative;background:var(--page);overflow:hidden}
.planSvg{position:absolute;inset:12px;width:calc(100% - 24px);height:calc(100% - 24px)}
.room{fill:var(--card);stroke:var(--line);stroke-width:2}
.stage{fill:var(--wash);stroke:var(--line);stroke-width:1.5}
.stageT,.tblT{fill:var(--ink2);font-size:15px;font-weight:600;text-anchor:middle}
.tbl{fill:var(--card);stroke:var(--line);stroke-width:2}
.tblN{fill:var(--ink);font-size:19px;font-weight:700;text-anchor:middle}
.chair.sb{fill:var(--bride)} .chair.sg{fill:var(--groom)} .chair.so{fill:var(--gold)}
.chairFree{fill:var(--card);stroke:var(--ink3);stroke-width:1.5;stroke-dasharray:3 3}
.chairLit{fill:var(--accent);stroke:var(--card);stroke-width:3}
.pick{fill:none;stroke:var(--accent);stroke-width:3}
.roHead{font-size:14px;color:var(--ink2);padding:16px 0 12px}
.roHead b{color:var(--ink);font-weight:600}
.held .round36{width:36px;padding:0;justify-content:center}
.board.phone .held{gap:6px;padding-left:12px}
.board.phone .held .btn{height:34px;padding:0 9px;gap:3px;font-size:13px}
.board.phone .held .round36{width:34px;padding:0}
.hold{flex:1;display:grid;place-items:center;padding:24px}
.holdBox{border:2px dashed var(--ink3);border-radius:14px;padding:28px 32px;max-width:560px;text-align:center;display:flex;flex-direction:column;gap:8px}
.holdBox b{font-size:17px} .holdBox span{font-size:14px;color:var(--ink2)}
.ghost{position:absolute;z-index:6;display:flex;align-items:center;gap:8px;height:44px;padding:0 16px 0 6px;border-radius:22px;background:var(--card);border:1px solid var(--line);box-shadow:var(--float);font-size:15px;font-weight:500}
.ghost .cursor{position:absolute;left:18px;top:26px;color:var(--ink)}
.pop{position:absolute;z-index:4;left:16px;right:16px;top:calc(100% - 6px);background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--float);padding:14px 16px;display:flex;flex-direction:column;gap:6px}
.desk .pop{right:auto;width:320px}
.pop::before{content:'';position:absolute;top:-7px;left:28px;width:12px;height:12px;background:var(--card);border-left:1px solid var(--line);border-top:1px solid var(--line);transform:rotate(45deg)}
.popT{font-size:16px;font-weight:600} .popL{font-size:14px;color:var(--ink2)}
.popB{display:flex;gap:8px;padding-top:6px}
.body.fail,.pbody.fail{display:grid;place-items:center}
.failCard{display:flex;flex-direction:column;align-items:center;gap:16px;padding:32px 40px}
.failT{font-size:17px;font-weight:600}
/* phone */
.pbody{flex:1;min-height:0;overflow:hidden;padding:12px 16px 0;position:relative}
.pbody .cards{margin-top:calc(-1 * var(--scroll,0px))}
.pheld{position:absolute;left:12px;right:12px;bottom:96px;z-index:5}
.tray{position:absolute;left:0;right:0;bottom:0;z-index:3;background:var(--card);border-top:1px solid var(--line);border-radius:22px 22px 0 0;box-shadow:0 -8px 24px rgba(0,0,0,.10);padding:8px 16px 24px;display:flex;flex-direction:column}
.tray.open{height:50%}
.tray .cHead{height:40px;padding-top:4px}
.handle{align-self:center;width:36px;height:5px;border-radius:99px;background:var(--ink3);opacity:.4}
`;

/* ── the page ── */
const deskBoards = (s) =>
  [false, true].map((d) => desk(s, 1280, 800, d)).join('') + (s.key === 'full' ? [false, true].map((d) => desk(s, 1440, 900, d)).join('') : '');
const phoneBoards = (s) => [false, true].map((d) => phone(phoneOf(s), d)).join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Seat plan · People in List view: tables left, guests to seat right (drawing, 10 Dec 2026)</title>
<style>${CSS}</style></head>
<body><main class="doc">
<h1>Seat plan · People: tables on the left, guests to seat on the right</h1>
<p>Drawing only, no app code. This is the change to today’s List view (<code>?seat=list</code>), not a new screen. It shows the computer at 1280 (and 1440 for state 1) and the phone at 375, light and dark.</p>
<p class="quote">“List all tables on the left and all the guests on the right. if you select table, all the seated on that seat will show? it will expand all the names. Then on the right side, it has a search…”</p>
<p class="quote">“yes the simplest version. how can we do that on the mobile view?”</p>
<p><b>The simplest version:</b> each name shows in one place. Seated people are inside their table’s card; everyone else is in the list on the right (on the phone, in the tray).</p>

<h2>Rule 0: which shipped part each piece comes from</h2>
<table>
<tr><th>Piece</th><th>Shipped part</th><th>Delta</th></tr>
<tr><td>Table cards on the left</td><td><code>seat-list.tsx › card / tableCard</code>: the name, VIP, “7 of 10 seats”, faces and dotted empty chairs</td><td>The “To seat” card goes. On a computer, cards sit two to a row.</td></tr>
<tr><td>A card opened in place</td><td>The rows of the table that rises today (<code>seat-list.tsx › guestRow</code>): seat number, side dot, name, a +1 joined to the person who brings them (<code>cardUnits</code>, “Carlo’s +1”), Move, and Remove on hover or swipe. Also “3 empty seats · Seats 8 to 10”.</td><td>The rows open inside the card instead of rising full screen, one card at a time. The Move button goes from every row: pressing a seated name picks them (the same picked bar as an unseated name), then a card is tapped. Remove shows only on the pressed row. The table tools stay in the Tables step.</td></tr>
<tr><td>Picking a guest, then pressing a card</td><td><code>seat-list.tsx</code> “tap · move”: in pick mode a card is where they go (its next free seat; <code>Move here — Table 5, seat 8</code> / <code>Table 3 is full</code>). The held line: <code>seat-face-tray.tsx</code> “Seating Tess Lim” with Cancel</td><td>The card shows its words on screen, not only to screen readers: “Tap to seat at seat 8” or “Full”.</td></tr>
<tr><td>Dragging a name onto a card</td><td><code>seat-list.tsx</code> drag and drop (<code>OVER</code>: accent outline and tint), <code>planSeatDrop</code></td><td>It now starts from the right column.</td></tr>
<tr><td>The right column</td><td><code>seating-editor.tsx</code> details panel: “Search people…” (<code>searchRow</code>), <code>MemberRow</code> (name, and a table badge when seated), “Everyone who is coming has a seat.”, sections from <code>lib/seat-plan-details.ts › seatPlanGuestSections</code></td><td>It is built on <code>seatPlanGuestSections</code> as it is: the Unseated section only (its <code>onlyUnseated</code> path), and a search adds seated hits with their table badge. Pressing a seated hit opens that card. No “by table” branch is needed. Gone: the seated sections by side or group, “Only unseated”, the grey “unseated” word, the P4 chip and “Seat at… ▾”.</td></tr>
<tr><td>The phone tray</td><td><code>seat-face-tray.tsx</code> (“To seat · N”, faces, hold and drag, and the held line)</td><td>It shows in List view, holds the one search, and opens to half the screen as a list of names in place of faces.</td></tr>
<tr><td>Seating priority</td><td><code>MemberRow</code>’s P chip: tier P1 to P4 (P1 sits nearest the stage), tap to override (<code>cyclePriority</code>)</td><td>It leaves every row and shows only on the picked guest’s bar as “Priority 4 ▾”. Same override, and the word is always spelled out.</td></tr>
<tr><td>+1s</td><td>A seat moves the whole unit today, without asking (<code>planSeatDrop</code> <code>party</code>, <code>cardUnits</code>)</td><td>Kept. New: the seat line names them (“Miguel + 2 seated at Table 10”), and one question only when the table can’t fit them all (“Seat Miguel + 1” / “Pick another table”). “Seat Miguel + 1” needs <code>planSeatDrop</code> to take part of the party.</td></tr>
<tr><td>The open card’s small plan</td><td><code>seat-mini-map.tsx › SeatMiniMap</code> (drawing 8920, decision 5): a small SVG of the room drawn from what the editor holds, no new read</td><td>Drawn inside the open card as the tables only, each in its 2D shape and place, the open one lit. Not a control in List. <i>I would add: tapping it opens 2D on that table (one view switch plus the table’s id, no new read).</i></td></tr>
<tr><td>The one bar</td><td><code>seat-plan-steps.tsx</code> (Room · Tables · People) and the List · 2D · 3D switch</td><td>One segmented bar, <b>Room · Tables · People · 3D</b>, white thumb, no ticks. Room and Tables are the 2D steps, People is this List, 3D is look only. The first time, it opens on the first step not done: Room if there is no room, Tables if there are no tables, else People. Guests | Seats stays.</td></tr>
<tr><td>The left rail</td><td><code>seating-editor.tsx › placeList</code> (“Tables · N”, “The place”, “For your guests” · Guests’ map), rows from <code>lib/seat-plan-details.ts</code></td><td>Gone in People (the cards are the tables list). Kept in Room, Tables and 3D as the room’s index: pressing an item selects it on the plan (Room: stage, dance floor; Tables: that table) and in 3D brings it into view. Guests’ map lives only there.</td></tr>
<tr><td>The side column in Tables and 3D</td><td>The details panel’s <code>MemberRow</code> with “Seat at… ▾”</td><td>Read-only: tapping a name lights their chair and rings their table.</td></tr>
</table>

<h2>Now</h2>
<p class="note">Today on a computer, in People with List picked. Left: the counts line, the “To seat” card and the table cards. Right: “5 guests · 2 unseated”, “Search people…”, the “Only unseated” switch, UNSEATED (grey “unseated” and “P4” on each row), then BOTH SIDES. A second floating search pill sits at the bottom. (Seen in the owner’s screenshot, relayed by the controller; not re-shot here.)</p>

${STATES.map((s) => `<h2>${s.label}</h2><p class="note">${s.note}</p><div class="set">${deskBoards(s)}</div><div class="set">${phoneBoards(s)}</div>`).join('\n')}

<h2>11 · Tables: the rail, the plan, the names read-only</h2>
<p class="note">The one bar on Tables. The left rail stays here as the room’s index (Tables · 12, The place, For your guests · Guests’ map); Table 5 is picked in it and ringed on the plan. The side column is read-only: no “Seat at…”. Tapping Carlo lit his chair and ringed his table. Seating happens in People.</p><div class="set">${[false, true].map((d) => twoD(d)).join('')}</div>

<h2>What it removes</h2>
<ul>
<li>The “To seat” card on the left. The right column (the tray on the phone) holds those people.</li>
<li>From the right column: the seated sections (by side or group), the “Only unseated” switch, the grey “unseated” word and “Seat at… ▾” (the cards do its job). The P4 chip leaves the rows (priority moves to the picked guest’s bar).</li>
<li>The floating search pill at the bottom, on a computer. There is one search.</li>
<li>The table rising full screen when pressed. It opens in place instead.</li>
<li>The List · 2D · 3D switch and the separate steps bar, and their ✓ ticks: one bar, Room · Tables · People · 3D.</li>
<li>The left rail in People (the cards are the tables list). It stays in Room, Tables and 3D.</li>
<li>The Move button on every seated row: pressing the name picks them.</li>
<li>“Seat at…” in the Tables and 3D side columns (read-only there).</li>
</ul>

<h2>Questions for the owner</h2>
<p>None open. The +1 ruling, the priority’s place and the three views are drawn as decided on 10 Dec.</p>

<h2>Look calls I made (the controller’s to change)</h2>
<ul>
<li>On a computer, cards sit two to a row; an open card takes the full width. The right column is 380 px wide (400 at 1440).</li>
<li>The picked guest’s bar is one line, “Seating Tess Lim — tap a table”. On the phone, Cancel is the ✕ and the bar runs 12 px from the edges so it fits 375.</li>
<li>On the phone, the one bar sits on the second row beside the changes chip (it fits 375).</li>
<li>In pick mode, the free seat is named in the accent word colour, and full cards dim to half.</li>
<li>Each row on a computer has a grip, so it shows it can be dragged. On the phone, a row is held to drag (shipped).</li>
<li>The top rows are drawn simplified from today’s, with picked tabs as white thumbs (PR 8973).</li>
<li>In the Tables frame the rail is 190 px and the side column 320 px, to give the plan the room.</li>
<li>The small plan in the open card is 132 px wide on a computer and 104 px on the phone, with its own room colour so it reads as a picture, not a button.</li>
</ul>
</main></body></html>`;

writeFileSync(join(here, 'index.html'), html);
console.log('wrote index.html', html.length);
