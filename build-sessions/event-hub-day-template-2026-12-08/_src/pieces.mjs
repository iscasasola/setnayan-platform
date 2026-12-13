// The day's pieces, one function each. Every piece is either a shipped component (named in PLAN.md) or marked NEW there.
import { ic, esc, liveTicket, meTicket, book, wall, tile, photo, coverPic, streamPic, mapPic, floorPlan, avatarPic, camView, QR, tk, S } from './kit.mjs';

export const COUPLE = 'Maria &amp; Jose';
export const TABS = [['Live', 'activity'], ['Details', 'info'], ['Camera', 'camera'], ['Memories', 'images'], ['Me', 'user']];

// ── chrome ──────────────────────────────────────────────────────────────────
export const head = (word = 'Today') => `<p class="hub-ev">${COUPLE} · ${word}</p>`;
export const saved = (t = '6:40 PM') => `<p class="off">${ic('check')}Saved for offline · updated ${t}</p>`;
export const noSignal = (t = '6:40 PM') => `<p class="offbar">${ic('wifi-off')}No signal · showing what was saved at ${t}</p>`;
export function nav(on, { tabs = TABS, live = false } = {}) {
  return `<div class="nav">${tabs
    .map(([l, i]) => `<span class="${l === on ? 'on' : ''}">${ic(i)}${l}${live && l === 'Live' ? '<i class="livedot"></i>' : ''}</span>`)
    .join('')}</div>`;
}
const STATE = { full: ['', 'Full'], empty: ['e', 'Bare'], failed: ['f', 'Failed'], now: ['n', 'Now'] };
const NAV_H = 65; // the shipped bar: 44 px cells, 8 + 12 padding, a hairline
/** One phone. `fold` draws where the first screen ends on a long page; `first` clips the phone to exactly one screen. */
export function ph(w, th, inner, { on = null, cap = '', st = null, tabs = TABS, live = false, cls = '', over = '', minH = 0, fold = false, first = false } = {}) {
  const tag = st ? `<span class="st ${STATE[st][0]}">${STATE[st][1]}</span>` : '';
  const H = w === 320 ? 568 : 667;
  const style = first ? ` style="height:${H}px"` : minH ? ` style="min-height:${minH}px"` : '';
  const line = fold ? `<i class="fold" style="top:${H - NAV_H}px"><span>first screen ends · ${w} × ${H}</span></i>` : '';
  return `<figure class="fr"><div class="ph w${w} ${th} ${cls}${first ? ' first' : ''}"${style}><div class="hub${over ? ' under' : ''}">${inner}</div>${on ? nav(on, { tabs, live }) : ''}${line}${over}</div><figcaption>${tag}<b>${w}${first ? ` × ${H}` : ''} · ${th ? 'a dark ground' : 'light'}</b>${cap ? ` · ${cap}` : ''}</figcaption></figure>`;
}
export const sec = (title, body, right = '') => `<section class="sec"><h2 class="hd"><span>${title}</span><span>${right}</span></h2>${body}</section>`;
export function rows(list, cls = '') {
  return `<ul class="rows ${cls}">${list
    .map((r) => `<li>${r.ic ? ic(r.ic) : ''}<span class="t"><b>${r.t}</b>${r.s ? `<span>${r.s}</span>` : ''}</span>${r.v ? `<span class="v ${r.vc ?? ''}">${r.v}</span>` : ''}${r.door === false ? '' : ic('chevron-right', 'chev')}</li>`)
    .join('')}</ul>`;
}
export const fail = (what, survived, { btn = 'Try again' } = {}) =>
  `<div class="fail"><p><b>${what}</b>${survived}</p>${btn ? `<span class="btn neutral fit sm">${ic('rotate-ccw')}${btn}</span>` : ''}</div>`;

// ── Live ────────────────────────────────────────────────────────────────────
/** The cover, on the day: the couple's own cover scene with "Today" where the countdown stood (shipped cover scene). */
export const cover = ({ slim = false, line = 'Saturday, March 13 · San Agustin Church' } = {}) =>
  `<div class="cover${slim ? ' slim' : ''}">${coverPic()}<small>Today</small><b>${COUPLE}</b><span>${line}</span></div>`;
