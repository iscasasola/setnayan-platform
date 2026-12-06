// The clickable prototype of the simplified app (report § 9 on audit/consolidation-2026-12-06).
// One 390 px phone. Four people. Every main page is a capture of its APPROVED drawing (_src/approved/*.jpg); nothing is redrawn.
// Every old page from § 9.3 "Include" opens ON TOP of its tab: a Sheet (half height) or a RiseScreen (full tool), and closes back.
// A small inline script handles the taps. No outside request.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CSS } from './css.mjs';
import { MAP_CSS } from './map-css.mjs';
import { ic, esc, fontCss, rows, row, slot } from './house-lib.mjs';
import { SHOTS, drawing } from './approved.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'approved');
const W = 390;
const USED = new Map(); // each capture is embedded once; the page's script hands it to every <img data-img>
function jpeg(file) {
  if (USED.has(file)) return USED.get(file);
  const buf = fs.readFileSync(path.join(DIR, `${file}.jpg`));
  let i = 2; let w = 0; let h = 0;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  const im = { w, h, uri: `data:image/jpeg;base64,${buf.toString('base64')}` };
  USED.set(file, im);
  return im;
}
const when = (file) => { const [key] = SHOTS[file]; const [src, date] = drawing(key); return `Approved ${date} · ${src}`; };
/**
 * A capture of an approved drawing, shown edge to edge. `top` and `end` (percent of its height) cut the drawing's own top bar and
 * bottom bar, because the prototype's own bars do that job. `zoom` trims a drawn phone bezel.
 */
function shotImg(file, { top = 0, end = 100, zoom = 1, dark = '', darkOnly = false } = {}) {
  // Sizes are relative to the phone's width, so the picture fits a narrower phone too. A percent margin is measured on the width.
  const one = (f, cls) => {
    const im = jpeg(f);
    const r = (im.h / im.w) * zoom; // the picture's height, in phone widths
    return `<div class="pshot ${cls}" style="aspect-ratio:1/${((r * (end - top)) / 100).toFixed(4)}"><img data-img="${f}" alt="The approved drawing" style="width:${(zoom * 100).toFixed(2)}%;height:auto;margin:${(-r * top).toFixed(3)}% 0 0 ${(-(zoom - 1) * 50).toFixed(2)}%"></div>`;
  };
  if (darkOnly) return `${one(file, 'only-dark')}<p class="pnote only-light">The approved Today is held here as a dark frame only. Switch to dark to see it.</p><p class="pcap">${esc(when(file))}</p>`;
  return `${dark ? one(file, 'only-light') + one(dark, 'only-dark') : one(file, '')}<p class="pcap">${esc(when(file))}${dark ? '' : '<span class="only-dark"> · no dark frame held: shown light</span>'}</p>`;
}
const AMT = () => slot('₱ amount', 'read, never typed');

