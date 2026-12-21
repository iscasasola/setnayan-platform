/**
 * the-plan-opens-readable.test.ts — THE PLAN OPENS READABLE NEAR THE STAGE; FIT SHOWS THE WHOLE ROOM; CHAIRS SHOW
 * (seat plan BUILD-PLAN § 2 "Zoom" · § 4 row 7; DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS",
 * ruling (8); owner 3 Dec: *"the tables and chairs do not show. i just see circles and squares on the seat 2d"*).
 *
 * THE FAULTS, live at 375 (#8729's shots): the plan opened fitted to the whole room, so a table badge was a few pixels
 * wide; and below a fixed zoom (0.72) every table was a puck — no table shape, no chairs.
 *
 *   1 · THE OPENING SCALE makes the smallest table at least the readable minimum on a 375 px screen (its number,
 *       its count and its 44 px tap), and is never smaller than Fit.
 *   2 · IT CENTRES NEAR THE STAGE when there is one, and on the tables' middle when there isn't.
 *   3 · A ROOM THAT FITS READABLY OPENS FITTED; an empty room shows the whole room.
 *   4 · FIT STILL SHOWS THE WHOLE ROOM — every wall in what nothing covers.
 *   5 · CHAIRS ARE DRAWN at the opening scale and at Fit on 375 with the drawing's sample room (20 × 30 m, round
 *       tables of 10), never pucks.
 *   6 · The one editor opens through `openRoom` on every path, keeps each step's view, and draws the chairs by the
 *       measured rule.
 *
 * The 375 numbers are the Guests › Seats floor as measured on the lab at 375 × 812 (2026-12-04): the floor cell, the
 * room letterboxed in it, the pinned row on top and the thumb row at the foot.
 *
 * Sabotage (each goes red): open at Fit · open at a fixed zoom past readable · centre on the room, not the stage ·
 * drop the tables' middle · zoom a fitting room in · let Fit frame the tables · put the 0.72 pucks back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { CHAIR_M, CHAIR_BOX_M, CHAIR_PX, M_PER_PX, fitRoom, tableGeometry } from '@/lib/seat-plan-engine';
import { CHAIR_MIN_PX, READABLE_PX, TABLE_COUNT_M, TABLE_NUMBER_M, chairsShowAt, openRoom, readablePpm, tableLabelPlace } from '@/lib/seat-plan-engine/open-room';

// ── The Guests › Seats floor at 375 × 812, Tables step, as measured on the lab (4 Dec, after Ship's review) ──────────
// The floor cell is 375 × 505; nothing pinned over its top (the steps strip stands above it); the legend line and the
// thumb row cover 106 px of its foot. (Before the review: 104 px read twice at the top and a 226 px foot — a 123 px band.)
const PHONE = { cellW: 375, cellH: 505, stickTop: 0, thumbBottom: 106 };

type T = { type: 'round_10' | 'long_banquet_8' | 'serpentine'; x: number; y: number };
/** The drawing's sample room (`prototypes/seat_plan_simple_2026-12-02`, its Tables frame at 375): 20 × 30 m, the stage
 *  (6 × 3 m) at the top wall, eleven round tables of 10 and a serpentine, where the frame draws them. */
const SAMPLE = {
  room: { w: 20, d: 30 },
  stageM: { x: 10, y: 2.7 },
  tables: [
    { type: 'round_10', x: 2, y: 1.6 },
    { type: 'round_10', x: 2, y: 5.6 },
    { type: 'round_10', x: 2, y: 9.7 },
    { type: 'round_10', x: 2, y: 13.7 },
    { type: 'round_10', x: 2, y: 17.9 },
    { type: 'round_10', x: 6.1, y: 17.9 },
    { type: 'round_10', x: 10, y: 17.9 },
    { type: 'round_10', x: 14.3, y: 17.9 },
    { type: 'round_10', x: 6.1, y: 22.1 },
    { type: 'round_10', x: 10, y: 22.1 },
    { type: 'round_10', x: 14.3, y: 22.1 },
    { type: 'serpentine', x: 3, y: 26 },
  ] as T[],
};

/** The joins lab's room (`app/dev/guests-lab/lab-seat-joins-room.ts`, `LAB_JOINS_ROOM`), in metres from its corner:
 *  three long tables joined at the stage end, a serpentine at the left, a round at the right. */