export function nowc({ k = 'Happening now', wait = false, title, at, next = null }) {
  return `<div class="nowc"><span class="k${wait ? ' wait' : ''}"><i></i>${k}</span><b>${title}</b>${at ? `<p class="at">${at}</p>` : ''}${next ? `<p class="nx"><span>${next[0]} <b>${next[1]}</b></span><span>${next[2]}</span></p>` : ''}</div>`;
}
/** The announcement, as shipped: one line pinned to the top of every page (`DayOfAnnouncement`). */
export const annBar = (text = 'Please take your seats. The toasts are starting.') => `<p class="annbar">${ic('megaphone')}<span><b>From the coordinator:</b> ${text}</span></p>`;
export const ann = (text, time, from = `From ${COUPLE}`) => `<div class="ann">${ic('megaphone')}<div><b>${from}</b><p>${text}</p><time>${time}</time></div></div>`;
export const watch = (cap = 'The reception') => `<div class="watch">${streamPic()}<span class="pill"><i></i>LIVE</span><span class="play">${ic('play')}</span><span class="cap2"><span>${cap}</span></span></div>`;
export function where({ k = 'Getting there', place, addr, map = true, btn = true }) {
  return `<section class="where"><h2 class="hd"><span>${k}</span><span></span></h2><p class="pl">${place}</p><p class="ad">${addr}</p>${map ? `<div class="mapbox">${mapPic()}<span class="pin">${ic('map-pin')}</span></div>` : ''}${btn ? `<span class="btn neutral" style="margin-top:12px">${ic('navigation')}Get directions</span>` : ''}</section>`;
}
export const DAY = [
  ['3:00 PM', 'The ceremony', 'San Agustin Church'],
  ['4:30 PM', 'Photos at the church steps', 'San Agustin Church'],
  ['6:00 PM', 'Cocktails', 'Fiesta Pavilion'],
  ['7:00 PM', 'Dinner', 'Fiesta Pavilion'],
  ['7:45 PM', 'The toasts', 'Fiesta Pavilion'],
  ['8:30 PM', 'First dance', 'The garden'],
  ['9:00 PM', 'The party', 'The garden'],
  ['11:00 PM', 'Send-off', 'The garden'],
];
/** The whole day. `on` = the index happening now (-1 none); everything before `done` is over. */
export function sched({ on = -1, done = 0, from = 0, to = DAY.length } = {}) {
  return `<ol class="sched">${DAY.slice(from, to)
    .map(([t, l, p], k) => {
      const i = from + k;
      return `<li class="${i === on ? 'on' : i < done ? 'done' : ''}"><time>${t}</time><span><b style="font-weight:${i === on ? 700 : 400}">${l}</b><small>${p}</small></span></li>`;
    })
    .join('')}</ol>`;
}
export const liveWall = (n = 6, count = '184') => sec('Memory lane', wall(n), `${count}`);

/** The three things a guest reaches for at once (owner, 8 Dec): one row under the ticket, at every moment of the day.
 *  A button whose data is not set is absent and the others share the row; none set = no row. */
export function quick({ seat = true, dir = true, gifts = true, seatFail = false } = {}) {
  const b = [];
  if (seatFail) b.push(`<a class="bad">${ic('rotate-ccw')}<b>Seat didn’t load</b><small>Tap to retry</small></a>`);
  else if (seat) b.push(`<a>${ic('armchair')}<b>My seat</b></a>`);
  if (dir) b.push(`<a>${ic('navigation')}<b>Directions</b></a>`);
  if (gifts) b.push(`<a>${ic('gift')}<b>E-Gifts</b></a>`);
  return b.length ? `<div class="quick">${b.join('')}</div>` : '';
}

// ── Details ─────────────────────────────────────────────────────────────────
export const detailsHead = `<header style="padding-top:20px"><h2 class="serif" style="font-size:26px;line-height:1.1">Details</h2></header>`;
export const seat = ({ plan = true, room = true } = {}) =>
  sec(
    'Your table',
    `<div class="seat"><div class="tb">Table 7</div><p class="wt">with Bea Santos · Fiesta Pavilion</p></div>${plan ? `<div class="plan">${floorPlan(7)}</div>` : ''}${room ? rows([{ ic: 'map-pin', t: 'See the venue map' }, { ic: 'user', t: 'Make your avatar', s: 'How you look in the room' }]) : ''}`,
  );
