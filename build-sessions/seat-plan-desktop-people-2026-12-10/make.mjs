// Seat plan · People step on a computer — the drawing's generator (10 Dec 2026).
// `node make.mjs` writes index.html (script-free). Drawing only: no app code reads this.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FONT = '../../apps/web/app/_fonts/hanken-grotesk/hanken-grotesk';

/* ── icons (Lucide shapes, stroke 1.75) ─────────────────────────────────────────────────────────────── */
const P = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chair:
    '<path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3"/><path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M5 18v2M19 18v2"/>',
  move: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  unseat: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11h-6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  grip: '<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  retry: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  okc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
};
const ico = (k, s = 16) =>
  `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;

/* ── people ─────────────────────────────────────────────────────────────────────────────────────────── */
const ini = (n) => n.split(' ').filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
const TO_SEAT = [
  ['Tess Lim', 'b', 'Barkada', ''],
  ['Ramon Cruz', 'g', 'Office', '', 1],
  ['Lorna Dizon', 'b', 'Family', 'Principal Sponsor'],
  ['Paolo Reyes', 'g', 'Barkada', ''],
  ['Kat Mendoza', 'b', 'Choir', ''],
  ['Jun Villanueva', 'g', 'Family', ''],
  ['Bea Ocampo', 'o', 'Barkada', ''],
  ['Mark Tan', 'g', 'Office', ''],
  ['Celia Ramos', 'b', 'Family', ''],
  ['Dindo Aquino', 'g', 'Family', 'Secondary Sponsor'],
  ['Ivy Bautista', 'b', 'Choir', ''],
  ['Noel Garcia', 'g', 'Office', ''],
  ['Rica Flores', 'b', 'Barkada', ''],
  ['Andoy Pascual', 'g', 'Family', ''],
  ['Liza Torres', 'b', 'Choir', ''],
  ['Gab Navarro', 'o', 'Barkada', ''],
  ['Mina Castro', 'b', 'Office', ''],
];
const TABLE5 = [
  ['Carlo Santos', 'g', 'Office'],
  ['Joy Santos', 'b', 'Office', 'placed by you'],
  ['Edwin Lopez', 'g', 'Office'],
  ['Grace Lopez', 'b', 'Office'],
  ['Arnel Sy', 'g', 'Barkada'],
  ['Pia Sy', 'b', 'Barkada'],
  ['Toni Rivera', 'o', 'Barkada'],
];
const TABLE3 = [
  ['Ernesto Dela Cruz', 'g', 'Family'],
  ['Remedios Dela Cruz', 'g', 'Family'],
  ['Bong Dela Cruz', 'g', 'Family'],
  ['Annie Dela Cruz', 'g', 'Family'],
  ['Rey Manalo', 'g', 'Family'],
  ['Cora Manalo', 'g', 'Family'],
  ['Jojo Manalo', 'g', 'Family'],
  ['Len Manalo', 'g', 'Family'],
  ['Totoy Ilagan', 'g', 'Family'],
  ['Nena Ilagan', 'g', 'Family'],
];
const TABLE1 = [
  ['Ramil Gatchalian', 'o', 'Principal Sponsors'],
  ['Tess Gatchalian', 'o', 'Principal Sponsors'],
  ['Victor Uy', 'o', 'Principal Sponsors'],
  ['Marites Uy', 'o', 'Principal Sponsors'],
  ['Ben Salcedo', 'o', 'Principal Sponsors'],
  ['Luz Salcedo', 'o', 'Principal Sponsors'],
  ['Fred Abad', 'o', 'Principal Sponsors'],
  ['Nora Abad', 'o', 'Principal Sponsors'],
  ['Lito Chua', 'o', 'Principal Sponsors'],
  ['Baby Chua', 'o', 'Principal Sponsors'],
];
const TABLE4 = [
  ['Migs Fernandez', 'g', 'Barkada'],
  ['Aira Fernandez', 'b', 'Barkada'],
  ['JM Robles', 'g', 'Barkada'],
  ['Kim Robles', 'b', 'Barkada'],
  ['Bryan Co', 'g', 'Barkada'],
  ['Shiela Co', 'b', 'Barkada'],
  ['Nikko Lim', 'g', 'Barkada'],
  ['Trish Lim', 'b', 'Barkada'],
  ['Enzo Dy', 'g', 'Barkada'],
];

/* ── the plan ───────────────────────────────────────────────────────────────────────────────────────── */
// 12 tables of 10. seated[i] = people at table i+1 in the "full" state (102 of 120).
const FULL = [10, 10, 10, 9, 7, 10, 8, 10, 9, 6, 6, 7];
const ALL_SEATED = Array(12).fill(10);
const SIDES = 'bgbgbgobgb';

function plan({ seated, picked, dashed = [], over = null, overChair = null, ghost = null }) {
  const W = 1200;
  const H = 330;
  let s = `<svg class="planSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="The whole seat plan, every table shown">`;
  s += `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="10" class="room"/>`;
  s += `<rect x="440" y="16" width="320" height="34" rx="6" class="stage"/><text x="600" y="39" class="stageT">Stage</text>`;
  s += `<rect x="1100" y="20" width="84" height="34" rx="6" class="part"/><text x="1142" y="42" class="partT">Lechon</text>`;
  for (let i = 0; i < 12; i++) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    const cx = 130 + col * 188;
    const cy = 120 + row * 136;
    const n = seated[i];
    const id = i + 1;
    if (dashed.includes(id)) s += `<circle cx="${cx}" cy="${cy}" r="64" class="dash"/>`;
    if (picked === id) s += `<circle cx="${cx}" cy="${cy}" r="64" class="pick"/>`;
    if (over === id) s += `<circle cx="${cx}" cy="${cy}" r="64" class="pick"/><circle cx="${cx}" cy="${cy}" r="64" class="overWash"/>`;
    for (let c = 0; c < 10; c++) {
      const a = (-90 + c * 36) * (Math.PI / 180);
      const x = cx + Math.cos(a) * 54;
      const y = cy + Math.sin(a) * 54;
      const taken = (c + 6) % 10 < n; // free chairs sit on each table's right side
      const lit = over === id && overChair === c;
      const side = SIDES[(c + i) % 10];
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" class="${lit ? 'chairLit' : taken ? `chair s${side}` : 'chairFree'}"/>`;
    }
    s += `<circle cx="${cx}" cy="${cy}" r="36" class="tbl"/>`;
    s += `<text x="${cx}" y="${cy + 2}" class="tblN">${id}</text>`;
    s += `<text x="${cx}" y="${cy + 20}" class="tblT">${n}/10</text>`;
  }
  if (ghost) {
    // A row lifted from the list, held over Table 7 (the cursor sits on the chair that lights).
    s += `<g transform="translate(${ghost.x} ${ghost.y})"><rect x="0" y="-22" width="124" height="44" rx="22" class="ghost"/><circle cx="22" cy="0" r="15" class="ghostAva"/><text x="22" y="5" class="ghostIni">TL</text><text x="46" y="5" class="ghostT">Tess Lim</text></g>`;
  }
  return s + '</svg>';
}

