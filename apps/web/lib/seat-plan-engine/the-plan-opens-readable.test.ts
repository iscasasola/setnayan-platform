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
import {
  CHAIR_M,
  CHAIR_BOX_M,
  CHAIR_MIN_PX,
  CHAIR_PX,
  READABLE_PX,
  TABLE_COUNT_M,
  TABLE_FOOTPRINT_M,
  TABLE_NUMBER_M,
  chairsShowAt,
  fitRoom,
  openRoom,
  readablePpm,
  tableGeometry,
} from '@/lib/seat-plan-engine';

// ── The Guests › Seats floor at 375 × 812, as measured on the lab ────────────────────────────────────────────────────
const PHONE = { cellW: 375, cellH: 453, stickTop: 104, thumbBottom: 226 };

type T = { type: 'round_10' | 'long_banquet_8' | 'serpentine'; x: number; y: number };
/** The drawing's sample room: 20 × 30 m, the stage at the top wall, twelve round tables of 10 in rows below it. */
const SAMPLE = {
  room: { w: 20, d: 30 },
  stageM: { x: 10, y: 2.7 },
  tables: Array.from({ length: 12 }, (_, i): T => ({ type: 'round_10', x: 3.5 + (i % 4) * 4.3, y: 9 + Math.floor(i / 4) * 5 })),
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
/** Where a point of the room (metres) lands on the screen, in the cell's pixels. */
const onScreen = (f: ReturnType<typeof open>, m: { x: number; y: number }) => ({
  x: f.fit.room.left + f.v.x + f.v.zoom * m.x * f.ppm,
  y: f.fit.room.top + f.v.y + f.v.zoom * m.y * f.ppm,
});

test('1 · the opening scale makes the smallest table readable on a 375 screen, and is never smaller than Fit', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  const fit = fitRoom(f.fit);
  const ppmOnScreen = f.ppm * f.v.zoom;
  assert.equal(f.v.fitted, false, 'a 20 × 30 m hall on a phone opened fitted — the tables are specks again');
  assert.ok(f.v.zoom >= fit.zoom, 'the opening view is farther out than Fit');
  // the number and the count, drawn in metres as the drawing draws them, at the drawing's frame sizes
  assert.ok(TABLE_NUMBER_M * ppmOnScreen >= READABLE_PX.number - 1e-6, `the table number opens at ${(TABLE_NUMBER_M * ppmOnScreen).toFixed(1)} px`);
  assert.ok(TABLE_COUNT_M * ppmOnScreen >= READABLE_PX.count - 1e-6, `the "6 of 10" opens at ${(TABLE_COUNT_M * ppmOnScreen).toFixed(1)} px`);
  for (const b of f.boxes) assert.ok(b.shortM * ppmOnScreen >= READABLE_PX.table - 1e-6, `a table opens ${(b.shortM * ppmOnScreen).toFixed(1)} px across — under the 44 px tap`);
  // never zoomed in past readable: exactly the readable scale
  assert.ok(Math.abs(ppmOnScreen - readablePpm(f.boxes.map((b) => b.shortM))) < 1e-6, 'the plan opens closer than readable');
  // the readable minimum is the drawing's: its count reads at the type scale's floor
  assert.deepEqual([READABLE_PX.table, READABLE_PX.number, READABLE_PX.count, TABLE_NUMBER_M, TABLE_COUNT_M], [44, 13, 9, 0.62, 0.42]);
  // a long table needs more pixels a metre than a round one: the smallest table decides
  assert.ok(readablePpm([1.5]) > readablePpm([2.8]), 'the smallest table no longer sets the scale');
});