const JOINS = {
  room: { w: 24, d: 18 },
  stageM: { x: 12, y: 1.8 },
  tables: [
    { type: 'long_banquet_8', x: 6.5, y: 4.8 },
    { type: 'long_banquet_8', x: 9.1, y: 4.8 },
    { type: 'long_banquet_8', x: 11.7, y: 4.8 },
    { type: 'serpentine', x: 5.5, y: 12.2 },
    { type: 'round_10', x: 18.5, y: 8 },
  ] as T[],
};

/** The floor the one editor builds (`roomFrame` in seating-editor.tsx): the room letterboxed into the cell. */
function frame(room: { w: number; d: number }, tables: readonly T[], cell = PHONE) {
  let w = cell.cellW;
  let h = w / (room.w / room.d);
  if (h > cell.cellH) {
    h = cell.cellH;
    w = h * (room.w / room.d);
  }
  const ppm = w / room.w;
  const left = (cell.cellW - w) / 2;
  const top = (cell.cellH - h) / 2;
  const boxes = tables.map((t) => {
    const g = tableGeometry(t.type === 'round_10' ? 'round' : t.type === 'serpentine' ? 'serpentine' : 'long_banquet', t.type === 'round_10' ? 10 : t.type === 'serpentine' ? 5 : 8);
    const s = M_PER_PX * ppm; // 📏 the one scale
    const cx = t.x * ppm;
    const cy = t.y * ppm;
    return { box: { minX: cx - (g.box.w * s) / 2, maxX: cx + (g.box.w * s) / 2, minY: cy - (g.box.h * s) / 2, maxY: cy + (g.box.h * s) / 2 }, shortM: Math.min(g.box.w, g.box.h) * M_PER_PX, scale: s };
  });
  const fit = {
    room: { left, top, width: w, height: h },
    cell: { width: cell.cellW, height: cell.cellH },
    inset: { top: cell.stickTop, bottom: cell.thumbBottom },
    also: boxes.map((b) => b.box),
    minZoom: 0.1,
    maxZoom: 2.6,
  };
  return { ppm, fit, boxes };
}
function open(room: { w: number; d: number }, tables: readonly T[], stageM: { x: number; y: number } | null, cell = PHONE) {
  const f = frame(room, tables, cell);
  const v = openRoom({
    ...f.fit,
    maxZoom: 24,
    ppm: f.ppm,
    tableShortSidesM: f.boxes.map((b) => b.shortM),
    focus: stageM ? { x: stageM.x * f.ppm, y: stageM.y * f.ppm } : null,
    tables: f.boxes.map((b) => b.box),
  });
  return { ...f, v };
}
/** Where a point of the room (in the room's pixels at zoom 1) lands on the screen, in the cell's pixels. */
const at = (f: ReturnType<typeof open>, px: { x: number; y: number }) => ({
  x: f.fit.room.left + f.v.x + f.v.zoom * px.x,
  y: f.fit.room.top + f.v.y + f.v.zoom * px.y,
});
const VIEW = { top: PHONE.stickTop, bottom: PHONE.cellH - PHONE.thumbBottom, left: 0, right: PHONE.cellW };

test('1 · the opening scale: the room’s width, never smaller than Fit, never closer than the width', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  const fit = fitRoom(f.fit);
  const ppmOnScreen = f.ppm * f.v.zoom;
  assert.ok(f.v.zoom >= fit.zoom - 1e-9, 'the opening view is farther out than Fit');
  // the drawing's hall reads at its width: no table smaller than the drawing's (a round of 10, ≈ 2.6 m at 15 px/m ≈ 39 px)
  for (const [i, b] of f.boxes.entries()) if (SAMPLE.tables[i]!.type === 'round_10') assert.ok(b.shortM * ppmOnScreen >= 36, `a table opens ${(b.shortM * ppmOnScreen).toFixed(1)} px across`);
  // the room's width across the floor unless its tables run deeper than the floor (the drawing's hall: tables to 27 m
  // on a 399 px floor, so the depth of its tables sets 14 px a metre — the drawing draws it at 16)
  const w = f.fit.room.width * f.v.zoom;
  assert.ok(w >= PHONE.cellW * 0.7, `the room opens ${w.toFixed(0)} px wide on a ${PHONE.cellW} px floor`);
  assert.ok(ppmOnScreen > 13 && ppmOnScreen < 19, `the plan opens at ${ppmOnScreen.toFixed(1)} px a metre (the drawing: 16)`);
  // a 40 m hall on a phone: still its whole width, however small its tables draw (closer is the person's pinch / +)
  const wide = open({ w: 40, d: 20 }, [{ type: 'round_10', x: 6, y: 6 }, { type: 'round_10', x: 34, y: 14 }], { x: 20, y: 2 });
  assert.ok(wide.fit.room.width * wide.v.zoom <= PHONE.cellW + 1e-6, 'a wide room opens closer than its width');
  assert.equal(readablePpm([2.8]), 44 / 2.8);
});

