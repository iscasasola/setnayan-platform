/**
 * 🔒 lib/room-parts-stay-inside.ts — room parts stay inside the room and never overlap (controller ruling 10 Dec 2026,
 * seat plan part 3). A hall 20 × 10 m, read through the engine (`venueRoomsOf`), as the editor reads a real plan.
 *
 * What fails here if somebody breaks it:
 *   · a part dragged or resized through a wall or into a corner;
 *   · a part dragged or resized into another part, from any side, or THROUGH a thin one on a fast drag;
 *   · a part that stops dead instead of sliding along the edge it touches;
 *   · a round part stopped by its box's corners instead of its circle;
 *   · an old plan's part that already overlaps another getting stuck to it, or jumping off it;
 *   · a part bigger than the room that never settles;
 *   · two parts that only touch being called an overlap.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { venueRoomsOf, type ShapeM } from './seat-plan-engine/venue-parts';
import {
  centreOfShape,
  dragPartPct,
  movePartInside,
  obstaclesFromZones,
  partsOverlap,
  resizePartInside,
  resizePartPct,
  roomForCentre,
  type RoomPartObstacle,
} from './room-parts-stay-inside';

const HALL = venueRoomsOf({ venue_width_m: 20, venue_length_m: 10 });
/** The hall with a foyer 10 × 6 m docked under its bottom wall, in the middle (x 5–15 m). */
const WITH_FOYER = venueRoomsOf({
  venue_width_m: 20,
  venue_length_m: 10,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 130,
  cocktail_w: 50,
  cocktail_h: 60,
});

/** A box by its centre and size, metres. */
const box = (cx: number, cy: number, w: number, h: number): ShapeM => ({ kind: 'rect', x: cx - w / 2, y: cy - h / 2, w, h });
const circle = (cx: number, cy: number, r: number): ShapeM => ({ kind: 'circle', cx, cy, r });
/** The bar: 2 × 2 m in the middle of the hall (x 9–11, y 4–6). */
const BAR: RoomPartObstacle = { id: 'bar', shape: box(10, 5, 2, 2) };