// ───────── what each main page holds (§ 9.3 Include, § 9.5). kind: sheet = a panel, rise = a full tool ─────────
// Each item: [title, kind, the old pages it holds as words, optional approved capture for the panel]
const I = (t, kind, words, img) => ({ t, kind, words, img });
const HOST_TABS = [
  { t: 'Today', icon: 'calendar-check', shot: ['host-today-dark', { top: 12, darkOnly: true }], items: [
    I('Budget', 'rise', ['The Budget Planner', `Target · ${AMT()}`, `Agreed with suppliers · ${AMT()}`, `Paid · ${AMT()}`, `Still owed · ${AMT()}`, 'Record a payment']),
    I('Schedule', 'rise', ['The Schedule Planner', 'Every item of the day, with its time', 'Add an item']),
    I('Documents', 'sheet', ['Paperwork', 'Supplier contracts', 'Your services (orders)', 'Receipts']),
    I('Event details', 'sheet', ['Names', 'Date', 'Venue', 'Event type', 'Plan it myself']),
    I('Activity', 'sheet', ['Recent activity on this event']),
  ] },
  { t: 'Guests', icon: 'users', shot: ['host-guests-light', { top: 9, end: 91, dark: 'host-guests-dark' }], items: [
    I('Seats', 'rise', ['Seats in 2D', 'The 3D room: Guide me · Walk in · View only', 'The seating chart to print', 'The walkthrough']),
    I('Invites and sending', 'sheet', ['Invite guests', 'Send', 'Requests', 'The event QR']),
    I('Check-in', 'rise', ['Scan a guest at the door', 'Who has arrived']),
    I('Import', 'rise', ['Import guests from a file']),
    I('Co-hosts and helpers', 'sheet', ['Hosts', 'People', 'Sponsors', 'Access requests']),
  ] },
  { t: 'Suppliers', icon: 'store', shot: ['host-suppliers-light', { top: 9, end: 90, dark: 'host-suppliers-dark' }], items: [
    I('Quotes and contracts', 'rise', [], 'host-suppliers-chat'),
    I('Disputes', 'sheet', ['Open a new dispute', 'Existing disputes']),
    I('Reviews', 'sheet', ['Review a supplier you booked']),
    I('Crew pay', 'sheet', ['Your own crew', `What you pay them · ${AMT()}`]),
  ] },
  { t: 'Hub', icon: 'panels-top-left', shot: ['host-hub-light', { top: 2, end: 100 }], items: [
    I('Tools', 'sheet', [], 'host-hub-tools'),
    I('Invitation', 'rise', ['The invitation and guest QRs', 'Print sheet']),
    I('Save the Date', 'rise', ['The Save the Date maker']),
    I('Story', 'rise', ['Your story on the Event Hub']),
  ] },
  { t: 'Memories', icon: 'images', shot: ['host-memories-light', { top: 9, end: 91 }], items: [
    I('Papic', 'rise', ['The Papic cameras', 'Credits left', 'Shared code']),
    I('Thank-you video', 'rise', ['The Thank-You Video maker']),
    I('Download all', 'sheet', ['Photos to Drive', 'Download everything']),
    I('The live wall', 'rise', ['Memory lane on the venue screen']),
  ] },
];
const MYHOME_TABS = [
  { t: 'Home', icon: 'house', shot: ['myhome-light', { top: 9, end: 91, dark: 'myhome-dark' }], items: [] },
  { t: 'People', icon: 'users', shot: ['myhome-people', { top: 9, end: 91 }], items: [] },
  { t: 'Memories', icon: 'images', none: 'Approved 2 Dec with My Home. No capture of this tab is held in this set.', items: [] },
  { t: 'Discover', icon: 'compass', shot: ['myhome-discover', { top: 10, end: 91 }], items: [] },
];
const SUP_TABS = [
  { t: 'Today', icon: 'calendar-check', shot: ['supplier-today-light', { top: 9, end: 92, dark: 'supplier-today-dark' }], items: [] },
  { t: 'Clients', icon: 'users', shot: ['supplier-clients', { top: 7, end: 93 }], items: [
    I('A client’s event', 'rise', ['To talk about', 'Your parts: Guests · Seats · Schedule · Logo', `Your booking · ${AMT()} left`, 'New for you', 'All event details']),
    I('Contracts', 'sheet', ['Upload a contract', 'Open a contract']),
    I('On the day', 'rise', ['The day-of console']),
    I('Fees', 'sheet', ['Booking fees', `What you owe · ${AMT()}`]),
  ] },
  { t: 'Service cards', short: 'Cards', icon: 'layout-list', shot: ['supplier-cards', { top: 9, end: 92 }], items: [
    I('A service card', 'rise', ['The card maker: one form']),
    I('Packages', 'sheet', ['Bundles', 'Offers', 'Payment plans']),
    I('Requests', 'sheet', ['Trade requests', 'Category requests']),
    I('⚙ Service card settings', 'sheet', [], 'supplier-cards-gear'),
  ] },
  { t: 'Shop', icon: 'store', shot: ['supplier-shop', { top: 7, end: 93 }], items: [
    I('Profile', 'sheet', ['Name and logo', 'What you do', 'Where you work', 'Contact', 'About', 'Deep Search', 'How clients pay you']),
    I('Team', 'sheet', ['Shop Manager', 'Branch Manager', 'Account Manager']),
    I('Plan', 'sheet', ['Free · Plus · Pro · Ultra', `Each plan · ${AMT()}`]),
    I('Promote', 'sheet', ['Your invite QR', 'Your page link']),
    I('Store', 'sheet', ['Tools on Pro and Ultra']),
    I('Badges', 'sheet', ['Your badges']),
  ] },
  { t: 'Portfolio', icon: 'images', shot: ['supplier-folio', { top: 7, end: 94 }], items: [
    I('Collections', 'sheet', ['Your collections']),
    I('Albums', 'sheet', ['Your albums', 'Video links']),
  ] },
];
const ADM_TABS = [
  { t: 'Work', icon: 'inbox', shot: ['admin-work', { top: 8.5, end: 88, zoom: 1.07 }], items: [
    I('Help desk', 'sheet', ['Help messages', 'Demo-shop inquiries']),
    I('Editorial review', 'rise', ['One recap, its flags as folds']),
    I('Disputes', 'rise', ['One dispute, its sections as folds']),
  ] },
  { t: 'Money', icon: 'banknote', shot: ['admin-money', { top: 8.5, end: 91, zoom: 1.07 }], items: [
    I('Payments', 'sheet', ['To confirm', 'Refunds', 'Payouts']),
    I('Prices', 'sheet', ['The live price tables', `Each price · ${AMT()}`]),
    I('Offers', 'sheet', ['Offers and gifts', 'Badges']),
    I('Discount codes', 'sheet', ['Codes', 'A new code']),
  ] },
  { t: 'People', icon: 'users', none: 'Approved 13 to 17 Nov with the five tabs. No capture of this tab is held in this set.', items: [
    I('Accounts', 'sheet', ['Every account']),
    I('Verification', 'sheet', ['Papers to check', 'ID documents']),
    I('Suppliers', 'rise', ['One supplier, its record as folds']),
    I('Events', 'sheet', ['Every event']),
    I('Venues', 'sheet', ['Every venue']),
  ] },
  { t: 'Catalogue', icon: 'layout-grid', none: 'Approved 13 to 17 Nov with the five tabs. No capture of this tab is held in this set.', items: [
    I('Categories', 'rise', ['The four-level map']),
    I('Budget planner', 'sheet', ['The planner’s rows']),
    I('Studio items', 'sheet', ['What Studio sells']),
    I('Screens map', 'rise', ['Every page and its ways in']),
  ] },
  { t: 'Insights', icon: 'chart-line', none: 'Approved 13 to 17 Nov with the five tabs. No capture of this tab is held in this set.', items: [
    I('App performance', 'sheet', ['How the app is doing']),
  ] },
];
const SETUP = ['Team', 'Log', 'Switches', 'Business', 'Guides'];
const HUB_ITEMS = [
  I('Reply', 'sheet', ['Your invitation', 'Coming or not', 'Who comes with you']),
  I('Seat', 'sheet', ['Your table', 'Find your seat']),
  I('Gifts', 'sheet', ['E-Gifts for the couple', `Your gift · ${AMT()}`]),
  I('Photos', 'rise', ['The Papic camera', 'Your shots']),
  I('Venue', 'rise', ['Explore the venue']),
  I('Pass', 'sheet', ['Your QR pass', 'Show this at the door']),
  I('Me', 'rise', [], 'guest-me-leave'),
];

