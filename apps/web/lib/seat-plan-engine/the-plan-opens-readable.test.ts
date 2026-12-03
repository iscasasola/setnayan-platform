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
import { CHAIR_M, CHAIR_BOX_M, CHAIR_PX, TABLE_FOOTPRINT_M, fitRoom, tableGeometry } from '@/lib/seat-plan-engine';
import { CHAIR_MIN_PX, READABLE_PX, TABLE_COUNT_M, TABLE_NUMBER_M, chairsShowAt, openRoom, readablePpm } from '@/lib/seat-plan-engine/open-room';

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
    const s = (TABLE_FOOTPRINT_M[t.type] * ppm) / g.box.w;
    const cx = t.x * ppm;
    const cy = t.y * ppm;
    return { box: { minX: cx - (g.box.w * s) / 2, maxX: cx + (g.box.w * s) / 2, minY: cy - (g.box.h * s) / 2, maxY: cy + (g.box.h * s) / 2 }, shortM: (TABLE_FOOTPRINT_M[t.type] * Math.min(g.box.w, g.box.h)) / g.box.w, scale: s };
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

test('1 · the opening scale: the room’s width, never smaller than Fit; only a very wide room opens closer, at a 44 px tap', () => {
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
  // a 40 m hall is too wide for its tables at its width: it opens closer, readable, never past twice its width
  const wide = open({ w: 40, d: 20 }, [{ type: 'round_10', x: 6, y: 6 }, { type: 'round_10', x: 34, y: 14 }], { x: 20, y: 2 });
  const widePpm = wide.ppm * wide.v.zoom;
  assert.equal(wide.v.fitted, false);
  assert.ok(widePpm * 2.8 >= READABLE_PX.table - 1e-6, 'a wide room’s tables open under the 44 px tap');
  const widthFitPpm = (PHONE.cellW * 0.94) / 40;
  assert.ok(widePpm <= widthFitPpm * 2 + 1e-6, 'a wide room opens past twice its width fit');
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
  // a very wide hall opens closer than its tables' depth: its stage wall still opens at the top, the stage across the middle
  const wide = open({ w: 40, d: 30 }, [{ type: 'round_10', x: 6, y: 8 }, { type: 'round_10', x: 34, y: 26 }], { x: 20, y: 2 });
  assert.equal(wide.v.fitted, false);
  const wideWall = at(wide, { x: 0, y: 0 });
  assert.ok(wideWall.y >= VIEW.top - 1e-6 && wideWall.y <= VIEW.top + 16 + 1e-6, `a wide hall’s stage wall opens at ${wideWall.y.toFixed(1)} px`);
  assert.ok(Math.abs(at(wide, { x: 20 * wide.ppm, y: 0 }).x - PHONE.cellW / 2) < 2, 'a wide hall’s stage is not across the middle');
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
  const ed = stripComments(readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));
  assert.match(ed, /const trayHere = !stepsOn \|\| seatStep === 'people';\s*const seatTray =\s*roomOnly && isPhone && trayHere && comingUnseated\.length > 0 \? \(/, 'the To-seat dock shows on the Room or Tables step');
  // the steps strip stands under the pinned row, so the floor reads no pinned row over its top
  assert.match(ed, /style=\{stepsOn \? \(\{ \['--gs-stick-h' as string\]: '0px' \} as React\.CSSProperties\) : undefined\}/, 'the floor reads the pinned row twice again');
  // one line under the plan: the rings' key only while the tables are rings
  assert.match(ed, /\{chairsOn \? null : \(\s*<>\s*<span className="inline-flex items-center gap-1"><i aria-hidden className="h-2\.5 w-2\.5 rounded-full border-2 border-success-600" \/>Full<\/span>/);
  assert.match(ed, /data-seat-legend="" className="pointer-events-none flex flex-nowrap/, 'the legend wraps to a second row again');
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
  assert.match(ed, /<div ref=\{worldRef\} className="absolute inset-0 will-change-transform" style=\{\{ transformOrigin: '0 0' \}\}>/, 'the world layer animates the opening');
  // chairs: the measured rule, one picture per table until the names print
  assert.match(ed, /const CHAIRS_AT = chairsShowAt\(tableScalesAt1\);/, 'the chairs are not shown by the measured rule');
  assert.match(ed, /const nc = nd \|\| z >= CHAIRS_AT;/);
  assert.doesNotMatch(ed, /\{detail\s*\?\s*geo\.seats\.map[\s\S]{0,40}\/\* chairs — only at detail zoom/, 'chairs only at the names zoom again');
  assert.match(ed, /\{chairsOn && !detail \? \(\s*<svg\s*aria-hidden\s*data-plan-chairs=\{t\.table_id\}/, 'the far chairs are not one picture per table');
  assert.match(ed, /width: chairsOn \? geo\.box\.w : geo\.hub\.w \+ 12,/, 'a table with chairs is not drawn at its real footprint');
  assert.match(ed, /fontSize: chairsOn \? Math\.round\(TABLE_NUMBER_M \* pxPerM\)/, 'the number is not the drawing’s size on a drawn table');
  assert.match(ed, /fontSize: chairsOn \? Math\.round\(TABLE_COUNT_M \* pxPerM\)/, 'the count is not the drawing’s size on a drawn table');
});