test('2 · the stage end at the top (or the bottom); with no stage, the tables in view', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  const wall = at(f, { x: 0, y: 0 });
  assert.ok(wall.y >= VIEW.top - 1e-6 && wall.y <= VIEW.top + 16 + 1e-6, `the stage’s wall opens at ${wall.y.toFixed(1)} px, not at the top of the floor`);
  const stage = at(f, { x: SAMPLE.stageM.x * f.ppm, y: SAMPLE.stageM.y * f.ppm });
  assert.ok(Math.abs(stage.x - PHONE.cellW / 2) < 2, 'the stage is not across the middle');
  // a stage at the far wall: that wall at the foot of the floor
  const g = open(SAMPLE.room, SAMPLE.tables.map((t) => ({ ...t, y: 30 - t.y })), { x: 10, y: 27.3 });
  const far = at(g, { x: 0, y: g.fit.room.height });
  assert.ok(far.y <= VIEW.bottom + 1e-6 && far.y >= VIEW.bottom - 16 - 1e-6, 'a stage at the far wall does not open at the foot');
  // no stage: a cluster in the lower right is in view
  const cluster: T[] = [
    { type: 'round_10', x: 15, y: 22 },
    { type: 'round_10', x: 15, y: 26 },
  ];
  const h = open({ w: 40, d: 30 }, cluster.map((t) => ({ ...t, x: t.x + 20 })), null);
  for (const b of h.boxes) {
    const c = at(h, { x: (b.box.minX + b.box.maxX) / 2, y: (b.box.minY + b.box.maxY) / 2 });
    assert.ok(c.x > VIEW.left && c.x < VIEW.right && c.y > VIEW.top && c.y < VIEW.bottom, 'with no stage the tables are not in view');
  }
});

test('3 · a room that fits readably opens fitted; an empty room shows the whole room', () => {
  // a small room (6 × 4 m, one round table) on a phone: the whole room is already readable
  const small = open({ w: 6, d: 4 }, [{ type: 'round_10', x: 3, y: 2 }], { x: 3, y: 0.5 });
  const fitSmall = fitRoom(small.fit);
  assert.equal(small.v.fitted, true, 'a small room zoomed in past its fit');
  assert.deepEqual([small.v.zoom, small.v.x, small.v.y], [fitSmall.zoom, fitSmall.x, fitSmall.y]);
  // a desktop floor that already draws the hall readably opens fitted
  const desk = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM, { cellW: 1100, cellH: 1300, stickTop: 0, thumbBottom: 0 });
  assert.equal(desk.v.fitted, true, 'a desktop floor that reads whole was zoomed in');
  // no tables: the whole room
  const empty = open(SAMPLE.room, [], SAMPLE.stageM);
  const fitEmpty = fitRoom(empty.fit);
  assert.equal(empty.v.fitted, true);
  assert.equal(empty.v.zoom, fitEmpty.zoom, 'an empty room does not show the whole room');
});

test('4 · Fit still shows the whole room — every wall, in what nothing covers', () => {
  const f = frame(SAMPLE.room, SAMPLE.tables);
  const v = fitRoom(f.fit);
  const at = (x: number, y: number) => ({ x: f.fit.room.left + v.x + v.zoom * x, y: f.fit.room.top + v.y + v.zoom * y });
  const tl = at(0, 0);
  const br = at(f.fit.room.width, f.fit.room.height);
  assert.ok(tl.x >= 0 && tl.y >= PHONE.stickTop, 'Fit cuts the top-left wall');
  assert.ok(br.x <= PHONE.cellW && br.y <= PHONE.cellH - PHONE.thumbBottom, 'Fit cuts the bottom-right wall, or hides it under the thumb row');
  assert.ok(br.x - tl.x > PHONE.cellW * 0.8 || br.y - tl.y > (PHONE.cellH - PHONE.thumbBottom - PHONE.stickTop) * 0.8, 'Fit frames something smaller than the room');
});