// ───────── pieces ─────────
let n = 0;
const panels = [];
/** Builds one panel (hidden until opened) and returns its id. */
function panel(it, where) {
  const id = `p${++n}`;
  const body = it.img
    ? `<div class="pshot" style="height:auto"><img data-img="${it.img}" width="${jpeg(it.img).w}" height="${jpeg(it.img).h}" alt="The approved drawing" style="width:100%;height:auto"></div><p class="pcap">${esc(when(it.img))}</p>`
    : `<p class="q">Opens on top of ${esc(where)}. Closing it returns to ${esc(where)}.</p>${rows(...it.words.map((w) => row({ t: w, chev: true })))}`;
  panels.push(it.kind === 'rise'
    ? `<div class="pov" id="${id}" hidden><div class="rise"><div class="rb"><span class="ib" data-close>${ic('x')}</span><h2>${esc(it.t)}<small>Full tool · over ${esc(where)}</small></h2></div><div class="main pscrollv" style="padding:12px 16px;gap:12px">${body}</div></div></div>`
    : `<div class="pov" id="${id}" hidden><div class="ov"><div class="bd" data-close></div><div class="sheet"><div class="grab"></div><div class="sh-h"><h2>${esc(it.t)}</h2><span class="ib" data-close>${ic('x')}</span></div><div class="sh-b pscrollv">${body}</div></div></div></div>`);
  return id;
}
/** The doors of a main page: prototype scaffolding, drawn apart from the approved picture (dashed), so the picture stays untouched. */
const door = (label, attr, kind) => `<span class="chip pdoor" ${attr}>${ic(kind === 'rise' ? 'maximize-2' : kind === 'go' ? 'arrow-right' : 'panel-bottom', 14)}${label}</span>`;
const doors = (label, chips) => (chips.length ? `<div class="pdoors"><div class="lab">${label}</div><div class="chips">${chips.join('')}</div></div>` : '');
const itemRows = (items, where, extra = []) => doors(`Opens on top of ${esc(where)} · tap one`, [...extra, ...items.map((it) => door(esc(it.t), `data-open="${panel(it, where)}"`, it.kind))]);
const nav = (tabs, on, group) => `<nav class="botnav">${tabs.map((t) => `<div class="c${t.t === on ? ' on' : ''}" data-go="${group}:${t.t}">${ic(t.icon)}<span>${t.short || t.t}</span></div>`).join('')}</nav>`;
const tabBody = (t, where, extra = []) => `${itemRows(t.items, where, extra)}${t.shot ? shotImg(t.shot[0], t.shot[1]) : `<p class="pnote">${esc(t.none)}</p>`}`;
/** One screen: an .app in its family, hidden until shown. */
const screen = (id, fam, inner) => { const mine = panels.splice(0).join(''); return `<div class="pscr app ${fam} light" data-id="${id}" data-fam="${fam}" hidden>${inner}${mine}</div>`; };
const band = (html) => `<div class="band">${html}</div>`;
const bar = (left, right) => `<div class="topbar">${left}<span class="sp"></span>${right}</div>`;