const near = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} (±${tol})`);
const at = (s: ShapeM) => centreOfShape(s);
const sizeOf = (s: ShapeM) => (s.kind === 'circle' ? { w: 2 * s.r, l: 2 * s.r } : { w: s.w, l: s.h });

// ── Walls ───────────────────────────────────────────────────────────────────

test('a part dragged into each wall stops flush on it', () => {
  const stage = box(10, 5, 4, 2);
  const left = movePartInside(HALL, [], stage, { x: -3, y: 5 });
  near(at(left.shape).x, 2);
  assert.equal(left.stop, 'wall');
  near(at(movePartInside(HALL, [], stage, { x: 25, y: 5 }).shape).x, 18);
  near(at(movePartInside(HALL, [], stage, { x: 10, y: -4 }).shape).y, 1);
  near(at(movePartInside(HALL, [], stage, { x: 10, y: 14 }).shape).y, 9);
});

test('a part dragged into a corner sits in the corner', () => {
  const r = movePartInside(HALL, [], box(10, 5, 4, 2), { x: -5, y: -5 });
  near(at(r.shape).x, 2);
  near(at(r.shape).y, 1);
  assert.equal(r.stop, 'wall');
  const far = movePartInside(HALL, [], box(10, 5, 4, 2), { x: 40, y: 40 });
  near(at(far.shape).x, 18);
  near(at(far.shape).y, 9);
});

test('a part well inside goes exactly where the hand puts it', () => {
  const r = movePartInside(HALL, [BAR], box(4, 5, 2, 2), { x: 4.3, y: 2.7 });
  assert.deepEqual(at(r.shape), { x: 4.3, y: 2.7 });
  assert.equal(r.stop, null);
  assert.equal(r.partId, null);
});

test('a part crosses from the hall to the foyer whole, and is held by the foyer walls there', () => {
  const r = movePartInside(WITH_FOYER, [], box(10, 5, 2, 2), { x: 10, y: 13 });
  assert.deepEqual(at(r.shape), { x: 10, y: 13 });
  // Let go beside the narrower foyer (in no room): it goes to the nearer room, the foyer, and slides in.
  const beside = movePartInside(WITH_FOYER, [], box(10, 5, 2, 2), { x: 3, y: 14 });
  near(at(beside.shape).x, 6);
  near(at(beside.shape).y, 14);
  assert.equal(roomForCentre(WITH_FOYER, 3, 14), WITH_FOYER.second);
});

// ── Other parts ─────────────────────────────────────────────────────────────

test('a part dragged into another part stops at its edge, from each side', () => {
  const sides: Array<[string, { x: number; y: number }, { x: number; y: number }, 'x' | 'y', number]> = [
    ['left', { x: 4, y: 5 }, { x: 10, y: 5 }, 'x', 8],
    ['right', { x: 16, y: 5 }, { x: 10, y: 5 }, 'x', 12],
    ['top', { x: 10, y: 1 }, { x: 10, y: 5 }, 'y', 3],
    ['bottom', { x: 10, y: 9 }, { x: 10, y: 5 }, 'y', 7],
  ];
  for (const [side, from, to, axis, stopsAt] of sides) {
    const r = movePartInside(HALL, [BAR], box(from.x, from.y, 2, 2), to);
    near(at(r.shape)[axis], stopsAt);
    assert.equal(r.stop, 'part', side);
    assert.equal(r.partId, 'bar', side);
    assert.equal(partsOverlap(r.shape, BAR.shape), false, `${side}: it overlaps the bar`);
  }
});

test('a fast drag never passes THROUGH a thin part', () => {
  const divider: RoomPartObstacle = { id: 'sign', shape: box(10, 5, 0.2, 4) };
  const r = movePartInside(HALL, [divider], box(2, 5, 1, 1), { x: 18, y: 5 });
  near(at(r.shape).x, 9.4);
  assert.equal(r.partId, 'sign');
});

test('pushed into a part while moving along it, a part slides along the edge instead of stopping dead', () => {
  // Standing on the bar's top (its bottom edge on y 4, half over the bar), pushed right and a little down into it:
  // the push down is taken by the bar's top, the move right is kept.
  const r = movePartInside(HALL, [BAR], box(8.5, 3, 2, 2), { x: 10, y: 3.5 });
  near(at(r.shape).x, 10);
  near(at(r.shape).y, 3);
  assert.equal(r.stop, 'part');
  assert.equal(partsOverlap(r.shape, BAR.shape), false);
  // Coming at the bar's corner from the side, it stops beside it (touching its left face), never inside it.
  const side = movePartInside(HALL, [BAR], box(6, 3, 2, 2), { x: 10, y: 3.5 });
  near(at(side.shape).x, 8);
  assert.equal(partsOverlap(side.shape, BAR.shape), false);
});

test('two parts may touch: touching is not overlapping', () => {
  const touching = box(8, 5, 2, 2); // its right edge on the bar's left edge
  assert.equal(partsOverlap(touching, BAR.shape), false);
  const r = movePartInside(HALL, [BAR], box(4, 5, 2, 2), { x: 8, y: 5 });
  near(at(r.shape).x, 8);
  assert.equal(partsOverlap(box(8.01, 5, 2, 2), BAR.shape), true);
});

test('a round part is its circle, not its box: a part passes its corner', () => {
  const dance: RoomPartObstacle = { id: 'dance', shape: circle(10, 5, 2) };
  // A round standing table, head on: stops when the circles touch.
  const head = movePartInside(HALL, [dance], circle(2, 5, 0.5), { x: 10, y: 5 });
  near(at(head.shape).x, 7.5);
  // A 1 × 1 m box near the dance floor's top: at its height the circle is only ±1.43 m wide, so the box gets past
  // where the circle's bounding box would have stopped it (7.5).
  const glancing = movePartInside(HALL, [dance], box(3, 6.9, 1, 1), { x: 10, y: 6.9 });
  assert.ok(at(glancing.shape).x > 7.9, `stopped at the box's corner (${at(glancing.shape).x})`);
  assert.equal(partsOverlap(glancing.shape, dance.shape), false);
});

test('a part it cannot reach past stays touching, and every result overlaps nothing', () => {
  const others: RoomPartObstacle[] = [BAR, { id: 'buffet', shape: box(4, 8, 6, 2) }, { id: 'dance', shape: circle(15, 3, 2) }];
  const start = box(2, 2, 2, 2);
  for (const to of [{ x: 10, y: 5 }, { x: 15, y: 3 }, { x: 4, y: 8 }, { x: 19, y: 9 }, { x: -9, y: 30 }]) {
    const r = movePartInside(HALL, others, start, to);
    for (const o of others) assert.equal(partsOverlap(r.shape, o.shape), false, `to ${JSON.stringify(to)} overlaps ${o.id}`);
    const c = at(r.shape);
    assert.ok(c.x >= 1 - 1e-9 && c.x <= 19 + 1e-9 && c.y >= 1 - 1e-9 && c.y <= 9 + 1e-9, `outside the walls at ${JSON.stringify(c)}`);
  }
});

// ── Old plans: a part that already overlaps another ─────────────────────────