test('5 · chairs are drawn at the opening scale and at Fit on 375, with the drawing’s sample room', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  const show = chairsShowAt(f.boxes.map((b) => b.scale));
  const fit = fitRoom(f.fit);
  assert.ok(f.v.zoom >= show, 'the plan opens on pucks');
  assert.ok(fit.zoom >= show, 'Fit at 375 shows pucks, not tables with chairs');
  // the threshold: a seat of one CSS pixel; at Fit on the floor as it now is, a seat is a recognisable chair (≥ 4 px)
  assert.equal(CHAIR_MIN_PX, 1);
  const seat = (z: number) => CHAIR_PX * (CHAIR_M.seatW / CHAIR_BOX_M) * f.boxes[0]!.scale * z;
  assert.ok(seat(fit.zoom) >= 4, `a chair at Fit is ${seat(fit.zoom).toFixed(2)} px`);
  assert.ok(seat(f.v.zoom) >= 5, `a chair at the opening is ${seat(f.v.zoom).toFixed(2)} px`);
  // the serpentine and the joined set (#8729's room) keep their chairs at Fit too
  const joins = open(SAMPLE.room, [...SAMPLE.tables, { type: 'long_banquet_8', x: 14, y: 27 }], SAMPLE.stageM);
  assert.ok(fitRoom(joins.fit).zoom >= chairsShowAt(joins.boxes.map((b) => b.scale)), 'a serpentine or a long table is a puck at Fit');
  // pucks come only when a chair would be a speck: a 200 × 300 m field on a phone
  const field = frame({ w: 200, d: 300 }, SAMPLE.tables);
  assert.ok(fitRoom(field.fit).zoom < chairsShowAt(field.boxes.map((b) => b.scale)), 'a speck-sized chair is still drawn');
});