/* ── pieces ─────────────────────────────────────────────────────────────────────────────────────────── */
const seg = (items, on, cls = '') =>
  `<div class="seg ${cls}">${items.map((t, i) => `<span class="${i === on ? 'on' : ''}">${t}</span>`).join('')}</div>`;
const dot = (side) => `<i class="dot ${side === 'b' ? 'bride' : side === 'g' ? 'groom' : 'both'}"></i>`;

function seatRow([name, side, group, placed], seat, { hover = false } = {}) {
  const meta = [`Seat ${seat}`, group, placed].filter(Boolean).join(' · ');
  return `<div class="row${hover ? ' hover' : ''}">
    <span class="ava">${ini(name)}</span>
    <span class="who"><span class="nm">${dot(side)}<span class="nmt">${name}</span></span><span class="meta">${meta}</span></span>
    <span class="acts">${hover ? `<span class="btn danger">${ico('unseat', 15)}Remove</span>` : ''}<span class="btn">${ico('move', 15)}Move</span></span>
  </div>`;
}
function emptyRow(free, from) {
  const words = free === 1 ? `Seat ${from}` : `Seats ${from} to ${from + free - 1}`;
  return `<div class="row"><span class="ava emptyAva"></span><span class="who"><span class="nm"><span class="nmt">${free} empty ${free === 1 ? 'seat' : 'seats'}</span></span><span class="meta">${words}</span></span><span></span></div>`;
}