function build() {
  const out = [];
  // ── User: front page → sign in → the guest Event Hub; My Home once signed in
  const signin = panel(I('Sign in', 'rise', [], 'signin-light'), 'the front page');
  const start = panel(I('Start an event', 'rise', [], 'start-wedding-1'), 'the front page');
  out.push(screen('user:front', 'pub', `<div class="col">${bar(`<span class="ib">${ic('menu')}</span><span class="wm">SETNAYAN</span>`, `<span class="signin" data-open="${signin}">Sign in</span>`)}<div class="main pscrollv">${doors('From the front page · tap one', [door('Start an event', `data-open="${start}"`, 'rise'), door('Sign in', `data-open="${signin}"`, 'rise'), door('Open an invitation link', 'data-go="user:hub"', 'go'), door('Signed in: My Home', 'data-go="host:myhome:Home"', 'go')])}${shotImg('public-front', { top: 15, end: 100 })}
<p class="pnote">Also kept as pages: Pricing · Supplier directory · Articles · Help · the footer pages.</p></div></div>`));
  out.push(screen('user:hub', 'hub', `<div class="col"><div class="main pscrollv"><div style="padding:8px 12px 0"><span class="pexit" data-go="user:front">${ic('chevron-left', 16)}SETNAYAN</span></div>${itemRows(HUB_ITEMS, 'the Event Hub')}${shotImg('guest-hub', { top: 0, end: 100 })}</div></div>`));
  // ── Host: My Home → the event's five tabs, chat on the top bar
  for (const t of MYHOME_TABS) {
    const body = t.t === 'Home' ? `${doors('From My Home · tap one', [door('Open your event', 'data-go="host:event:Today"', 'go')])}${tabBody(t, 'My Home')}` : tabBody(t, 'My Home');
    out.push(screen(`host:myhome:${t.t}`, 'ev', `<div class="col">${band(bar(`<span class="wm">SETNAYAN</span>`, `<span class="ib">${ic('bell')}</span><span class="av">CP</span>`))}<div class="main pscrollv">${body}</div>${nav(MYHOME_TABS, t.t, 'host:myhome')}</div>`));
  }
  for (const t of HOST_TABS) {
    const chat = panel(I('Chat', 'rise', [], 'chat-host'), t.t);
    out.push(screen(`host:event:${t.t}`, 'ev', `<div class="col">${band(bar(`<span class="ib" data-go="host:myhome:Home" title="Back to My Home">${ic('chevron-left')}</span><div class="ctx"><span>Maria &amp; Jose</span></div>`, `<span class="ib" data-open="${chat}" title="Chat">${ic('message-circle')}</span><span class="ib">${ic('bell')}</span><span class="av" data-go="host:myhome:Home">CP</span>`))}<div class="main pscrollv">${tabBody(t, t.t)}</div>${nav(HOST_TABS, t.t, 'host:event')}</div>`));
  }
  // ── Supplier: five tabs, with the avatar menu
  for (const t of SUP_TABS) {
    const chats = panel(I('Chats', 'rise', [], 'chat-supplier'), t.t);
    const menu = panel(I('Bulaklak ni Liza', 'sheet', [], 'supplier-avatar'), t.t);
    out.push(screen(`supplier:tabs:${t.t}`, 'sup', `<div class="col">${band(bar(`<span class="wm">SETNAYAN</span>`, `<span class="ib" data-open="${chats}" title="Chats">${ic('message-square')}</span><span class="ib">${ic('bell')}</span><span class="av" data-open="${menu}" title="Settings · My Home · Sign out">BL</span>`))}<div class="main pscrollv">${tabBody(t, t.t)}</div>${nav(SUP_TABS, t.t, 'supplier:tabs')}</div>`));
  }
  // ── Admin: Focus · Work · Money · People · Catalogue · Insights · Setup
  const admBar = (focus) => { const setup = panel(I('Setup', 'sheet', SETUP), focus ? 'Focus' : 'this tab'); return bar(`<span class="wm">SETNAYAN</span>`, `<span class="ffsw"><span class="${focus ? 'on' : ''}" data-go="admin:focus">Focus</span><span class="${focus ? '' : 'on'}" data-go="admin:full:Work">Full</span></span><span class="av" data-open="${setup}" title="Setup">IC</span>`); };
  const ask = panel(I('A card from Focus', 'sheet', ['The ask, answered in place', 'Approve · Decline · Open the record']), 'Focus');
  out.push(screen('admin:focus', 'adm', `<div class="col">${band(admBar(true))}<div class="main pscrollv">${doors('Opens on top of Focus · tap one', [door('A card', `data-open="${ask}"`, 'sheet')])}${shotImg('admin-focus', { top: 12, end: 97, zoom: 1.07 })}</div></div>`));
  for (const t of ADM_TABS) out.push(screen(`admin:full:${t.t}`, 'adm', `<div class="col">${band(admBar(false))}<div class="main pscrollv">${tabBody(t, t.t)}</div>${nav(ADM_TABS, t.t, 'admin:full')}</div>`));
  return out.join('');
}