export const wear = ({ avatar = true } = {}) =>
  sec(
    'What to wear',
    `<div class="wear"${avatar ? '' : ' style="grid-template-columns:1fr"'}><div class="say"><b>Formal</b><p>For you, a principal sponsor: long gown in sage.</p><ul class="sw"><li><i style="background:#A9B79A"></i>Sage</li><li><i style="background:#D8C7A9"></i>Sand</li><li><i style="background:#F4EEE2"></i>Ivory</li></ul></div>${avatar ? `<div class="avatar">${avatarPic()}<em>Make your avatar</em></div>` : ''}</div>`,
  );
export const MENU = [
  ['Cocktails', ['Lumpiang ubod', 'Kesong puti crostini', 'Calamansi spritz']],
  ['Dinner', ['Lechon with liver sauce', 'Kare-kare, bagoong on the side', 'Grilled prawns, garlic butter', 'Pancit canton', 'Steamed rice']],
  ['Dessert', ['Leche flan', 'Ube halaya', 'Fresh fruit']],
];
export const menu = ({ only = null, now = null } = {}) =>
  `<ul class="menu">${MENU.filter(([t]) => !only || t === only)
    .map(([t, d]) => `<li><small>${t}${now === t ? ' · now' : ''}</small>${d.map((x) => `<b>${x}</b>`).join('')}</li>`)
    .join('')}</ul>`;
export const entourage = () =>
  `<div class="ent"><small>Parents</small><p>Mr. Peregrino Buanhog &amp; Mrs. Milagros Buanhog</p><p>Atty. Eufrocina M. Santos</p><small>Principal sponsors</small><p>Dr. Eduardo Bautista &amp; Ms. Carmen Reyes</p><p class="you">Ms. Ana Reyes &amp; Mr. Ben Santos</p><small>Maid of honour &amp; best man</small><p>Ms. Ines Tan &amp; Mr. Paolo Tan</p></div>`;
export const whenWhere = () =>
  rows([
    { ic: 'church', t: 'San Agustin Church', s: '3:00 PM · General Luna St., Intramuros, Manila' },
    { ic: 'map-pin', t: 'Manila Hotel · Fiesta Pavilion', s: '6:00 PM · One Rizal Park, Ermita, Manila' },
  ]);

// ── Camera ──────────────────────────────────────────────────────────────────
export function camera({ left = '12 left', cue = 'Cameras welcome · The toasts', chal = true, off = false, msg = null } = {}) {
  return `<div class="view">${camView()}</div>
  <div class="top"><span class="x">${ic('x')}</span><span class="chip">${cue}</span><span class="chip">${left}</span></div>
  ${msg ? `<div class="msg">${msg}</div>` : ''}
  ${chal ? `<div class="chal"><div class="t"><small>Photo moment</small><b>A toast with someone new</b><span>2 of 6 done</span></div><span class="go">Start</span></div>` : ''}
  <div class="shut"><span class="last"></span><span class="ring${off ? ' offd' : ''}"></span><span class="flip">${ic('refresh-cw')}</span></div>`;
}

// ── Memories ────────────────────────────────────────────────────────────────
export const plate = (n = 6) =>
  `<div class="plate"><h2 class="hd"><span>Memories of you</span><span>${n} so far</span></h2><div class="wall r">${tile(6)}${tile(1)}${tile(4)}</div><div class="acts"><span>Blur me</span><span>Save all ${n}</span></div></div>`;
export const pick = (label = 'Everyone', n = '312') => `<div class="pick"><span>${label}<small>${n}</small></span>${ic('chevron-down')}</div>`;

// ── Me ──────────────────────────────────────────────────────────────────────
export const greet = (role = 'Principal sponsor · Table 7') => `<div class="greet"><b>Ana Reyes</b><span>${role}</span></div>`;

// ── a sheet over the page (the Hub's one sheet) ─────────────────────────────
export const sheet = (inner) => `<div class="scrim"></div><div class="sheet"><div class="grab"></div><span class="x">${ic('x')}</span>${inner}</div>`;

export { ic, esc, liveTicket, meTicket, book, wall, tile, photo, QR, tk, S };