function tablePanel({ name, vip = false, people, cap = 10, hoverAt = -1 }) {
  const rows = people.map((p, i) => seatRow(p, i + 1, { hover: i === hoverAt }));
  const free = cap - people.length;
  if (free > 0) rows.push(emptyRow(free, people.length + 1));
  return `<section class="panel tablePanel" aria-label="${name}">
    <header class="pHead"><h3>${name}</h3><span class="pLine">${vip ? 'VIP table · ' : ''}${people.length} of ${cap} seated</span><span class="round" title="Clear this table">${ico('more', 18)}</span></header>
    <div class="seatGrid">${rows.join('')}</div>
  </section>`;
}

function toSeatRow([name, side, group, role, plus], { disabled = false, lifted = false, byGroup = false } = {}) {
  // The value already filtered by is not said again on every row (shipped AddPeople rule).
  const meta = [byGroup ? null : group, role].filter(Boolean).join(' · ');
  return `<div class="trow${lifted ? ' lifted' : ''}">
    <span class="grip">${ico('grip', 16)}</span>
    <span class="ava sm">${ini(name)}</span>
    <span class="who"><span class="nm">${dot(side)}<span class="nmt">${name}</span>${plus ? `<span class="plus"> +${plus}</span>` : ''}</span><span class="meta">${meta}</span></span>
    <span class="btn${disabled ? ' off' : ''}">${ico('chair', 15)}Seat</span>
  </div>`;
}

function column({ count, q = '', line = '', rows = TO_SEAT, disabled = false, filter = null, lifted = null, showFilter = true }) {
  const search = `<label class="search">${ico('search', 16)}<span class="${q ? 'typed' : 'ph'}">${q || 'Search anyone, seated or not'}</span>${q ? `<span class="clear">${ico('x', 16)}</span>` : ''}</label>`;
  const filt = showFilter && !q && count > 0
    ? `<div class="filters">${seg(['Group', 'Role'], 0, 'small')}<span class="pick${filter ? ' onOutline' : ''}">${filter ?? `All not seated · ${count}`}${ico('down', 15)}</span></div>`
    : '';
  const list = rows.length ? rows.map((r) => toSeatRow(r, { disabled, lifted: lifted === r[0], byGroup: !!filter })).join('') : '';
  return `<aside class="panel col" aria-label="To seat">
    <header class="cHead"><h3>To seat</h3><span class="count">${count}</span></header>
    ${search}${filt}
    ${line ? `<p class="cLine">${line}</p>` : ''}
    <div class="tlist">${list}</div>
  </aside>`;
}

function top({ changes, failed = false }) {
  return `<div class="top">
    <div class="cmd">
      ${seg(['Guests', 'Seats'], 1)}
      ${seg(['List', '2D', '3D'], 1)}
      <span class="sp"></span>
      <span class="round" title="Close">${ico('x', 18)}</span>
      ${failed ? '' : `<span class="chip"><i class="cdot"></i>${changes} ${changes === 1 ? 'change' : 'changes'}</span><span class="main">${ico('check', 16)}Done</span>`}
      <span class="round">${ico('sliders', 18)}</span>
    </div>
    <div class="steps seg wide"><span>${ico('okc', 16)}Room</span><span>${ico('okc', 16)}Tables</span><span class="on">People</span></div>
  </div>`;
}

function planBox(opts) {
  return `<div class="panel planBox">
    <div class="ptools"><span class="round">${ico('search', 17)}</span><span class="grp"><span>${ico('fit', 16)}</span><span>${ico('minus', 16)}</span><span>${ico('plus', 16)}</span></span><span class="round">${ico('plus', 18)}</span></div>
    ${plan(opts)}
  </div>`;
}

const lineOf = (seated) => `<p class="stepLine">For the Reception · <b>${seated}</b> seated · <b>${120 - seated}</b> not seated · <b>12</b> tables</p>`;

function board({ id, w, h, dark, label, seated, changes, planOpts, panel, col, failed = false }) {
  const colW = w >= 1440 ? 380 : 360;
  const body = failed
    ? `<div class="body fail"><div class="panel failCard"><p class="failT">Couldn’t open the seat plan.</p><span class="main">${ico('retry', 16)}Try again</span></div></div>`
    : `<div class="body" style="grid-template-columns:minmax(0,1fr) ${colW}px"><div class="mainCol">${planBox(planOpts)}${panel}</div>${col}</div>`;
  return `<figure class="shot"><figcaption>${label} · ${w} × ${h} · ${dark ? 'dark' : 'light'}</figcaption>
  <section class="board${dark ? ' dark' : ''}" style="width:${w}px;height:${h}px" data-board="${id}-${w}-${dark ? 'dark' : 'light'}">
    <div class="appbar"><span class="mark">SETNAYAN</span></div>
    ${top({ changes, failed })}
    ${failed ? '' : lineOf(seated)}
    ${body}
  </section></figure>`;
}

