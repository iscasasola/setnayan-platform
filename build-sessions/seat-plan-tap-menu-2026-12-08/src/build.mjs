// Builds build-sessions/seat-plan-tap-menu-2026-12-08/index.html: static boards (no script needed) + the live prototype.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const C = require('./core.js');
const { HALL, FOYER, icon, esc, f } = C;
const OUT = process.argv[2];
const css = fs.readFileSync(path.join(here, 'style.css'), 'utf8');
const coreSrc = fs.readFileSync(path.join(here, 'core.js'), 'utf8').replace(/if\(typeof module[^\n]*\n?$/, '');
const liveSrc = fs.readFileSync(path.join(here, 'live.js'), 'utf8');
const notes = fs.readFileSync(path.join(here, 'notes.html'), 'utf8');
const nowHtml = fs.readFileSync(path.join(here, 'now.html'), 'utf8');

const P = C.buildPieces();
const by = (id) => P.find((p) => p.id === id);
by('b6').supplier = 'Tagay Mobile Bar';

// ---------- helpers ----------
const W = 375;
const mkView = (cx, cy, ppm, w, h) => ({ x: cx - w / 2 / ppm, y: cy - h / 2 / ppm, w: w / ppm, h: h / ppm, ppm, W: w, H: h });
const SX = (v, x) => (x - v.x) * v.ppm;
const SY = (v, y) => (y - v.y) * v.ppm;
const pct = (v, x) => Math.max(3, Math.min(97, (SX(v, x) / v.W) * 100));

function planUse(v, extra = '') {
  return `<svg class="plan" viewBox="${f(v.x)} ${f(v.y)} ${f(v.w)} ${f(v.h)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The room plan"><use href="#plan"/>${extra}</svg>`;
}
/** The picked piece drawn again on top with its accent outline, plus its handles. */
function selExtra(p, o = {}) {
  let s = C.pieceSvg(p, { sel: !o.bad && !o.unsaved, bad: o.bad, unsaved: o.unsaved });
  if (o.turnDot && p.kind === 'table') {
    const top = p.y - (p.style === 'round' ? 1.45 : p.h / 2 + 0.1);
    s += `<line class="hdl-l" x1="${f(p.x)}" y1="${f(top)}" x2="${f(p.x)}" y2="${f(top - 0.55)}"/><circle class="hdl" cx="${f(p.x)}" cy="${f(top - 0.7)}" r=".24"/>`;
  }
  if (o.corners) {
    const x0 = p.x - p.w / 2, y0 = p.y - p.h / 2;
    [[x0, y0], [x0 + p.w, y0], [x0, y0 + p.h], [x0 + p.w, y0 + p.h]].forEach((c) => { s += `<circle class="hdl" cx="${f(c[0])}" cy="${f(c[1])}" r=".22"/>`; });
  }
  if (o.seat != null) {
    const c = C.chairSpots(p)[o.seat];
    s += `<circle class="seatring" cx="${f(c.x)}" cy="${f(c.y)}" r=".42"/>`;
  }
  return s;
}
/** Where the menu sits: above the piece (past its turn dot), or under it when there is no room. */
function menuAt(v, p, html, o = {}) {
  let top = p.y - p.h / 2, bot = p.y + p.h / 2, ax = p.x;
  if (p.kind === 'table' && p.style === 'round') { top = p.y - 1.45; bot = p.y + 1.45; }
  if (o.turnDot) top -= 0.95;
  if (o.seat != null) { const c = C.chairSpots(p)[o.seat]; top = c.y - 0.45; bot = c.y + 0.45; ax = c.x; }
  if (o.at) { top = o.at.y - 0.3; bot = o.at.y + 0.3; ax = o.at.x; }
  const gap = 10, yTop = SY(v, top), P_ = pct(v, ax);
  const below = o.below || yTop < 96;
  const pos = below ? `top:${Math.round(Math.min(v.H - 150, SY(v, bot) + gap))}px` : `bottom:${Math.round(v.H - yTop + gap)}px`;
  return `<div class="tm glass${o.away ? ' away' : ''}" style="left:${P_.toFixed(1)}%;transform:translateX(-${P_.toFixed(1)}%);${pos}">${html}</div>`;
}
const top = (step) => `<div class="top"><div class="eyebrow">For the <b>Reception</b> · Cale-Ice · sample people</div>
<div class="titlerow"><h3>Seat plan</h3><span class="round">${icon('share')}</span><span class="round">${icon('gear')}</span></div>
<div class="steps">${[['room', 'Room'], ['tables', 'Tables'], ['people', 'People']].map((s, i) => `<span class="step${s[0] === step ? ' on' : ''}"><span class="n">${i + 1}</span>${s[1]}</span>`).join('')}</div></div>`;
const thumb = (o = {}) => `<div class="thumb"><div class="field glass">${icon('search')}${o.q ? `<b>${esc(o.q)}</b>${icon('x')}` : 'Find'}</div>${o.noZoom ? '' : `<div class="zoomp glass"><button aria-label="Show the whole room">${icon('square')}</button><button aria-label="Zoom out">${icon('minus')}</button><button aria-label="Zoom in">${icon('plus')}</button></div>`}<span class="addb">${icon('plus')}</span></div>`;
function minimap(v, selId) {
  const pad = 1, vx = -pad, vy = -pad, vw = FOYER.x + FOYER.w + pad * 2, vh = FOYER.y + FOYER.d + pad * 2;
  let s = `<rect class="mfoy" x="${FOYER.x}" y="${FOYER.y}" width="${FOYER.w}" height="${FOYER.d}"/><rect class="mroom" x="0" y="0" width="${HALL.w}" height="${HALL.d}"/>`;
  P.forEach((p) => { if (p.kind === 'table') s += `<circle class="${p.id === selId ? 'msel' : 'mdot'}" cx="${f(p.x)}" cy="${f(p.y)}" r="${p.id === selId ? 1.1 : 0.8}"/>`; else if (p.kind === 'stage' || p.kind === 'dance') s += `<rect class="mpart" x="${f(p.x - p.w / 2)}" y="${f(p.y - p.h / 2)}" width="${f(p.w)}" height="${f(p.h)}" rx="${p.kind === 'dance' ? p.w / 2 : 0.3}"/>`; });
  s += `<rect class="mview" x="${f(Math.max(vx, v.x))}" y="${f(Math.max(vy, v.y))}" width="${f(Math.min(v.w, vw))}" height="${f(Math.min(v.h, vh))}" rx=".6"/>`;
  return `<div class="mm glass" aria-label="The whole room. The box is what you see."><svg viewBox="${vx} ${vy} ${vw} ${vh}">${s}</svg></div>`;
}
const toast = (text, act, bad) => `<div class="toast glass${bad ? ' bad' : ''}">${bad ? icon('alert') : ''}<span class="grow">${text}</span>${act ? `<button>${act}</button>` : ''}</div>`;
const sheet = (title, sub, body, o = {}) => `<div class="scrim"></div><div class="sheet"${o.style ? ` style="${o.style}"` : ''}><div class="grip"></div><div class="shead"><h4>${title}${sub ? `<small>${sub}</small>` : ''}</h4><span class="round">${icon('x')}</span></div><div class="sbody">${body}</div></div>`;
const row = (o) => `<div class="row${o.danger ? ' danger' : ''}">${o.face ? `<span class="face">${o.face}</span>` : o.icon ? icon(o.icon) : ''}<div class="grow"><div class="lbl">${o.lbl}</div>${o.note ? `<div class="note">${o.note}</div>` : ''}</div>${o.at ? `<span class="at">${o.at}</span>` : ''}</div>`;
const sfield = (q, ph) => `<div class="sfield">${icon('search')}${q ? `<b>${esc(q)}</b><span style="margin-left:auto">${icon('x')}</span>` : ph}</div>`;
const fig = (inner, cap, cls = '') => `<figure class="${cls}">${inner}<figcaption>${cap}</figcaption></figure>`;
const cnt = (today, now) => `<span class="cnt">Today ${today} <i>→</i> new ${now}</span>`;

/** A floor-only board: the piece, picked, and its menu. */
function crop(id, o = {}) {
  const p = by(id), h = o.h || 338, step = o.step || (p.kind === 'table' ? 'tables' : 'room');
  const v = mkView(o.cx ?? p.x, o.cy ?? p.y - (o.lift ?? 1.2), o.ppm || 30, W - 2, h);
  const m = C.menuFor(p, step, o.ctx || {});
  const html = C.menuHtml(m, { strip: o.strip, also: o.also });
  let extra = selExtra(p, { turnDot: o.turnDot, corners: o.corners, seat: o.ctx?.seat, bad: o.bad, unsaved: o.unsaved }) + (o.extra || '');
  const menu = o.noMenu ? '' : menuAt(v, p, o.menuHtml || html, { turnDot: o.turnDot, seat: o.ctx?.seat, below: o.below, at: o.at, away: o.away });
  return `<div class="ph crop ${o.dark ? 'dk' : 'lt'}" style="height:${h + 2}px"><div class="floorwrap">${planUse(v, extra)}${menu}${o.over || ''}</div></div>`;
}
/** A whole phone. */
function phone(o) {
  const H = o.kb ? 720 - 152 - 258 : 720 - 152, v = mkView(o.cx, o.cy, o.ppm, W - 2, H);
  let extra = '', menu = '';
  if (o.sel) {
    const p = by(o.sel);
    extra = selExtra(p, { turnDot: o.turnDot, corners: o.corners, seat: o.ctx?.seat, bad: o.bad, unsaved: o.unsaved });
    if (!o.noMenu) menu = menuAt(v, p, C.menuHtml(C.menuFor(p, o.step, o.ctx || {}), { strip: o.strip, also: o.also }), { turnDot: o.turnDot, seat: o.ctx?.seat, away: o.away, below: o.below });
  }
  extra += o.extra || '';
  return `<div class="ph ${o.dark ? 'dk' : 'lt'}${o.kb ? ' kb' : ''}">${top(o.step)}<div class="floorwrap">${planUse(v, extra)}${o.mm === false ? '' : minimap(v, o.sel)}${menu}${o.over || ''}${o.thumb === false ? '' : thumb(o.thumbOpts)}${o.layer || ''}</div>${o.kb ? '<div class="kbd">keyboard</div>' : ''}</div>`;
}

// ---------- sheets ----------
const BOOKED = [['TM', 'Tagay Mobile Bar', 'Mobile bar', 'Booth 6'], ['HC', 'Hain Catering', 'Catering', ''], ['KS', 'Kuha Studio', 'Photo and video', ''], ['LL', 'Liwanag Lights and Sounds', 'Lights and sounds', ''], ['BA', 'Bulaklak Atelier', 'Stylist', '']];
const supplierFull = sheet('Pick a supplier', 'For Booth 16 · Foyer', sfield('', 'Search suppliers') +
  `<div class="cap">Booked · 5</div>` + BOOKED.map((b) => row({ face: b[0], lbl: b[1], note: b[2], at: b[3] ? `At ${b[3]} · moves here` : '' })).join('') +
  `<div class="cap">Not on Setnayan</div>` + row({ icon: 'plus', lbl: 'Type a name', note: 'For a supplier you booked elsewhere' }) + row({ icon: 'x', lbl: 'No supplier', note: 'Leave this booth without a name' }), { style: 'max-height:88%' });
const supplierEmpty = sheet('Pick a supplier', 'For Booth 16 · Foyer', sfield('', 'Search suppliers') +
  `<div class="state"><b>No booked suppliers yet</b><span>A supplier shows here once you book them.</span><span class="btn neutral">${icon('store')}Find suppliers</span></div>` +
  `<div class="cap">Not on Setnayan</div>` + row({ icon: 'plus', lbl: 'Type a name', note: 'For a supplier you booked elsewhere' }));
const supplierFail = sheet('Pick a supplier', 'For Booth 16 · Foyer', `<div class="state">${icon('alert')}<b>Couldn’t read your suppliers</b><span>Nothing changed on the plan.</span><span class="btn neutral">${icon('undo')}Try again</span></div>`);
const supplierNoMatch = sheet('Pick a supplier', 'For Booth 16 · Foyer', sfield('tipsy', '') +
  `<div class="state"><b>No booked supplier matches “tipsy”</b><span>Booked elsewhere? Add them by name.</span><span class="btn neutral">${icon('plus')}Use “Tipsy” as the name</span></div>`);
const guestSheet = sheet('Pick a guest', 'For Table 24 · seat 11', sfield('', 'Search guests') +
  `<div class="cap">Not seated · 4</div>` + [['Inday Soriano', 'Bride’s side · Family'], ['Kiko Dela Paz', 'Groom’s side · College'], ['Marites Lim', 'Bride’s side · Office'], ['Jojo Abad', 'Groom’s side · Childhood']].map((g) => row({ face: g[0].split(' ').map((x) => x[0]).join(''), lbl: g[0], note: g[1] })).join('') +
  `<div class="cap">Seated elsewhere</div>` + row({ face: 'RC', lbl: 'Rafael Cruz', note: 'Groom’s side · College', at: 'Table 19 · moves here' }), { style: 'max-height:88%' });
const moreTable = sheet('Table 24', '10 of 12 seated', C.menuFor(by('t24'), 'tables').more.map((m) => row({ lbl: m.label, danger: m.danger })).join(''));
const alsoList = sheet('What is here', 'Two pieces under your tap', row({ lbl: 'Dance floor', note: '5.5 m across · raised 0.3 m', at: 'Picked' }) + row({ lbl: 'Truss · ceiling design', note: '15.5 × 13 m' }));

// ---------- boards ----------
const t24 = by('t24');
const kinds = [
  fig(crop('t24', { ppm: 34, turnDot: true }), `<b>A table</b>Turn, Seats, Style, then More. The dot above it still turns in small steps.${cnt('5 controls + a 9-row list', '3 + More')}`),
  fig(crop('t24', { ppm: 34, turnDot: true, strip: C.counterHtml('Seats', '12', 's') + '<span class="tm-hint" style="padding:0 8px">10 seated</span>' }), `<b>Seats, opened</b>The same card turns into one line. The back arrow returns to the menu. The plan stays in sight and still moves.`),
  fig(crop('t24', { ppm: 44, step: 'people', ctx: { seat: 2 }, lift: 0.6 }), `<b>A seat with a guest</b>Tap the table, then tap a chair. The arrow by the name goes back up to the table.`),
  fig(crop('t24', { ppm: 44, step: 'people', ctx: { seat: 10 }, lift: 0.6 }), `<b>An empty seat</b>One button. It opens the guest picker: search, not seated first.${cnt('a chair tap does nothing on the plan', '1')}`),
  fig(crop('b16', { ppm: 30, cy: 14.4 }), `<b>A booth with no supplier</b>“Pick a supplier” is one button. No list sits on the plan.${cnt('8 controls + a list over the plan', '2 + More')}`),
  fig(crop('b6', { ppm: 30, cy: 0.6, below: true }), `<b>A booth with its supplier</b>The name line says who. “Change” opens the same picker.`),
  fig(crop('b16', { ppm: 30, cy: 14.4, corners: true, strip: C.counterHtml('W', '3.5', 'w') + C.counterHtml('L', '1', 'l') }), `<b>Size, opened</b>Half a metre a press, or drag a corner dot. Dots show only while Size is open.`),
  fig(crop('stage', { ppm: 26, cy: 2.2, below: true }), `<b>The stage</b>It stays on the plan, so it has Size and nothing to remove.${cnt('2', '1')}`),
  fig(crop('dance', { ppm: 26, cy: 7.2 }), `<b>The dance floor</b>Size and Height. Its shape and Remove are in More.${cnt('8', '2 + More')}`),
  fig(crop('d6', { ppm: 30, cy: 13.4 }), `<b>A door</b>Slide moves it along its wall. This one has a tunnel, so the third button opens it.${cnt('9', '3 + More')}`),
  fig(crop('dv1', { ppm: 22, cy: 7.3, cx: 13.15, at: { x: 13.15, y: 7.35 }, lift: 0 }), `<b>A section divider</b>One press closes or opens it. Its handle is the tab in the middle of the line.${cnt('6', '2 + More')}`),
  fig(crop('tunnel', { ppm: 30, cy: 15.6 }), `<b>The tunnel</b>Size, and the door it leads to.${cnt('8', '2 + More')}`),
  fig(crop('truss', { ppm: 17, cy: 5.6, at: { x: 15.5, y: 1.2 } }), `<b>The truss</b>Picked by its edge or its tag. A tap inside it picks what stands under it.${cnt('7', '1 + More')}`),
  fig(crop('st5', { ppm: 40, cy: 18.6 }), `<b>A standing table</b>One more places another beside it.${cnt('3', '1 + More')}`),
  fig(crop('foyer', { ppm: 8.2, cx: 24, cy: 13.5, at: { x: 44.6, y: 20.4 } }), `<b>The Foyer</b>While it is picked, every part in it drags at once, as today.${cnt('4', '1 + More')}`),
  fig(crop('t24', { ppm: 34, step: 'people' }), `<b>A table, in People</b>People opens its guests over the plan. Today the tap leaves the plan for the list.`),
  fig(crop('b16', { ppm: 30, cy: 14.4, step: 'tables' }), `<b>The wrong step</b>A tap is never dead. The menu names the piece and offers the step where it moves.`),
  fig(crop('t24', { ppm: 34, ctx: { viewOnly: true } }), `<b>Someone else is editing</b>The name, and one button. Nothing looks pressable that is not.`),
].join('');

const layers = [
  fig(phone({ step: 'tables', cx: 5.2, cy: 6.6, ppm: 34, sel: 't24', turnDot: true, noMenu: true, layer: moreTable, thumb: false }), `<b>More</b>The rest, as a list with words. Remove is always last. Closing it returns to the same pick.`),
  fig(phone({ step: 'room', cx: 12.5, cy: 13.4, ppm: 30, sel: 'b16', noMenu: true, layer: supplierFull, thumb: false }), `<b>Pick a supplier</b>Search on top, booked first. A supplier already at another booth says so and moves here.`),
  fig(phone({ step: 'room', cx: 12.5, cy: 13.4, ppm: 30, sel: 'b16', noMenu: true, layer: supplierEmpty, thumb: false }), `<b>None booked</b>Empty says why and gives one door. It never looks like a failure.`),
  fig(phone({ step: 'room', cx: 12.5, cy: 13.4, ppm: 30, sel: 'b16', noMenu: true, layer: supplierFail, thumb: false }), `<b>The read failed</b>A failure says so and offers Try again. It never shows an empty list.`),
  fig(phone({ step: 'room', cx: 12.5, cy: 13.4, ppm: 30, sel: 'b16', noMenu: true, layer: supplierNoMatch, thumb: false }), `<b>Nothing matches</b>The search offers the typed words as the booth’s name (question 4).`),
  fig(phone({ step: 'people', cx: 5.2, cy: 6.6, ppm: 34, sel: 't24', ctx: { seat: 10 }, noMenu: true, layer: guestSheet, thumb: false }), `<b>Pick a guest</b>The same picker shape: search, not seated first, then people seated elsewhere.`),
].join('');

const reachPt = { x: 42.0, y: 5.6 };
const picking = [
  fig(crop('dance', { ppm: 24, cy: 7.0, also: '1 of 2', extra: `<circle class="finger" cx="20.2" cy="9.4" r=".55"/>` }), `<b>The smallest piece wins</b>A tap where the dance floor sits under the truss picks the dance floor.`),
  fig(crop('truss', { ppm: 24, cy: 7.0, cx: 20.96, also: '2 of 2', at: { x: 20.2, y: 6.2 }, extra: `<circle class="finger" cx="20.2" cy="9.4" r=".55"/>` }), `<b>Tap the same spot again</b>The pick moves to the next piece under your finger: the truss.`),
  fig(`<div class="ph lt">${top('room')}<div class="floorwrap">${planUse(mkView(20.96, 7.4, 24, W - 2, 568), selExtra(by('dance')))}${alsoList}</div></div>`, `<b>Or tap the name</b>“1 of 2” opens the short list of what is there.`),
  fig(crop('b9', { ppm: 30, cx: 39.6, cy: 4.6, extra: `<circle class="finger" cx="${reachPt.x}" cy="${reachPt.y}" r=".5"/><circle class="reach" cx="${reachPt.x}" cy="${reachPt.y}" r=".75"/>` }), `<b>A near miss still picks</b>A tap within a fingertip of a thin piece picks it. Booth 9 is half a metre wide.`),
].join('');

const dragged = { ...t24, x: 6.3, y: 9.6 };
const refusedAt = { ...t24, x: 5.6, y: 8.4 };
const vm = mkView(6.4, 7.6, 30, W - 2, 338);
const mboard = (extra, overHtml = '') => `<div class="ph crop lt" style="height:340px"><div class="floorwrap"><svg class="plan" viewBox="${f(vm.x)} ${f(vm.y)} ${f(vm.w)} ${f(vm.h)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The room plan"><use href="#plan-no24"/>${extra}</svg>${overHtml}</div></div>`;
const toastAt = (text, act, bad) => `<div class="toast glass${bad ? ' bad' : ''}" style="bottom:12px">${bad ? icon('alert') : ''}<span class="grow">${text}</span>${act ? `<button>${act}</button>` : ''}</div>`;
const tableMenu = C.menuHtml(C.menuFor(t24, 'tables'));
const moving = [
  fig(mboard(`<g class="ghost">${C.pieceSvg(t24)}</g>${C.pieceSvg(dragged, { sel: true })}<line class="guide" x1="0" y1="9.6" x2="14" y2="9.6"/><circle class="finger" cx="6.9" cy="10.1" r=".55"/>`), `<b>While you drag, the menu is gone</b>Nothing covers the floor. A line shows when the table lines up with its neighbours.`),
  fig(mboard(selExtra(dragged, { turnDot: true }), menuAt(vm, dragged, tableMenu, { turnDot: true }) + toastAt('Table 24 moved', 'Undo')), `<b>Let go, and it comes back</b>The menu returns on the table where it landed. One line says what changed, with Undo.`),
  fig(mboard(`<g class="ghost">${C.pieceSvg(t24)}</g>${C.pieceSvg(refusedAt, { bad: true })}<circle class="finger" cx="6.1" cy="8.9" r=".55"/>`), `<b>A spot it cannot take</b>Over a place that is too close to another table, it wears the dashed danger line.`),
  fig(mboard(selExtra(t24, { turnDot: true }), menuAt(vm, t24, tableMenu, { turnDot: true }) + toastAt('<b>Too close to Table 19.</b> It went back.', 'Nearest spot', true)), `<b>A refused move</b>The table returns to where it was. The reason is plain, and one button places it at the nearest spot that fits.`),
  fig(mboard(selExtra(dragged, { unsaved: true }), menuAt(vm, dragged, C.menuHtml({ name: 'Table 24', fact: 'Not saved yet', acts: [], more: [] })) + toastAt('<b>Couldn’t save the move.</b> It is still where you put it.', 'Try again', true)), `<b>A failed save</b>The table stays where you put it, marked not saved. Nothing pretends it worked, and nothing snaps back on its own.`),
].join('');

const farView = { cx: 34.6, cy: 6.6, ppm: 34 };
const findRows = `<div class="findlist glass"><div class="cap">Tables</div>${row({ lbl: 'Table 2', note: '12 of 12 seated · Quezon 1' })}${row({ lbl: 'Table 20', note: '9 of 12 seated · Quezon 1' })}${row({ lbl: 'Table 21', note: '12 of 12 seated · Quezon 3' })}<div class="cap">Room</div>${row({ lbl: 'Booth 2 · Quartet', note: 'Quezon 3' })}${row({ lbl: 'Booth 20 · Massage Area', note: 'Foyer' })}</div>`;
const findPeople = `<div class="findlist glass"><div class="cap">Guests</div>${row({ face: 'CS', lbl: 'Carlo Santos', note: 'Table 20 · seat 4' })}${row({ face: 'CO', lbl: 'Camille Ocampo', note: 'Table 13 · seat 9' })}${row({ face: 'CR', lbl: 'Carlo Reyes', note: 'Not seated yet' })}</div>`;
const around = [
  fig(phone({ step: 'tables', ...farView, sel: 't20', turnDot: true }), `<b>The mini map</b>Bottom left, only while part of the room is off screen. The box is what you see. Tap or drag in it to go there.`),
  fig(phone({ step: 'tables', cx: 30.5, cy: 6.6, ppm: 34, over: `<span class="edgechip glass" style="left:8px;top:236px">${icon('back')}Table 24</span>`, mm: true, extra: '' }), `<b>The picked piece is off screen</b>A chip on that edge names it. Tap it to come back to the piece and its menu.`),
  fig(phone({ step: 'tables', ...farView, kb: true, mm: false, thumbOpts: { q: '2', noZoom: true }, over: findRows }), `<b>Find, with the keyboard up</b>One box finds tables, guests and room parts. The list rides above the keyboard.`),
  fig(phone({ step: 'people', ...farView, kb: true, mm: false, thumbOpts: { q: 'car', noZoom: true }, over: findPeople }), `<b>Find a guest</b>Each row says the table and seat. A guest with no seat says so.`),
  fig(phone({ step: 'people', cx: 37.1, cy: 5.4, ppm: 44, sel: 't20', ctx: { seat: 3 }, thumbOpts: { q: 'Carlo Santos' } }), `<b>A found row takes you there</b>The plan glides to the table, picks the seat and shows its menu.`),
].join('');

function desk(o = {}) {
  const DW = 1180, H = 720 - 118, v = mkView(21.4, 9.6, 26, DW - 2, H), p = by('t24'), hov = by('t19');
  const extra = selExtra(p, { turnDot: true }) + `<circle class="hover" cx="${hov.x}" cy="${hov.y}" r="1.5"/>`;
  const mx = SX(v, p.x), my = SY(v, p.y - 1.45 - 0.95);
  const menu = `<div class="tm glass" style="left:${Math.round(mx - 150)}px;bottom:${Math.round(H - my + 10)}px">${C.menuHtml(C.menuFor(p, 'tables'))}</div>`;
  const list = `<div class="mlist" style="left:${Math.round(mx + 96)}px;top:${Math.round(my - 6)}px">${C.menuFor(p, 'tables').more.map((m) => row({ lbl: m.label, danger: m.danger })).join('')}</div>`;
  return `<div style="overflow-x:auto"><div class="ph desk ${o.dark ? 'dk' : 'lt'}" style="width:${DW}px"><div class="top" style="flex-direction:row;align-items:center;gap:16px"><div style="flex:1;min-width:0"><div class="eyebrow">For the <b>Reception</b> · Cale-Ice · sample people</div><div class="titlerow"><h3>Seat plan</h3></div></div><div class="steps" style="width:420px">${[['Room', 0], ['Tables', 1], ['People', 0]].map((s, i) => `<span class="step${s[1] ? ' on' : ''}"><span class="n">${i + 1}</span>${s[0]}</span>`).join('')}</div><span class="round">${icon('share')}</span><span class="round">${icon('gear')}</span></div><div class="floorwrap">${planUse(v, extra)}${minimap({ ...v, x: v.x, y: v.y, w: v.w, h: v.h }, 't24')}${menu}${o.list ? list : ''}${thumb()}</div></div></div>`;
}
const desktop = fig(desk({ list: true }), `<b>On a computer, 1180 wide</b>The same menu, by the picked piece. More opens as a list beside its button. A dashed outline shows what a click would pick (Table 19 here).`) +
  `<div class="keyrow" style="margin-top:12px"><span><kbd>Click</kbd>pick</span><span><kbd>Drag</kbd>move, no pick first</span><span><kbd>Arrows</kbd>nudge 0.1 m</span><span><kbd>Shift + arrows</kbd>0.5 m</span><span><kbd>R</kbd>turn</span><span><kbd>Delete</kbd>remove, with Undo</span><span><kbd>Esc</kbd>let go</span><span><kbd>Tab</kbd>next piece under the pointer</span><span><kbd>/</kbd>Find</span><span><kbd>Right-click</kbd>More</span></div>`;

const dark = [
  fig(phone({ dark: true, step: 'tables', cx: 5.2, cy: 6.6, ppm: 34, sel: 't24', turnDot: true }), `<b>Dark · the menu</b>The top block keeps its glow. The menu is a hairline card, one step lighter, with no shadow.`),
  fig(phone({ dark: true, step: 'room', cx: 12.5, cy: 13.4, ppm: 30, sel: 'b16', noMenu: true, layer: supplierFull, thumb: false }), `<b>Dark · Pick a supplier</b>`),
  fig(phone({ dark: true, step: 'tables', ...farView, kb: true, mm: false, thumbOpts: { q: '2', noZoom: true }, over: findRows }), `<b>Dark · Find</b>`),
  fig(phone({ dark: true, step: 'tables', cx: 5.2, cy: 6.6, ppm: 34, sel: 't24', turnDot: true, over: `<div class="toast glass bad">${icon('alert')}<span class="grow"><b>Too close to Table 19.</b> It went back.</span><button>Nearest spot</button></div>`, mm: false }), `<b>Dark · a refused move</b>`),
].join('');

const emptyPlan = `<rect class="wall" x="0" y="0" width="${HALL.w}" height="${HALL.d}"/>` + P.filter((p) => p.kind !== 'table').sort((a, b) => ['foyer', 'divider', 'tunnel', 'door', 'stage', 'dance', 'booth', 'standing', 'truss'].indexOf(a.kind) - ['foyer', 'divider', 'tunnel', 'door', 'stage', 'dance', 'booth', 'standing', 'truss'].indexOf(b.kind)).map((p) => C.pieceSvg(p)).join('');
function emptyPhone() {
  const v = mkView(20.6, 6.0, 15, W - 2, 568), p = by('stage');
  return `<div class="ph lt">${top('tables')}<div class="floorwrap"><svg class="plan" viewBox="${f(v.x)} ${f(v.y)} ${f(v.w)} ${f(v.h)}" preserveAspectRatio="xMidYMid slice">${emptyPlan}${C.pieceSvg(p, { sel: true })}</svg>${menuAt(v, p, C.menuHtml(C.menuFor(p, 'tables')), { below: true })}<div class="startcard glass"><b>No tables yet</b><span>234 guests are coming. Start from the hall’s own layout, or add the first table.</span><div class="acts"><span class="btn main">${icon('plus')}Add a table</span><span class="btn neutral">Hall’s layout</span></div></div>${thumb({})}</div></div>`;
}
const failPhone = `<div class="ph lt">${top('tables')}<div class="floorwrap"><div class="state" style="padding-top:120px">${icon('alert')}<b>Couldn’t read the seat plan</b><span>Your plan is safe. Nothing was changed.</span><span class="btn neutral">${icon('undo')}Try again</span></div></div></div>`;
const states = [
  fig(emptyPhone(), `<b>No tables</b>The start card is today’s, unchanged. Room parts are still picked the same way, and say where they move.`),
  fig(failPhone, `<b>The plan could not be read</b>Today’s error state, unchanged: never an empty room.`),
].join('');

// ---------- the page ----------
const planDefs = `<svg class="defs" aria-hidden="true"><defs><symbol id="plan" overflow="visible">${C.planSvg(P)}</symbol><symbol id="plan-no24" overflow="visible">${C.planSvg(P.filter((p) => p.id !== 't24'))}</symbol></defs></svg>`;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Seat Plan Tap Menu</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&display=swap">
<style>
${css}
</style>
</head>
<body>
${planDefs}
<input class="sw-in" type="radio" name="v" id="v-new" checked>
<input class="sw-in" type="radio" name="v" id="v-now">
<input class="sw-in" type="radio" name="v" id="v-notes">
<div class="wrap">
<header class="pagehead">
  <div class="kicker">Drawing for review · 8 Dec 2026 · nothing here is saved · no product code</div>
  <h1>Seat plan · one small menu on what you tap</h1>
  <p>Cale-Ice’s own room, to scale: Quezon Ballroom 42.93 × 14.70 m, the stage, the round raised dance floor, two serpentine tables, booths 1 to 21, the foyer and the tunnel. The people are samples. This extends the approved drawings of 2 Dec (three steps) and 5 Dec (venue parts); the shell, the steps and every piece on the plan are theirs.</p>
  <blockquote class="quote">“study the seat plan and make it easier to control and navigate the elements in the room, seats. maybe a small menu when tapped and instead of choosing all the available vendors, maybe a button that says pick a vendor. so the buttons will be minimal when an element is selected.” <span>Owner, 8 Dec 2026. Earlier that day: “it is also so hard to pick an item. and sometimes a popup covers the rest of the screen making me unable to move parts.”</span></blockquote>
</header>
<nav class="switch" aria-label="What to show">
  <span class="seg"><label for="v-new" tabindex="0">Proposed</label><label for="v-now" tabindex="0">Now</label><label for="v-notes" tabindex="0">Notes and questions</label></span>
</nav>

<div class="view new">
<section id="try">
  <h2>Try it</h2>
  <p class="lede">Tap a table, a booth, the stage, a door. Drag the floor to move around; drag a picked piece to move it. If nothing answers, your viewer runs no script: every screen is drawn below.</p>
  <div id="live"></div>
</section>
<section>
  <h2>1 · One menu for every kind of piece</h2>
  <p class="lede">A tap picks the piece and shows one small card on it: its name, then at most three actions and More. The card sits above the piece, or under it near the top of the screen, and never on it. It draws no dim, so the floor stays live.</p>
  <div class="boards">${kinds}</div>
</section>
<section>
  <h2>2 · More, and the two pickers</h2>
  <p class="lede">Anything that is a list opens as the house sheet, at half height, with the shared dim behind it. It closes back to the same pick. “Pick a supplier” and “Pick a guest” are the same picker.</p>
  <div class="boards">${layers}</div>
</section>
<section>
  <h2>3 · Picking the right piece</h2>
  <p class="lede">Where pieces overlap, the smallest one under the finger is picked first. A second tap on the same spot goes to the next one. A tap that just misses a thin piece still picks it.</p>
  <div class="boards">${picking}</div>
</section>
<section>
  <h2>4 · Moving a piece</h2>
  <p class="lede">The menu leaves as the drag starts and returns when it ends. A refusal and a failed save each say what happened and give one way on.</p>
  <div class="boards">${moving}</div>
</section>
<section>
  <h2>5 · Getting around a 25-table hall</h2>
  <p class="lede">Pan and pinch stay as they are, with Fit, minus and plus in the thumb row. Two things are added: a mini map, and one Find box for tables, guests and room parts.</p>
  <div class="boards">${around}</div>
</section>
<section>
  <h2>6 · On a computer</h2>
  <p class="lede">The same model with a pointer and keys.</p>
  <div class="boards wide">${desktop}</div>
</section>
<section>
  <h2>7 · Dark</h2>
  <p class="lede">The page is flat, the top block carries the glow, cards are one step lighter and wear a hairline.</p>
  <div class="boards">${dark}</div>
</section>
<section>
  <h2>8 · Empty and failed</h2>
  <div class="boards">${states}</div>
</section>
</div>

<div class="view now">
${nowHtml}
</div>

<div class="view notes">
${notes}
</div>

<p class="foot">Fable drew this; Opus builds it only after the owner approves. Folder: build-sessions/seat-plan-tap-menu-2026-12-08 (index.html, PLAN.md, now/).</p>
</div>
<script>
${coreSrc}
${liveSrc}
</script>
</body>
</html>
`;
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log('wrote', path.join(OUT, 'index.html'), (html.length / 1024).toFixed(0) + ' KB');