const P_CSS = `
body{margin:0;background:var(--b-bg);color:var(--b-fg);font:15px/1.5 var(--f-ui)}
.pwrap{max-width:460px;margin:0 auto;padding:16px 8px 40px;display:flex;flex-direction:column;align-items:center;gap:12px}
.pwrap h1{font-size:22px;margin:0;align-self:flex-start}
.pwrap .lede{align-self:flex-start;font-size:14px}
.pswitch{display:flex;gap:4px;background:var(--b-chip);border-radius:999px;padding:3px;align-self:stretch}
.pswitch button{flex:1;border:0;background:none;font:600 14px var(--f-ui);color:var(--b-mute);min-height:40px;border-radius:999px;cursor:pointer}
.pswitch button.on{background:var(--b-panel);color:var(--b-fg)}
.pdark{align-self:flex-end;border:1px solid var(--b-line);background:none;color:var(--b-fg);font:600 13px var(--f-ui);min-height:40px;padding:0 14px;border-radius:999px;cursor:pointer}
.pphone{--w:${W}px;--h:800px;max-width:100%}
.pscr[hidden],.pov[hidden]{display:none!important}
.pscr .botnav{display:flex!important}
.pscr .rail{display:none!important}
.pscr .topbar{padding:0 12px!important}
.pscrollv{overflow-y:auto!important;overflow-x:hidden;-webkit-overflow-scrolling:touch}
.pscr .main.pscrollv{gap:12px;padding-bottom:16px}
.pshot{overflow:hidden;flex:none;width:100%}
.pshot img{display:block;max-width:none}
.pcap{margin:0;padding:0 16px;font:10px/1.4 var(--f-mono);color:var(--ink3);overflow-wrap:anywhere}
.pnote{margin:0;padding:0 16px;font-size:13px;color:var(--ink3)}
.pdoors{margin:8px 12px 0;padding:8px 10px 10px;border:1px dashed var(--ink3);border-radius:var(--r-sm);display:flex;flex-direction:column;gap:6px;flex:none}
.pdoors .lab{font:10px/1.3 var(--f-mono);letter-spacing:.06em;text-transform:uppercase}
.pdoors .chips{gap:6px}
.pdoor{gap:6px;height:36px;font-weight:600;background:var(--card);border:1px solid var(--line);color:var(--ink)}
.pdoor svg{color:var(--ink3)}
.app.light .only-dark,.app.dark .only-light{display:none!important}
.pscr [data-open],.pscr [data-go],.pscr [data-close]{cursor:pointer}
.pov{position:absolute;inset:0;z-index:60}
.pov .rise{z-index:auto}
.pov .sheet{max-height:92%;min-height:50%;border-radius:var(--r-lg) var(--r-lg) 0 0!important;width:auto!important;height:auto!important}
.pov .ov{flex-direction:column!important;justify-content:flex-end!important;align-items:stretch!important}
.pexit{display:inline-flex;align-items:center;gap:4px;height:36px;padding:0 12px;border-radius:999px;background:var(--sec);font-weight:700;font-size:12px;letter-spacing:.1em}
.pfoot{font:11px/1.4 var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--b-mute)}
.pq{align-self:stretch;font-size:14px}
.pq h2{font-size:16px;margin:8px 0 4px}
.pq ol{margin:0;padding-left:20px}
.pq li{margin:6px 0}
.pback{align-self:flex-start;font-size:13px}
.app.pub .wm{font-weight:800;letter-spacing:.15em;font-size:15px}
.pscr .wm{font-weight:800;letter-spacing:.15em;font-size:14px}
`;
const JS = `
(function(){
  var cur = { user: 'user:front', host: 'host:myhome:Home', supplier: 'supplier:tabs:Today', admin: 'admin:focus' }, who = 'user';
  function scr(id){ return document.querySelector('.pscr[data-id="' + id + '"]'); }
  function closeAll(){ document.querySelectorAll('.pov').forEach(function(p){ p.hidden = true; }); }
  function show(id){ closeAll(); document.querySelectorAll('.pscr').forEach(function(s){ s.hidden = s.dataset.id !== id; }); who = id.split(':')[0]; cur[who] = id;
    document.querySelectorAll('.pswitch button').forEach(function(b){ b.classList.toggle('on', b.dataset.who === who); }); var s = scr(id); if (s) { var m = s.querySelector('.main'); if (m) m.scrollTop = 0; } }
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-who],[data-go],[data-open],[data-close],[data-dark]'); if (!t) return;
    if (t.dataset.who) return show(cur[t.dataset.who]);
    if (t.dataset.go) return show(t.dataset.go);
    if (t.dataset.open) { closeAll(); var p = document.getElementById(t.dataset.open); if (p) p.hidden = false; return; }
    if ('close' in t.dataset) return closeAll();
    if ('dark' in t.dataset) { var d = !document.body.classList.contains('pd'); document.body.classList.toggle('pd', d); document.querySelectorAll('.pscr').forEach(function(s){ if (s.dataset.fam === 'pub' || s.dataset.fam === 'hub') return; s.classList.toggle('dark', d); s.classList.toggle('light', !d); }); t.textContent = d ? 'Light' : 'Dark'; }
  });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeAll(); });
  document.querySelectorAll('img[data-img]').forEach(function(i){ i.src = IMG[i.dataset.img]; });
  show('user:front');
})();`;