/* ── the six states ─────────────────────────────────────────────────────────────────────────────────── */
const STATES = [
  {
    key: 'full',
    label: '1 · Full: 120 guests, 12 tables, Table 5 picked',
    note: 'Table 5 is picked (accent outline on the plan). Under the plan: its people, same rows as the List card. Carlo Santos is hovered, so his row shows Remove. Right: the 17 rows / 18 people still to seat (Ramon Cruz brings a +1). Seat puts a row on Table 5’s next free chair (seat 8).',
    seated: 102,
    changes: 3,
    planOpts: { seated: FULL, picked: 5, dashed: [10, 11] },
    panel: tablePanel({ name: 'Table 5', people: TABLE5, hoverAt: 0 }),
    col: column({ count: 18 }),
  },
  {
    key: 'drag',
    label: '2 · Dragging a name onto a table',
    note: 'Press a row and move: it lifts (the row fades in place) and follows the cursor. Over a table, the table takes the accent outline and the chair it will land on lights. Let go = an unsaved change, like every other seat change before Done.',
    seated: 102,
    changes: 3,
    planOpts: { seated: FULL, picked: 5, over: 7, overChair: 2, ghost: { x: 196, y: 228 } },
    panel: tablePanel({ name: 'Table 5', people: TABLE5 }),
    col: column({ count: 18, lifted: 'Tess Lim' }),
  },
  {
    key: 'picked-full',
    label: '3 · A picked table that is full',
    note: 'Table 3 is full. One line says so; every Seat button is off (drag still works onto any table with room). The Group filter is set to Family, so its value wears the accent outline.',
    seated: 102,
    changes: 3,
    planOpts: { seated: FULL, picked: 3, dashed: [10, 11] },
    panel: tablePanel({ name: 'Table 3', people: TABLE3 }),
    col: column({
      count: 18,
      filter: 'Family · 5',
      disabled: true,
      line: 'Table 3 is full. Drag a name onto a table with room.',
      rows: TO_SEAT.filter((r) => r[2] === 'Family'),
    }),
  },
  {
    key: 'everyone',
    label: '4 · Everyone seated',
    note: 'The count reads 0 and one plain line says so (the shipped line). Search stays: it finds anyone seated, to move them. No table has a free seat, so the panel shows the first table.',
    seated: 120,
    changes: 21,
    planOpts: { seated: ALL_SEATED, picked: 1 },
    panel: tablePanel({ name: 'Table 1', vip: true, people: TABLE1 }),
    col: column({ count: 0, rows: [], line: 'Everyone who is coming has a seat.' }),
  },
  {
    key: 'no-match',
    label: '5 · A search with no match (no table picked)',
    note: 'The shipped no-match line. The filter steps aside while a name is typed. Nothing was picked, so the panel shows the first table with free seats (Table 4), and the plan outlines that same table.',
    seated: 102,
    changes: 3,
    planOpts: { seated: FULL, picked: 4, dashed: [10, 11] },
    panel: tablePanel({ name: 'Table 4', people: TABLE4 }),
    col: column({ count: 18, q: 'Kuya Ding', rows: [], line: 'No one by that name.' }),
  },
  {
    key: 'failed',
    label: '6 · The load failed',
    note: 'One sentence and Try again. Today’s error card (<code>seating/error.tsx</code>) says three sentences; the brief asks for one, so the builder trims it. No count, no plan, no empty list: nothing that could read as “0 to seat”. With nothing to save, Done is not drawn, so Try again is the one filled button.',
    failed: true,
  },
];