test('an old plan\'s part that overlaps another is never stuck to it and never jumps off it', () => {
  const stuck = box(9.5, 5, 2, 2); // half on the bar, saved before this rule
  assert.equal(partsOverlap(stuck, BAR.shape), true);
  const out = movePartInside(HALL, [BAR], stuck, { x: 4, y: 5 });
  assert.deepEqual(at(out.shape), { x: 4, y: 5 });
  const nudge = movePartInside(HALL, [BAR], stuck, { x: 9.4, y: 5.1 });
  near(at(nudge.shape).x, 9.4, 1e-9);
  near(at(nudge.shape).y, 5.1, 1e-9);
  // Once apart, the bar counts again.
  const back = movePartInside(HALL, [BAR], out.shape, { x: 10, y: 5 });
  near(at(back.shape).x, 8);
  // Still stopped by a part it did not overlap.
  const other: RoomPartObstacle = { id: 'cake', shape: box(5, 5, 1, 1) };
  near(at(movePartInside(HALL, [BAR, other], stuck, { x: 2, y: 5 }).shape).x, 6.5);
});

test('an old plan\'s part poking through a wall comes back inside on its next move', () => {
  const r = movePartInside(HALL, [], box(0.5, 5, 2, 2), { x: 0.6, y: 5 });
  near(at(r.shape).x, 1);
});

// ── Bigger than the room ────────────────────────────────────────────────────

test('a part bigger than the room settles centred on that side, never lost', () => {
  const r = movePartInside(HALL, [], box(10, 5, 25, 2), { x: 3, y: 7 });
  assert.deepEqual(at(r.shape), { x: 10, y: 7 });
  assert.ok(Number.isFinite(at(r.shape).x));
});

// ── Resize ──────────────────────────────────────────────────────────────────

test('a part grown against a wall stops at the wall and grows the other way (the ½ m counters)', () => {
  const booth = box(1, 5, 2, 1); // flush on the left wall
  const r = resizePartInside(HALL, [], booth, { w: 4, l: 1 });
  assert.deepEqual(sizeOf(r.shape), { w: 4, l: 1 });
  near(r.shape.kind === 'rect' ? r.shape.x : NaN, 0, 1e-9);
  assert.equal(r.stop, null);
});

test('a part resized past the room stops at the room\'s size', () => {
  const r = resizePartInside(HALL, [], box(10, 5, 2, 2), { w: 30, l: 14 });
  assert.deepEqual(sizeOf(r.shape), { w: 20, l: 10 });
  assert.equal(r.stop, 'wall');
  const round = resizePartInside(HALL, [], circle(10, 5, 2), { w: 30, l: 30 });
  near(sizeOf(round.shape).w, 10, 1e-9);
  assert.equal(round.stop, 'wall');
});

test('the corner grip stops at the wall (top-left held)', () => {
  const stage = box(14, 2, 4, 2); // x 12–16
  const r = resizePartInside(HALL, [], stage, { w: 10, l: 2 }, 'top-left');
  assert.equal(r.shape.kind === 'rect' && r.shape.x, 12);
  near(sizeOf(r.shape).w, 8, 1e-9);
  assert.equal(r.stop, 'wall');
});

test('a part resized into another stops at its edge, and still grows the other way', () => {
  const above = box(4, 2, 4, 2); // x 2–6, y 1–3: above the bar's level (y 4–6)
  const tall = box(4, 5, 4, 2); // x 2–6, y 4–6: level with the bar
  const corner = resizePartInside(HALL, [BAR], tall, { w: 10, l: 5 }, 'top-left');
  near(sizeOf(corner.shape).w, 7); // its right edge on the bar's left edge (9)
  near(sizeOf(corner.shape).l, 5, 1e-9); // nothing below: down is free
  assert.equal(partsOverlap(corner.shape, BAR.shape), false);
  // About its centre: x 5 ± w/2 reaches the bar at w 8.
  const centred = resizePartInside(HALL, [BAR], box(5, 5, 2, 2), { w: 12, l: 2 });
  near(sizeOf(centred.shape).w, 8);
  assert.equal(centred.stop, 'part');
  assert.equal(centred.partId, 'bar');
  // A part level with nothing grows freely past it.
  assert.deepEqual(sizeOf(resizePartInside(HALL, [BAR], above, { w: 14, l: 2 }, 'top-left').shape), { w: 14, l: 2 });
});

test('a round dance floor grows until it touches a part', () => {
  const r = resizePartInside(HALL, [BAR], circle(4, 5, 1), { w: 12, l: 12 });
  // Centred at x 4, it slides off the left wall as it grows past 8 m, and touches the bar (x 9) at 9 m across.
  near(sizeOf(r.shape).w, 9);
  assert.equal(r.stop, 'part');
  assert.equal(partsOverlap(r.shape, BAR.shape), false);
});

test('shrinking is never refused, even an old part bigger than the room', () => {
  const r = resizePartInside(HALL, [BAR], box(10, 5, 25, 2), { w: 22, l: 2 });
  near(sizeOf(r.shape).w, 22, 1e-9);
  const s = resizePartInside(HALL, [BAR], box(4, 5, 4, 2), { w: 1, l: 1 });
  assert.deepEqual(sizeOf(s.shape), { w: 1, l: 1 });
});