export function prototype() {
  const phone = build();
  const imgs = `var IMG=${JSON.stringify(Object.fromEntries([...USED].map(([k, v]) => [k, v.uri])))};`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Simplified app prototype</title><style>${fontCss({ hub: true })}${CSS}${MAP_CSS}${P_CSS}</style></head><body>
<div class="pwrap">
<a class="pback" href="index.html">‹ The site map</a>
<h1>The simplified app</h1>
<p class="lede">Tap a tab, then tap a door in the dashed box. Every old page opens on top of its tab and closes back to it.</p>
<div class="pswitch" role="group" aria-label="Person"><button data-who="user">User</button><button data-who="host">Host</button><button data-who="supplier">Supplier</button><button data-who="admin">Admin</button></div>
<button class="pdark" data-dark>Dark</button>
<div class="fr pphone">${phone}</div>
<p class="pfoot">Prototype · 6 Dec · awaiting owner OK</p>
<div class="pq"><h2>Questions for the owner</h2><ol>
<li>A short list opens as a half-height panel and a tool opens full screen. Is that the rule to build with? Yes or no.</li>
<li>On the guest Event Hub, seat, gifts and venue open on top of the Event Hub instead of on pages of their own. Yes or no.</li>
</ol>
<h2>Said plainly</h2><ol>
<li>Every main page is a picture of its approved drawing, so taps inside a picture do nothing. The dashed box above it holds the doors: it is prototype scaffolding, not part of the page. The bars and the panels are live.</li>
<li>Amounts inside a picture are the approved drawing’s own sample data. Nothing else shows an amount: a dashed slot marks a value that is read.</li>
<li>Three host and supplier panels show an approved drawing (the quote in chat, Hub › Tools, the Service cards settings); so do Chat, the supplier’s photo menu, Sign in, Start an event and the guest’s Me. The other panels list what they hold as words.</li>
<li>Dark shows the family glow on the top block. A picture with no dark frame stays light. Today is held as a dark frame only. Public pages and the guest Event Hub stay light.</li>
<li>Left out, by the owner’s word: the pricing quiz, the Papic pop-up and the separate demo pages.</li>
</ol></div>
</div>
<script>${imgs}${JS}</script></body></html>`;
  return { file: 'prototype.html', html };
}