/* ── styles ─────────────────────────────────────────────────────────────────────────────────────────── */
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
.pair{display:flex;gap:24px;flex-wrap:wrap;align-items:flex-start}
.pair figure{display:flex;flex-direction:column;gap:8px}
.pair img{width:640px;border:1px solid rgba(44,42,41,.15);border-radius:8px}
.shot{display:flex;flex-direction:column;gap:8px}
.shot figcaption{font-size:13px;font-weight:600;color:#5E5B59}
.note{font-size:14px;color:#3d3a38;max-width:1100px}

/* ── the board: tokens by job ── */
.board{--page:#F7F5F4;--card:#FFFFFF;--floor:#EFECE9;--ink:#2C2A29;--ink2:#55524F;--ink3:#6B6764;--line:rgba(44,42,41,.12);--wash:rgba(44,42,41,.06);--track:rgba(44,42,41,.07);--thumb:#FFFFFF;
  --accent:#C24E25;--onAccent:#FFFFFF;--accentWord:#9D3F1E;--danger:#B3261E;--dangerWash:rgba(179,38,30,.08);--gold:#A9834B;--goldSoft:rgba(169,131,75,.16);--ok:#2B744A;--glow:none;--shadow:0 1px 2px rgba(44,42,41,.08);
  --bride:#b86f8a;--groom:#5b7fb8;
  position:relative;overflow:hidden;background:var(--page);color:var(--ink);font-family:Hanken,system-ui,sans-serif;display:flex;flex-direction:column;border-radius:8px;box-shadow:0 0 0 1px rgba(44,42,41,.12)}
.board.dark{--page:#121110;--card:#1C1A16;--floor:#171512;--ink:#F7F4EE;--ink2:#D2CCC1;--ink3:#A49E93;--line:rgba(247,244,238,.11);--wash:#26231E;--track:#26231E;--thumb:#3A352E;
  --accent:#EE8456;--onAccent:#1A120C;--accentWord:#F2A07D;--danger:#F28B82;--dangerWash:rgba(242,139,130,.12);--gold:#CBA766;--goldSoft:rgba(203,167,102,.18);--ok:#7CC49A;--shadow:none;
  --glow:radial-gradient(120% 95% at 88% -8%,rgba(238,132,86,.40) 0%,rgba(238,132,86,0) 58%),radial-gradient(90% 70% at -10% 110%,rgba(203,167,102,.16) 0%,rgba(203,167,102,0) 60%)}
.i{flex:0 0 auto}
.appbar{height:48px;display:flex;align-items:center;padding:0 24px;background:var(--card);border-bottom:1px solid var(--line)}
.mark{font-size:13px;font-weight:600;letter-spacing:.28em;color:var(--gold)}
.top{background:var(--glow,none),var(--card);padding:10px 16px 10px;display:flex;flex-direction:column;gap:10px;border-bottom:1px solid var(--line)}
.cmd{display:flex;align-items:center;gap:12px;height:44px}
.sp{flex:1}
.seg{display:inline-flex;background:var(--track);border-radius:999px;padding:3px;gap:2px}
.seg span{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 16px;border-radius:999px;font-size:14px;font-weight:500;color:var(--ink2)}
.seg span.on{background:var(--thumb);color:var(--ink);font-weight:600;box-shadow:var(--shadow)}
.seg.small span{height:32px;padding:0 12px;font-size:13px}
.steps.wide{display:flex}
.steps.wide span{flex:1;justify-content:center}
.steps .i{color:var(--ok)}
.round{width:40px;height:40px;border-radius:999px;display:inline-grid;place-items:center;background:var(--card);border:1px solid var(--line);color:var(--ink)}
.chip{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--card);font-size:14px;font-weight:500}
.cdot{width:7px;height:7px;border-radius:50%;background:var(--ink3)}
.main{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 18px;border-radius:999px;background:var(--accent);color:var(--onAccent);font-size:15px;font-weight:600}
.stepLine{font-size:13px;color:var(--ink2);padding:8px 16px 0}
.stepLine b{color:var(--ink);font-weight:600}
.body{flex:1;min-height:0;display:grid;gap:16px;padding:10px 16px 16px}
.mainCol{min-height:0;display:flex;flex-direction:column;gap:12px}
.panel{background:var(--card);border:1px solid var(--line);border-radius:12px;min-height:0}
.planBox{flex:1;min-height:0;position:relative;background:var(--floor);overflow:hidden}
.ptools{position:absolute;inset:10px 10px auto 10px;display:flex;justify-content:space-between;align-items:center;z-index:1}
.ptools .grp{display:inline-flex;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:2px}
.ptools .grp span{width:36px;height:36px;display:grid;place-items:center;color:var(--ink)}
.planSvg{position:absolute;inset:50px 12px 10px 12px;width:calc(100% - 24px);height:calc(100% - 60px);font-family:Hanken,system-ui,sans-serif}
.room{fill:var(--card);stroke:var(--line);stroke-width:2}
.stage,.part{fill:var(--wash);stroke:var(--line);stroke-width:1.5}
.stageT,.partT{fill:var(--ink2);font-size:18px;font-weight:600;text-anchor:middle}
.partT{font-size:15px}
.tbl{fill:var(--card);stroke:var(--line);stroke-width:2}
.tblN{fill:var(--ink);font-size:19px;font-weight:700;text-anchor:middle}
.tblT{fill:var(--ink3);font-size:13px;font-weight:500;text-anchor:middle}
.chair.sb{fill:var(--bride)} .chair.sg{fill:var(--groom)} .chair.so{fill:var(--gold)}
.chairFree{fill:var(--card);stroke:var(--ink3);stroke-width:1.5;stroke-dasharray:3 3}
.chairLit{fill:var(--accent);stroke:var(--card);stroke-width:2}
.pick{fill:none;stroke:var(--accent);stroke-width:3}
.overWash{fill:var(--accent);opacity:.07}
.dash{fill:none;stroke:var(--ink3);stroke-width:2;stroke-dasharray:6 6}
.ghost{fill:var(--card);stroke:var(--line);filter:drop-shadow(0 6px 14px rgba(0,0,0,.18))}
.ghostAva{fill:var(--goldSoft)} .ghostIni{fill:var(--gold);font-size:12px;font-weight:600;text-anchor:middle} .ghostT{fill:var(--ink);font-size:16px;font-weight:500}
.tablePanel{flex:0 0 auto;padding:4px 16px 8px}
.pHead{display:flex;align-items:center;gap:6px;height:48px}
.row .ava{width:36px;height:36px}
.pHead h3{font-size:19px;font-weight:600;letter-spacing:-.01em}
.pLine{font-size:15px;color:var(--ink2);flex:1}
.pHead .round{width:36px;height:36px}
.seatGrid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(5,auto);grid-auto-flow:column;column-gap:24px}
.row{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:10px;align-items:center;padding:4px 0;border-top:1px solid var(--line);min-height:48px}
.row.hover{background:var(--wash);margin:0 -8px;padding:4px 8px;border-radius:8px}
.ava{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--goldSoft);color:var(--gold);font-size:12px;font-weight:600}
.ava.sm{width:32px;height:32px;font-size:11px}
.emptyAva{background:none;border:1.5px dashed var(--ink3);opacity:.6}
.who{min-width:0;display:flex;flex-direction:column}
.nm{display:flex;align-items:center;gap:6px;min-width:0;font-size:15px;font-weight:500}
.nmt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plus{color:var(--ink3);font-size:14px;font-weight:500}
.meta{font-size:12.5px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.dot.bride{background:var(--bride)} .dot.groom{background:var(--groom)} .dot.both{background:linear-gradient(90deg,var(--bride) 50%,var(--groom) 50%)}
.acts{display:inline-flex;gap:6px}
.btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:999px;background:var(--wash);color:var(--ink);font-size:14px;font-weight:500;white-space:nowrap}
.btn.danger{background:var(--dangerWash);color:var(--danger)}
.btn.off{opacity:.38}
.col{display:flex;flex-direction:column;padding:4px 16px 0;overflow:hidden}
.cHead{display:flex;align-items:baseline;gap:8px;height:52px;padding-top:14px}
.cHead h3{font-size:19px;font-weight:600;letter-spacing:-.01em}
.count{font-size:19px;font-weight:700;color:var(--ink)}
.count::before{content:'· ';color:var(--ink3);font-weight:400}
.search{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 14px;border-radius:999px;border:1px solid var(--line);background:var(--page);color:var(--ink3);font-size:15px}
.search .ph{flex:1;color:var(--ink3)} .search .typed{flex:1;color:var(--ink)}
.search .clear{width:36px;height:36px;display:grid;place-items:center;color:var(--ink2)}
.filters{display:flex;align-items:center;gap:8px;padding-top:10px}
.filters .pick{flex:1;display:inline-flex;align-items:center;justify-content:space-between;gap:6px;height:38px;padding:0 12px;border-radius:999px;border:1px solid var(--line);font-size:14px;font-weight:500;color:var(--ink)}
.filters .pick.onOutline{border:2px solid var(--accent);color:var(--accentWord);font-weight:600}
.cLine{font-size:14px;color:var(--ink2);padding:14px 0 6px}
.tlist{flex:1;min-height:0;overflow:hidden;padding-top:6px}
.trow{display:grid;grid-template-columns:16px 32px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:52px;border-top:1px solid var(--line)}
.trow .grip{color:var(--ink3);opacity:.7}
.trow.lifted{opacity:.3}
.body.fail{display:grid;place-items:center}
.failCard{display:flex;flex-direction:column;align-items:center;gap:16px;padding:32px 40px}
.failT{font-size:17px;font-weight:600}
`;

/* ── the page ───────────────────────────────────────────────────────────────────────────────────────── */
const boards = (s, i) =>
  [1280, 1440]
    .flatMap((w) => [false, true].map((dark) => board({ ...s, id: `${i + 1}-${s.key}`, w, h: w === 1440 ? 900 : 800, dark })))
    .join('\n');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Seat plan · People step on a computer (drawing, 10 Dec 2026)</title>
<style>${CSS}</style></head>
<body><main class="doc">
<h1>Seat plan · People step on a computer</h1>
<p>Drawing only, no app code. Computer only (1024 px and wider). Phones are not part of this change. Drawn at 1280 and 1440, light and dark.</p>
<p class="quote">“when on desktop mode. on seats&gt;people. we want the upper would be the whole seatplan. under it will be a table of who are listed on that table. the right side will be a list of the guests who are not yet seated to add with search? or a another table?”</p>
<p><b>The controller’s answer to “or another table?”:</b> the right side is a <b>list with search</b>, not a second table. It is faster to scan, has one search box and fits a tall column.</p>

<h2>Rule 0: what exists, what is missing, what this draws</h2>
<table>
<tr><th>Exists (shipped)</th><th>Where</th><th>Used here as</th></tr>
<tr><td>The table card’s people: a 40 px face, the side dot, the name, “Seat 3 · placed by you”, the Move button, Remove on hover (a swipe on a phone), and “3 empty seats · Seats 8 to 10”</td><td><code>seat-list.tsx › guestRow</code> and the risen table</td><td>The panel under the plan. Same rows and words. Only the group is added to the line.</td></tr>
<tr><td>Add people: “Search anyone, seated or not”, Group | Role with an “All not seated · N” dropdown, rows with name and group · role, Seat here / Move here, Seat all N here, “No one by that name.”, “Everyone in this list has a seat.”</td><td><code>seat-list.tsx › AddPeople</code></td><td>The right column. Same search, filter, rows and words. Seat here becomes <b>Seat</b>, because the column is not inside the table.</td></tr>
<tr><td>The drag: press a name, lift it, a table rings and the chair it lands on lights, edge pan, <code>dropSeat → planSeatDrop</code></td><td><code>seat-face-tray.tsx</code> (phone tray), <code>seat-list.tsx</code> (List drag)</td><td>A row in the right column is dragged onto the plan the same way.</td></tr>
<tr><td>Today on a computer: tap a table, then People, and the People sheet (Guest | Group | Role, “Search people…”) covers the right half of the plan</td><td><code>seating-editor.tsx › tablePeopleSheet</code> → <code>SeatPeoplePanel</code></td><td>Replaced on a computer by the panel and the column. Phones keep the sheet.</td></tr>
<tr><td>“Everyone who is coming has a seat.” · “Couldn’t open the seat plan”</td><td><code>seating-editor.tsx</code> · <code>seating/error.tsx</code></td><td>The everyone-seated line and the failed load.</td></tr>
<tr><td>Done with no Undo, the “N changes” chip, a dashed ring on changed tables, ✕ beside Done, one terracotta fill</td><td>PR 8967 (merged)</td><td>Drawn as shipped.</td></tr>
</table>
<p><b>Missing:</b> a computer layout for People. Today the plan fills the screen with a list of tables down the left, and a table’s people only show in a sheet that covers the plan. The people still to seat have no home on a computer (the face tray is phone only).</p>
<p><b>Delta (all this draws):</b> the plan on top, fitted so every table shows, with the picked table outlined. Under it, the picked table’s people (the List card’s rows). On the right, a column of the people still to seat (the Add people search, filter and rows). Nothing new is saved: every press is the plan’s own shipped write, waiting for Done.</p>

<h2>Now beside Proposed (1280, light)</h2>
<div class="pair">
<figure><figcaption class="shot"><b>Now</b>: People, a table tapped, then People. The sheet covers the plan.</figcaption><img src="now-1280-people-sheet.jpg" alt="Today: the People sheet covers the right side of the plan"></figure>
<figure><figcaption class="shot"><b>Proposed</b>: plan on top, the table under it, the people to seat on the right</figcaption><img src="renders/1-full-1280-light.png" alt="Proposed layout"></figure>
</div>

${STATES.map((s, i) => `<h2>${s.label}</h2><p class="note">${s.note}</p>${boards(s, i)}`).join('\n')}

<h2>How it behaves</h2>
<ul>
<li><b>Picking a table.</b> Click it on the plan. It takes the accent outline (never a fill) and its people show in the panel below. The plan and the panel always show the same table.</li>
<li><b>No table picked.</b> The panel shows the first table with free seats. When every table is full, it shows the first table. It never shows an empty “pick a table” box.</li>
<li><b>Seating someone.</b> Drag the row onto any table (the chair under the cursor, otherwise that table’s nearest free chair). Or press <b>Seat</b>, which puts them on the picked table’s next free chair. A +1 moves with the person who brings them. If the unit does not fit, its Seat is off.</li>
<li><b>The count.</b> “To seat · N” drops with each seat. It reads the same number as the step line and the chip, so all three agree.</li>
<li><b>Before Done.</b> Every seat is an unsaved change, like every other seat change. The chip counts it and the table gets the dashed ring.</li>
<li><b>Moving and removing.</b> In the panel, Move picks a person up and the next table clicked takes them. Remove, shown on hover, sends them back to the column.</li>
<li><b>Group or Role picked.</b> The column shows “Seat all N here” as today, but in the neutral style, because Done is the one fill.</li>
<li><b>Panel height.</b> The panel holds the table’s seats in two columns (5 rows for 10 seats, 6 rows for 12). A bigger table scrolls inside the panel. The plan takes the rest of the height.</li>
<li><b>Loading.</b> The top row, the steps and the frames show at once. The plan, the rows and the count stay grey (Ghost skeleton) until the one read lands. A failed read shows state 6, never “0 to seat”.</li>
</ul>

<h2>What it removes (computer, People step only)</h2>
<ul>
<li>The People sheet over the plan (<code>tablePeopleSheet</code>). The panel and the column do its job. Its Guest / Group / Role tabs become the column’s search and its Group | Role filter, and Seat a tier becomes Seat all.</li>
<li>The list of tables down the left, in People only: the plan picks the table. It stays in Room and Tables, with The Place and the Guests’ map.</li>
<li>The table tools (shape, seats, VIP) are not in the panel. People only seats people (drawing 8920, ruling 2). Clear this table stays under ⋯.</li>
</ul>

<h2>Questions for the owner (functions only)</h2>
<ol>
<li><b>Does the right column’s search find people who are already seated?</b> Today’s table sheet does: it shows “At Table 4” and Move here. <i>My pick: yes, keep it.</i> That is how someone gets moved from another table without hunting for them on the plan.</li>
<li><b>On a computer, does the list of tables leave the People step?</b> The plan above does the picking. <i>My pick: yes.</i> It stays in Room and Tables.</li>
</ol>

<h2>Look calls I made (the controller’s to change)</h2>
<ul>
<li>The column is 360 px wide at 1280 and 380 px at 1440. The plan and panel share the rest, with 16 px gutters and gaps.</li>
<li>Each row in the column has a grip, so it shows it can be dragged. No hint words.</li>
<li>The picked table, the table under a dragged name and a picked filter value all use the accent outline. The only filled accent on screen is Done (in the failed state, Try again).</li>
<li>Chairs show who sits there by side colour (bride rose, groom blue, both gold). Free chairs are dashed.</li>
<li>The top row and the steps are drawn simplified from today’s, with picked tabs as white thumbs (PR 8973). They are not part of this change.</li>
</ul>
<p><i>2D only. List and 3D keep today’s layout.</i></p>
</main></body></html>`;

writeFileSync(join(here, 'index.html'), html);
console.log('wrote index.html', html.length);