test('7 · on 375 the opening view shows every table of the drawing’s room, and the Tables step draws no To-seat dock', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  for (const [i, b] of f.boxes.entries()) {
    const tl = at(f, { x: b.box.minX, y: b.box.minY });
    const br = at(f, { x: b.box.maxX, y: b.box.maxY });
    assert.ok(tl.x >= VIEW.left - 1e-6 && br.x <= VIEW.right + 1e-6 && tl.y >= VIEW.top - 1e-6 && br.y <= VIEW.bottom + 1e-6, `table ${i + 1} is out of the opening view`);
  }
  // a room wider than it is tall — the joins lab's 24 × 18 m (a joined set of three, a serpentine, a round): every table
  // whole in the opening view, and the room's whole width (Ship, 4 Dec: its shot cropped table 3 and serpentine 2)
  const joins = open(JOINS.room, JOINS.tables, JOINS.stageM);
  for (const [i, b] of joins.boxes.entries()) {
    const tl = at(joins, { x: b.box.minX, y: b.box.minY });
    const br = at(joins, { x: b.box.maxX, y: b.box.maxY });
    assert.ok(tl.x >= VIEW.left - 1e-6 && br.x <= VIEW.right + 1e-6 && tl.y >= VIEW.top - 1e-6 && br.y <= VIEW.bottom + 1e-6, `24 × 18: table ${i + 1} is cropped in the opening view`);
  }
  const w0 = at(joins, { x: 0, y: 0 }).x;
  const w1 = at(joins, { x: joins.fit.room.width, y: 0 }).x;
  assert.ok(w0 >= VIEW.left - 16 - 1e-6 && w1 <= VIEW.right + 16 + 1e-6, '24 × 18: the room’s width is cut off');
  const ed = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
  // Drawing #8920: with the steps on, the To-seat dock lies on no step's floor (its people are under Add in People).
  assert.match(ed, /const trayHere = !stepsOn;\s*const seatTray =\s*roomOnly && isPhone && trayHere && comingUnseated\.length > 0 \? \(/, 'the To-seat dock shows on a step\'s floor');
  assert.match(ed, /\{ key: 'toseat', label: `People to seat · \$\{formatCount\(comingUnseated\.length\)\}`/, 'People lost its way to the people still to seat');
  // the steps strip stands under the pinned row, so the floor reads no pinned row over its top
  assert.match(ed, /style=\{stepsOn \? \(\{ \['--gs-stick-h' as string\]: '0px' \} as React\.CSSProperties\) : undefined\}/, 'the floor reads the pinned row twice again');
  // one line under the plan: the rings' key only while the tables are rings
  assert.match(ed, /\{chairsOn \? null : \(\s*<>\s*<span className="inline-flex items-center gap-1"><i aria-hidden className="h-2\.5 w-2\.5 rounded-full border-2 border-success-600" \/>Full<\/span>/);
  assert.match(ed, /data-seat-legend="" className="pointer-events-none flex flex-nowrap/, 'the legend wraps to a second row again');
  // the plan's own view follows the floor while it settles (a 24 × 18 room at 375 opened at Fit or at its width by
  // timing), and never moves a view the person made
  assert.match(ed, /const kept = viewMemoRef\.current\[viewKeyRef\.current\];\s*if \(!kept \|\| kept\.auto\) openViewRef\.current\(\);/, 'the opening view does not follow the floor as it settles');
  assert.match(ed, /for \(const el of \[canvasRef\.current, regionRef\.current\]\) if \(el\) ro\.observe\(el\);/);
});

test('6 · the one editor opens through the core on every path, keeps each step’s view, and draws chairs by the rule', () => {
  const ed = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
  const openFn = ed.slice(ed.indexOf('const openView = () => {'), ed.indexOf('const zoomToTable = '));
  assert.ok(openFn.length > 0, 'the one opener is gone');
  assert.match(openFn, /const v = openRoom\(\{\s*\.\.\.frame\.fit,/, 'the plan does not open through the shared core');
  assert.match(openFn, /focus: isVenue \? null : \{ x: \(stage\.x \/ 100\) \* rect\.width, y: \(stage\.y \/ 100\) \* rect\.height \},/, 'the opening is not centred on the stage');
  assert.match(openFn, /if \(kept && !kept\.auto\) \{\s*applyView\(kept\.z, kept\.p\);/, 'a step does not open where the person left it');
  // every opener: the floor's box settling, the room's size, the free board, the Studio, the first add pass, a step
  assert.match(ed, /if \(view !== 'plan' \|\| region\.w === 0\) return;\s*openViewRef\.current\(\);/);
  assert.match(ed, /const frame = requestAnimationFrame\(\(\) => openViewRef\.current\(\)\);/);
  assert.match(ed, /if \(opening\) openView\(\);\s*else fitView\(\);/);
  assert.match(ed, /if \(!addSeenRef\.current\) \{\s*addSeenRef\.current = true;\s*openViewRef\.current\(\);\s*\} else fitViewRef\.current\(\);/);
  assert.match(ed, /\}, \[viewKey\]\);/, 'a step change does not open that step’s view');
  assert.match(ed, /const viewKey = stepsOn \? seatStep : 'plan';/);
  // the view is remembered by step, the opening marked as the plan's own
  assert.match(ed, /viewMemoRef\.current\[viewKeyRef\.current\] = \{ z, p, auto: autoViewRef\.current \};/);
  // the opening lands at once: the world layer carries no transition
  // (6 Dec 2026: the layer also carries the step's fade for the room parts — a look only, never a transition.)
  // (10 Dec 2026: no `will-change-transform` at rest — it kept a stretched bitmap and blurred a zoomed plan; the hint
  // rides only while the view moves, 🔒 seating/_components/one-floating-thing-at-a-time.test.ts.)
  assert.match(ed, /<div ref=\{worldRef\} className=\{`absolute inset-0 \$\{roomPartsFaded \? ROOM_PARTS_FADED : ''\}`\} style=\{\{ transformOrigin: '0 0' \}\}>/, 'the world layer animates the opening');
  assert.doesNotMatch(ed.match(/const ROOM_PARTS_FADED =[^;]*;/)?.[0] ?? 'missing', /transition|missing/, 'the room parts’ fade animates the opening');
  // chairs: the measured rule, one picture per table until the names print
  assert.match(ed, /const CHAIRS_AT = chairsShowAt\(tableScalesAt1\);/, 'the chairs are not shown by the measured rule');
  assert.match(ed, /const nc = nd \|\| z >= CHAIRS_AT;/);
  assert.doesNotMatch(ed, /\{detail\s*\?\s*geo\.seats\.map[\s\S]{0,40}\/\* chairs — only at detail zoom/, 'chairs only at the names zoom again');
  assert.match(ed, /\{chairsOn && !detail \? \(\s*<svg\s*aria-hidden\s*data-plan-chairs=\{t\.table_id\}/, 'the far chairs are not one picture per table');
  assert.match(ed, /width: chairsOn \? geo\.box\.w : geo\.hub\.w \+ 12,/, 'a table with chairs is not drawn at its real footprint');
  assert.match(ed, /const numFont = Math\.round\(TABLE_NUMBER_M \* pxPerM\);\s*const cntFont = Math\.round\(TABLE_COUNT_M \* pxPerM\);/, 'the number and count are not the drawing’s size');
  assert.equal((ed.match(/fontSize: chairsOn \? numFont :/g) ?? []).length, 2, 'a drawn table’s number is not the drawing’s size');
  assert.equal((ed.match(/fontSize: chairsOn \? cntFont :/g) ?? []).length, 2, 'a drawn table’s count is not the drawing’s size');
});

test('8 · a table’s number and count never sit on a chair: inside the top when it fits, else just under the chairs', () => {
  const place = (kind: 'round' | 'long_banquet' | 'serpentine', seats: number, _fp: string, num: string, count: string) => {
    const g = tableGeometry(kind, seats);
    const pxPerM = 1 / M_PER_PX;
    const numPx = Math.round(TABLE_NUMBER_M * pxPerM);
    const cntPx = Math.round(TABLE_COUNT_M * pxPerM);
    const p = tableLabelPlace({ numPx, cntPx, numChars: num.length, cntChars: count.length, seats: g.seats, chairPx: CHAIR_PX, ribbon: kind === 'serpentine', boxHalfH: g.box.h / 2 });
    // the label's box (centred across; `y` its top) against every chair's square
    const onChair = g.seats.some((s) => Math.hypot(Math.max(0, Math.abs(s.x) - p.w / 2), Math.max(0, p.y - s.y, s.y - (p.y + p.h))) < CHAIR_PX / 2);
    return { p, onChair, g };
  };
  const round = place('round', 10, 'round_10', '12', '6 of 10');
  assert.equal(round.p.mode, 'stack', 'a round of 10 no longer holds its number and count');
  assert.equal(round.onChair, false, 'a round’s label sits on a chair');
  for (const [n, c] of [['1A', '7 of 7'], ['1C', '0 of 6']] as const) {
    const long = place('long_banquet', 8, 'long_banquet_8', n, c);
    assert.notEqual(long.p.mode, 'stack', `a long table’s ${c} is stacked across its chairs`);
    assert.equal(long.onChair, false, `a long table’s ${c} sits on a chair`);
  }
  const serp = place('serpentine', 11, 'serpentine', '2', '11 of 11');
  assert.equal(serp.p.mode, 'below', 'a serpentine’s count sits on its own curve');
  assert.ok(serp.p.y >= serp.g.box.h / 2, 'a serpentine’s count is not past its curve');
  assert.equal(serp.onChair, false);
  // the editor reads it, with the drawn chairs turned with the table, and draws the count once — inside, or under
  const ed = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
  assert.match(ed, /farLook && chairsOn && !quietPiece\s*\? tableLabelPlace\(\{[^}]*seats: geo\.seats\.flatMap\(\(s0, i\) => \(removed\.has\(i\) \? \[\] : \[rot \? rotatePoint\(s0, rot\) : s0\]\)\),\s*chairPx: CHAIR_PX,\s*ribbon: showRibbon,/);
  assert.match(ed, /\{labelBelow \? null : farLook \? \(/, 'the table top draws the count as well as the line under the chairs');
  assert.match(ed, /quietPiece \|\| labelBelow \? null : \(/, 'the serpentine draws its count on its curve as well as under it');
  // a serpentine of many pieces: under the WHOLE curve — every piece's band and chairs — not under its lead piece alone
  assert.match(ed, /const members = serpUnit && serpUnit\.members\.length > 1 \? serpUnit\.members : \[t\];/);
  assert.match(ed, /for \(const p0 of \[\.\.\.\(mg\.outline \?\? \[\]\), \.\.\.mg\.seats\.map\(\(q\) => \(\{ x: q\.x, y: q\.y \+ CHAIR_PX \/ 2 \}\)\)\]\)/);
  assert.match(ed, /boxHalfH: curveUnder \? curveUnder\.y : geo\.box\.h \/ 2,/, 'the serpentine’s line goes under its lead piece only');
});

/* 🔍 A ROOM TOO WIDE TO READ OPENS ON THE STAGE (owner walkthrough, 21 Dec 2026: the Cale-Ice ballroom, about 43 × 15 m,
   opened as a thin strip on a 375 px phone — every table a quarter of readable). Ruling (8): "opens readable near the
   stage". A room that reads at half its tap across its width still opens on its width (the 4 Dec rule). */
test('9 · a room too wide to read opens at half-readable on the stage; a room that reads at its width keeps it', () => {
  const BALLROOM = {
    room: { w: 43, d: 15 },
    stageM: { x: 21.5, y: 2 },
    tables: [
      { type: 'round_10', x: 4, y: 5 },
      { type: 'round_10', x: 4, y: 11 },
      { type: 'serpentine', x: 15, y: 8 },
      { type: 'serpentine', x: 28, y: 8 },
      { type: 'round_10', x: 39, y: 5 },
      { type: 'round_10', x: 39, y: 11 },
    ] as T[],
  };
  const f = open(BALLROOM.room, BALLROOM.tables, BALLROOM.stageM);
  const fit = fitRoom(f.fit);
  const tapPpm = readablePpm(f.boxes.map((b) => b.shortM));
  const ppmOnScreen = f.ppm * f.v.zoom;
  assert.ok(f.v.zoom > fit.zoom * 1.05, `the ballroom opens at ${f.v.zoom.toFixed(2)}, Fit is ${fit.zoom.toFixed(2)}: still the strip`);
  assert.ok(ppmOnScreen >= tapPpm * 0.5 - 1e-6, `a table opens at ${(ppmOnScreen / tapPpm).toFixed(2)} of readable, under half`);
  // A tiny table (a sweetheart table of two) never pulls the opening in past half the room's width.
  const sweet = openRoom({
    ...f.fit,
    maxZoom: 24,
    ppm: f.ppm,
    tableShortSidesM: [...f.boxes.map((b) => b.shortM), 0.6],
    focus: { x: BALLROOM.stageM.x * f.ppm, y: BALLROOM.stageM.y * f.ppm },
    tables: f.boxes.map((b) => b.box),
  });
  const shownM = PHONE.cellW / (f.ppm * sweet.zoom);
  assert.ok(shownM >= BALLROOM.room.w * 0.5 * 0.94 - 1e-6, `the opening shows ${shownM.toFixed(1)} m of a ${BALLROOM.room.w} m room — under half`);
  // On the stage: its centre in the middle of the floor across.
  const s = at(f, { x: BALLROOM.stageM.x * f.ppm, y: BALLROOM.stageM.y * f.ppm });
  assert.ok(Math.abs(s.x - PHONE.cellW / 2) < 2, `the stage opens ${s.x.toFixed(0)} px across, not in the middle`);
  // Every row of tables, top to bottom, is still in view (only the far sides are a pan away).
  for (const b of f.boxes) {
    const top = at(f, { x: 0, y: b.box.minY }).y;
    const bottom = at(f, { x: 0, y: b.box.maxY }).y;
    assert.ok(top >= VIEW.top - 1 && bottom <= VIEW.bottom + 1, 'a row of tables opens out of view, top to bottom');
  }
  // The rooms that read at their width open exactly as before: the joins hall and the drawing's hall stay whole.
  for (const r of [open(JOINS.room, JOINS.tables, JOINS.stageM), open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM)]) {
    assert.ok(r.fit.room.width * r.v.zoom <= PHONE.cellW + 1e-6, 'a room that reads at its width opens closer than its width');
  }
});