test('2 · it centres near the stage when there is one, and on the tables when there isn’t', () => {
  const f = open(SAMPLE.room, SAMPLE.tables, SAMPLE.stageM);
  const viewTop = PHONE.stickTop;
  const viewBottom = PHONE.cellH - PHONE.thumbBottom;
  // near the stage: halfway from it to the nearest table — the stage's front edge and the front row are both in view
  const nearest = SAMPLE.tables.reduce((a, t) => (Math.hypot(t.x - SAMPLE.stageM.x, t.y - SAMPLE.stageM.y) < Math.hypot(a.x - SAMPLE.stageM.x, a.y - SAMPLE.stageM.y) ? t : a));
  const near = onScreen(f, { x: (SAMPLE.stageM.x + nearest.x) / 2, y: (SAMPLE.stageM.y + nearest.y) / 2 });
  assert.ok(Math.abs(near.x - PHONE.cellW / 2) < 1, 'the view is not centred near the stage, across');
  const stageFront = onScreen(f, { x: SAMPLE.stageM.x, y: SAMPLE.stageM.y + 1.5 });
  const frontRow = onScreen(f, { x: nearest.x, y: nearest.y - TABLE_FOOTPRINT_M.round_10 / 2 }); // its edge nearest the stage
  assert.ok(stageFront.y > viewTop && stageFront.y < viewBottom, 'the stage is not in view');
  assert.ok(frontRow.y > viewTop && frontRow.y < viewBottom, 'the row nearest the stage is not in view');
  // kept on the room: no more floor beyond the stage's wall than a 16 px margin
  const wall = onScreen(f, { x: 0, y: 0 });
  assert.ok(wall.y <= PHONE.stickTop + 16 + 1e-6, 'the view runs off the room past the stage’s wall');
  // with no stage, the tables' middle: a cluster in the lower right is centred
  const cluster: T[] = [
    { type: 'round_10', x: 15, y: 22 },
    { type: 'round_10', x: 15, y: 26 },
  ];
  const g = open(SAMPLE.room, cluster, null);
  const mid = onScreen(g, { x: 15, y: 24 });
  const view = { x: PHONE.cellW / 2, y: (PHONE.cellH - PHONE.thumbBottom + PHONE.stickTop) / 2 };
  const roomEdge = onScreen(g, { x: SAMPLE.room.w, y: SAMPLE.room.d });
  // centred on them, unless that would run off the room's far walls (then the walls hold it)
  assert.ok(Math.abs(mid.x - view.x) < 1 || Math.abs(roomEdge.x - (PHONE.cellW - 16 / 1)) < 16 + 1e-6, 'the tables are not across the middle');
  assert.ok(Math.abs(mid.y - view.y) < 1 || roomEdge.y <= PHONE.cellH - PHONE.thumbBottom + 16 + 1e-6, 'the tables are not down the middle');
  assert.ok(mid.x > 0 && mid.x < PHONE.cellW && mid.y > PHONE.stickTop && mid.y < PHONE.cellH - PHONE.thumbBottom, 'the tables are not in view');
});

test('3 · a room that fits readably opens fitted; an empty room shows the whole room', () => {
  // a small room (6 × 4 m, one round table) on a phone: the whole room is already readable in the 123 px band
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
  const at = chairsShowAt(f.boxes.map((b) => b.scale));
  const fit = fitRoom(f.fit);
  assert.ok(f.v.zoom >= at, 'the plan opens on pucks');
  assert.ok(fit.zoom >= at, 'Fit at 375 shows pucks, not tables with chairs');
  // the threshold is a chair's seat on screen: one CSS pixel (at Fit in the 123 px band a seat is ~1.4 px)
  assert.equal(CHAIR_MIN_PX, 1);
  const seatAtFit = CHAIR_PX * (CHAIR_M.seatW / CHAIR_BOX_M) * f.boxes[0]!.scale * fit.zoom;
  assert.ok(seatAtFit >= CHAIR_MIN_PX, `a chair at Fit is ${seatAtFit.toFixed(2)} px`);
  // the serpentine and the joined set (#8729's room) keep their chairs at the opening scale and at Fit too
  const joins = open(SAMPLE.room, [...SAMPLE.tables, { type: 'serpentine', x: 4, y: 24 }, { type: 'long_banquet_8', x: 14, y: 24 }], SAMPLE.stageM);
  assert.ok(fitRoom(joins.fit).zoom >= chairsShowAt(joins.boxes.map((b) => b.scale)), 'a serpentine or a long table is a puck at Fit');
  // and pucks come only when a chair would be a speck: a 60 m field on a phone
  const field = frame({ w: 60, d: 90 }, SAMPLE.tables);
  assert.ok(fitRoom(field.fit).zoom < chairsShowAt(field.boxes.map((b) => b.scale)), 'a speck-sized chair is still drawn');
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
