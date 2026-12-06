// The APPROVED drawings, shown as they are. Owner, 6 Dec, on the first version of these boards:
// "we already have a design for today. and the other menus." So a home frame here is never redrawn:
// it is a capture of the approved drawing in the specs corpus (iscasasola/Setnayan-specs, prototypes/),
// with the drawing's path and its DECISION_LOG date printed under it.
// _src/approved/*.jpg are those captures (the drawing's own shots where it ships them, else its frame
// rendered in Chromium at 2x). Where no approved drawing exists the board shows a grey placeholder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'approved');

const D = {
  today: ['prototypes/today_planners_2026-12-03/index.html (v7)', '3 Dec 2026', 'Approve, build it'],
  event: ['prototypes/event_dashboard_simpler_2026-12-01/index.html', '1 Dec 2026', 'Approve it'],
  suppliers: ['prototypes/suppliers_simplest_2026-12-02/index.html', '3 Dec 2026', 'Approve it'],
  myhome: ['prototypes/my_home_simpler_2026-12-02/', '2 Dec 2026', 'approve'],
  people: ['prototypes/people_list_needs_you_2026-12-02/index.html', '2 Dec 2026', 'approved'],
  discover: ['prototypes/discover_everything_else_2026-12-02/', '2 Dec 2026', 'Yes, approve'],
  supplier: ['prototypes/supplier_five_tabs_2026-12-01/', '1 Dec 2026', 'yes to all'],
  hub: ['prototypes/walkthrough5_two_drawings_2026-12-01.html', '1 Dec 2026', 'Build all'],
  hubexit: ['prototypes/event_hub_exit_and_leave_2026-12-03_fable.html', '3 Dec 2026', 'Approve as is'],
  admin: ['prototypes/admin_reorg_2026-11-16/admin_reorg_2026-11-16_fable.html', '17 Nov 2026', 'Yes, all 5'],
  front: ['prototypes/front_page_home_2026-11-20_usp/ (shots6/light-0-front.png)', '20 Nov 2026', 'Approve v6'],
  login: ['prototypes/login_simple_dark_2026-11-24/login_simple_dark_2026-11-24_fable.html', '24 Nov 2026', 'Approved'],
  onboard: ['prototypes/onboarding_every_step_2026-11-10/index.html', '10 Nov 2026', 'All prototypes approved'],
  unichat: ['prototypes/unichat_live_v3_2026-11-20.html', '20 Nov 2026', 'Approved'],
  pay: ['prototypes/pay_maya_2026-11-21/pay_maya_fable.html (v3)', '21 Nov 2026', 'approved.'],
  locked: ['prototypes/locked_parts_handling_2026-11-21/locked_parts_handling_fable.html', '21 Nov 2026', 'once a day'],
};
/** file → [drawing key, frame inside the drawing] */
export const SHOTS = {
  'host-today-dark': ['today', 'Dark frame'],
  'host-today-light': ['today', 'Proposed frame, light'],
  'host-today-pinned': ['today', 'Scrolled: the pinned row'],
  'host-guests-light': ['event', 'G1 · Guests'],
  'host-guests-dark': ['event', 'G1 · Guests, dark'],
  'host-hub-light': ['event', 'H1 · Hub'],
  'host-hub-tools': ['event', 'H2 · Tools'],
  'host-memories-light': ['event', 'M1 · Memories'],
  'host-suppliers-light': ['suppliers', 'S1 · Find'],
  'host-suppliers-dark': ['suppliers', 'S1 · Find, dark'],
  'host-suppliers-chat': ['suppliers', 'S9 · The quote, in chat'],
  'myhome-light': ['myhome', 'Frame 1 · Yours'],
  'myhome-dark': ['myhome', 'Frame 1 · Yours, dark'],
  'myhome-desktop': ['myhome', 'Frame 9 · Desktop 1440'],
  'myhome-people': ['people', '2 · After'],
  'myhome-discover': ['discover', 'Proposed, light'],
  'supplier-today-light': ['supplier', 'today-work'],
  'supplier-today-dark': ['supplier', 'today-work, dark'],
  'supplier-clients': ['supplier', 'clients'],
  'supplier-cards': ['supplier', 'cards'],
  'supplier-cards-gear': ['supplier', 'cards-gear'],
  'supplier-shop': ['supplier', 'shop'],
  'supplier-folio': ['supplier', 'folio'],
  'supplier-avatar': ['supplier', 'avatar'],
  'supplier-desktop': ['supplier', 'desktop, Shop at 1280'],
  'guest-hub': ['hub', 'Drawing 1, Proposed'],
  'guest-hub-exit': ['hubexit', 'Event Hub, Proposed'],
  'guest-me-leave': ['hubexit', 'Me, Proposed'],
  'admin-focus': ['admin', 'Proposed · Focus'],
  'admin-card': ['admin', 'Card, from Focus'],
  'admin-work': ['admin', 'Proposed · Work · phone'],
  'admin-money': ['admin', 'Proposed · Money · phone'],
  'public-front': ['front', 'the front page, light'],
  'signin-light': ['login', 'Sign in, light'],
  'signin-dark': ['login', 'Sign in, dark'],
  'signup-light': ['login', 'Create account, light'],
  'signup-you': ['onboard', 'A · step 2 of 2, the template'],
  'start-wedding-1': ['onboard', 'Wedding · names, the template'],
  'start-date': ['onboard', 'Date step, the template'],
  'start-done': ['onboard', 'The closing step, the template'],
  'chat-host': ['unichat', 'the Host phone'],
  'chat-supplier': ['unichat', 'the Supplier phone'],
  'chat-coordinator': ['unichat', 'the Coordinator phone'],
  'pay-stage': ['pay', 'Proposed · iPhone, the pay stage'],
  'pay-paid': ['pay', 'Paid, with the receipt'],
  'coord-seat-light': ['locked', 'Phone · light'],
  'coord-seat-dark': ['locked', 'Phone · dark'],
  'coord-payments': ['locked', 'Phone · Payments due'],
};
export const addDrawing = (key, src, when, words) => { D[key] = [src, when, words]; };
export const addShot = (file, key, frame) => { SHOTS[file] = [key, frame]; };

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error('no size');
}
const cache = new Map();
function load(file) {
  if (!cache.has(file)) {
    const buf = fs.readFileSync(path.join(DIR, `${file}.jpg`));
    cache.set(file, { ...jpegSize(buf), uri: `data:image/jpeg;base64,${buf.toString('base64')}` });
  }
  return cache.get(file);
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** An approved frame, as drawn. `w` is its drawn width in CSS px (the capture is 2x unless `scale` says otherwise). */
export function shot(file, title, { note = '', scale = 2, w, wide = false, done = false } = {}) {
  const [key, frameName] = SHOTS[file];
  const [src, when] = D[key];
  const im = load(file);
  const cssW = w || Math.round(im.w / scale / (done ? 2 : 1));
  return `<figure class="fig ap${wide ? ' wide' : ''}${done ? ' sm' : ''}" style="--capw:${cssW}px"><img src="${im.uri}" width="${cssW}" height="${Math.round((im.h / im.w) * cssW)}" alt="${esc(title)}: the approved drawing, ${esc(frameName)}" loading="lazy">
<figcaption class="cap"><b>${esc(title)}</b>${done ? '<br>' : ''}<span class="ok${done ? ' d' : ''}">${done ? 'Done · approved' : 'Approved'} ${when}</span><br><code>${esc(src)}</code>${done ? '' : ` · ${esc(frameName)}`}${note ? `<br>${note}` : ''}</figcaption></figure>`;
}
/** The same capture, small, for the one-board map. */
export function mini(file, title) {
  const [key] = SHOTS[file];
  const im = load(file);
  return { html: `<img class="mini-ap" src="${im.uri}" width="187" height="${Math.round((im.h / im.w) * 187)}" alt="${esc(title)}: the approved drawing" loading="lazy">`, src: D[key][0], when: D[key][1] };
}
/** No approved drawing: a plain grey placeholder. Nothing is invented. */
export function placeholder(title, note = '', { w = 375, h = 560 } = {}) {
  return `<figure class="fig ap" style="--capw:${w}px"><div class="noap" style="width:${w}px;height:${h}px"><span>No approved drawing yet</span></div>
<figcaption class="cap"><b>${esc(title)}</b><span class="warn">Not drawn</span>${note ? `<br>${note}` : ''}</figcaption></figure>`;
}
export const drawing = (key) => D[key];