// ── From the editor's zones ─────────────────────────────────────────────────

test('the editor\'s zones become the other parts, in metres, without the moving one, the foyer or a door front', () => {
  const ppm = 10;
  const parts = obstaclesFromZones(
    [
      { id: 'stage', x: 100, y: 20, w: 80, h: 30, sweetheartExempt: true },
      { id: 'dance', x: 100, y: 50, w: 60, h: 40, round: true },
      { id: 'cocktail', x: 100, y: 130, w: 200, h: 60 },
      { id: 'door_front-d1', x: 10, y: 50, w: 22, h: 30 },
      { id: 'booth0', x: 20, y: 80, w: 20, h: 10 },
    ],
    ppm,
    'booth0',
  );
  assert.deepEqual(
    parts.map((p) => p.id),
    ['stage', 'dance'],
  );
  assert.deepEqual(parts[0]!.shape, { kind: 'rect', x: 6, y: 0.5, w: 8, h: 3 });
  assert.deepEqual(parts[1]!.shape, { kind: 'circle', cx: 10, cy: 5, r: 2 });
  assert.deepEqual(obstaclesFromZones([{ id: 'stage', x: 1, y: 1, w: 1, h: 1 }], 0, 'x'), []);
});

// ── In the editor's units (percent of the hall canvas) ──────────────────────

/** The editor's zones for the 20 × 10 m hall drawn at 10 px a metre: a stage 8 × 3 m at the top, a bar 2 × 2 m. */
const PPM = 10;
const ZONES = [
  { id: 'stage', x: 100, y: 20, w: 80, h: 30, sweetheartExempt: true },
  { id: 'booth0', x: 100, y: 50, w: 20, h: 20 },
];

test('a drag in percent: walls and parts hold it, and it says why it stopped', () => {
  // The bar dragged straight up into the stage: it stops on the stage's bottom edge (3.5 m + its own 1 m = 4.5 m → 45 %).
  const up = dragPartPct(HALL, ZONES, PPM, 'booth0', { x: 50, y: 0 })!;
  near(up.x, 50, 1e-6);
  near(up.y, 45, 1e-3);
  assert.equal(up.stop, 'part');
  assert.equal(up.partId, 'stage');
  // Dragged off the right wall: flush on it (x 19 m → 95 %).
  const right = dragPartPct(HALL, ZONES, PPM, 'booth0', { x: 130, y: 50 })!;
  near(right.x, 95, 1e-6);
  assert.equal(right.stop, 'wall');
  // A free move is exact.
  const free = dragPartPct(HALL, ZONES, PPM, 'booth0', { x: 20, y: 70 })!;
  assert.deepEqual({ x: free.x, y: free.y, stop: free.stop }, { x: 20, y: 70, stop: null });
});

test('a drag in percent has nothing to say on a free board or for a part with no floor', () => {
  // No room size: no walls (the editor never asks on a free board; `venueScaled` is false there).
  const FREE = { hall: { x: 0, y: 0, w: 0, h: 0 }, second: null, box: { w: 0, d: 0 } };
  assert.equal(dragPartPct(FREE, ZONES, PPM, 'booth0', { x: 0, y: 0 }), null);
  assert.equal(dragPartPct(HALL, ZONES, 0, 'booth0', { x: 0, y: 0 }), null);
  assert.equal(dragPartPct(HALL, ZONES, PPM, 'sign-unsized', { x: 0, y: 0 }), null);
  assert.equal(dragPartPct(HALL, [...ZONES, { id: 'cocktail', x: 100, y: 130, w: 200, h: 60 }], PPM, 'cocktail', { x: 0, y: 0 }), null);
});

test('a resize in percent: the stage held by its top-left corner stops at the bar; centred it stops at the wall', () => {
  // The stage (x 6–14, y 0.5–3.5) grows down from its top-left corner: the bar's top is at y 4, so 3.5 m long.
  const down = resizePartPct(HALL, ZONES, PPM, 'stage', { w: 8, l: 9 }, 'top-left')!;
  near(down.l, 3.5, 1e-3);
  assert.equal(down.stop, 'part');
  assert.equal(down.partId, 'booth0');
  near(down.y, ((0.5 + 3.5 / 2) / 10) * 100, 1e-2);
  // The bar grown about its middle to 30 m across stops at the room's 20 m.
  const wide = resizePartPct(HALL, ZONES, PPM, 'booth0', { w: 30, l: 2 })!;
  near(wide.w, 20, 1e-9);
  assert.equal(wide.stop, 'wall');
  assert.equal(resizePartPct(HALL, ZONES, PPM, 'nothing', { w: 1, l: 1 }), null);
});
