/**
 * 🏛 U12 · THE SUPPLIER'S SEAT PLAN DRAWS THE VENUE PARTS AND THE FOYER (8 Dec 2026).
 *
 * The drawing `seat_plan_venue_parts_2026-12-05` adds six parts to the couple's plan — hall sections, doors, standing
 * tables, a round / raised dance floor, tunnels and the truss — and the couple's 2D plan, the 3D room, the guest's map
 * and the A3 print draw them. The supplier's read-only seat plan drew none: one Entrance and one Service pill, a
 * rectangle where the couple drew a round raised floor, and a map framed on the hall alone, so the foyer below it (and
 * every booth there) fell off the map.
 *
 *   1 · the frame holds the hall AND the foyer, and every booth's footprint — a foyer booth is on the map, never clipped;
 *   2 · every saved door is drawn on its wall (the hall's and the foyer's), and the old Entrance / Service are not
 *       drawn a second time over them;
 *   3 · the tunnel runs from its door into the foyer; the standing pieces are drawn at their kind's size; the truss is
 *       a frame; each section has its name and each divider its line;
 *   4 · the dance floor is round across its shorter side and says its height when raised;
 *   5 · each booth's footprint is its own size and shape;
 *   6 · an older read (none of the new fields) draws exactly as before: no part, a flat rectangle, the pin alone;
 *   7 · the parts come through the A3's and the 3D room's own reader (`savedVenueParts`), and the frame and the doors
 *       through the supplier foyer's (`lib/supplier-cocktail-room.ts`) — never a second shape;
 *   9 · every door is drawn over the other suppliers' booth pins (the hosts' plan keeps its doors on top), under only
 *       this supplier's own pin;
 *  10 · the dance floor's words fit the floor as drawn — "Dance" on a phone's small floor, the name and its height once
 *       it has room — as the hosts' plan words it;
 *  11 · the tunnel has a rib every metre and says its size, as the hosts' plan draws it;
 *  12 · near a side a pin's name hangs inward, so the map's edge never cuts it;
 *  13 · a table a free board left past the walls is inside the frame, and the poster draws it there;
 *  14 · a plan that saved parts but never a door / tunnel list draws its old Walk-through as a tunnel and its old doors
 *       at their own widths (the hosts' readers' own fields); an older read without them draws a door at the standard
 *       width, as before.
 *
 * The fixture is the Cale-Ice plan as `get_vendor_seat_plan` (20271381303764) sends it: the Quezon Ballroom 42.93 ×
 * 14.7 m, a 43 × 7 m foyer below its front wall, twelve doors, one tunnel, eleven standing tables, one truss, three
 * sections and a round dance floor raised 0.3 m.
 *
 * SABOTAGE (each proved red once): frame without the booths and parts (drop `points` from `cocktailFrameOf`) → 1 RED ·
 * frame on the hall alone (no cocktail room either) → 1, 8 RED · keep the legacy doors in `supplierPlanOf` when the
 * list is saved → 2 RED · drop the tunnel's `tunnelRect` → 3 RED · draw the dance floor as its box (no `acrossM`) →
 * 4 RED · read footprints for an older read too (drop the `shape === undefined` skip) → 6 RED · drop the door chip's
 * `z-[5]` → 9 RED · drop the dance floor's `[container-type:size]` → 10 RED · drop the tunnel's ribs → 11 RED · drop
 * `pinNameHang` → 12 RED · drop `tableReachOf` from the frame's points → 13 RED · send `entrance_kind: 'door'` again →
 * 14 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_ROOM_M, planAspect, planFootprintM, planRoomM } from '@/lib/seat-plan-engine';
import { stripComments } from '@/lib/strip-comments';
import { frameLeft, frameTop } from '@/lib/supplier-cocktail-room';
import { supplierMapOf, supplierPlanOf, type Plan, type PlanObject } from '@/lib/supplier-seat-plan';

(globalThis as unknown as { React: unknown }).React = React;
{
  /* The page's shell reads a CSS module: in this test it is its class names. */
  const Mod = require('node:module');
  Mod._extensions['.css'] = (m: { exports: unknown }) => {
    m.exports = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : String(k)) });
  };
}
const { SeatPlanBody } = require('../app/vendor-dashboard/clients/[eventId]/seat-plan/seat-plan-body') as typeof import('../app/vendor-dashboard/clients/[eventId]/seat-plan/seat-plan-body');

const near = (a: number, b: number, msg: string, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} ≠ ${b}`);

const W = 42.93;
const D = 14.7;

const booth = (over: Partial<PlanObject> & Pick<PlanObject, 'object_id' | 'label' | 'x' | 'y'>): PlanObject => ({
  zone: 'reception',
  object_type: 'custom',
  is_mine: false,
  vendor_name: null,
  shape: 'rect',
  width_m: 3,
  length_m: 1,
  ...over,
});

/** Cale-Ice, as the new `get_vendor_seat_plan` sends it (layout only — no guest is named anywhere). */
const CALE_ICE: Plan = {
  published_at: '2026-12-06T00:00:00Z',
  venue: { width_m: W, length_m: D },
  stage: { x: 47.922, y: 16.667, w: 17.004, h: 25.17 },
  dance: { x: 48.917, y: 52.041, w: 12.812, h: 37.415, shape: 'round', raised: true, height_m: 0.3 },
  entrance: { x: 92, y: 100 },
  service_entrance: { x: 12.6, y: 0 },
  cocktail: { label: 'Foyer', x: 62.21, y: 123.81, w: 100.163, h: 47.619, venue: { width_m: 43, length_m: 7 }, window: null },
  dietary_included: false,
  tables: [
    { table_id: 't1', label: 'Table 1', table_type: 'round_10', capacity: 10, x: 20, y: 40, rotation_deg: 0, sort_order: 1, seated: 8, meal_counts: null },
  ],
  objects: [
    booth({ object_id: 'cake', label: 'Cake', x: 60.68, y: 17.347, shape: 'round', width_m: 1.5, length_m: 1.5 }),
    booth({ object_id: 'poco', label: 'Poco', zone: 'cocktail', x: 28.541, y: 145.432, width_m: 3, length_m: 0.5, is_mine: true }),
    booth({ object_id: 'reg', label: 'Registration Table', zone: 'cocktail', x: 103.986, y: 106.049, width_m: 6.5, length_m: 1 }),
  ],
  doors: [
    { at: 92.0, id: 'q1-door-b', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 52.3, id: 'q2-door-b', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 16.2, id: 'q3-door', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 24.6, id: 'q3-door-b', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 44.2, id: 'q2-door-a', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 83.5, id: 'q1-door-a', kind: 'main', room: 'hall', wall: 'bottom', width_m: 2 },
    { at: 12.6, id: 'q3-service', kind: 'service', room: 'hall', wall: 'top', width_m: 3.5 },
    { at: 46.9, id: 'q2-service', kind: 'service', room: 'hall', wall: 'top', width_m: 3.5 },
    { at: 82.3, id: 'q1-service', kind: 'service', room: 'hall', wall: 'top', width_m: 3.5 },
    { at: 60.1, id: 'foyer-left', kind: 'main', room: 'second', wall: 'left', width_m: 3.5 },
    { at: 48.1, id: 'foyer-front-a', kind: 'main', room: 'second', wall: 'bottom', width_m: 2.5 },
    { at: 61.4, id: 'foyer-front-b', kind: 'main', room: 'second', wall: 'bottom', width_m: 2.5 },
  ],
  tunnels: [{ id: 'foyer-tunnel', side: 'out', door_id: 'q1-door-b', width_m: 3.5, length_m: 4.5 }],
  hall_sections: {
    names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
    dividers: [
      { at: 30.6, id: 'div-q3-q2', open: true },
      { at: 68.7, id: 'div-q2-q1', open: true },
    ],
  },
  standing: [
    { x: 20.823, y: 130.0, id: 'foyer-standing-1' },
    { x: 24.003, y: 121.111, id: 'foyer-standing-2' },
    { x: 27.014, y: 131.235, id: 'foyer-standing-3' },
    { x: 30.577, y: 121.358, id: 'foyer-standing-4' },
    { x: 34.012, y: 131.235, id: 'foyer-standing-5' },
    { x: 37.362, y: 121.481, id: 'foyer-standing-6' },
    { x: 41.391, y: 130.0, id: 'foyer-standing-7' },
    { x: 73.113, y: 118.025, id: 'foyer-standing-8' },
    { x: 81.255, y: 118.272, id: 'foyer-standing-9' },
    { x: 77.184, y: 127.901, id: 'foyer-standing-10' },
    { x: 83.545, y: 127.531, id: 'foyer-standing-11' },
  ],
  trusses: [{ x: 48.897, y: 52.222, id: 'truss-vip', from: 'stylist', width_m: 15.5, length_m: 13.0 }],
};

/** The supplier's page, rendered for a plan. */
const draw = (plan: Plan) => renderToStaticMarkup(React.createElement(SeatPlanBody, { eventId: 'e', eventName: 'Cale-Ice', plan }));
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

/** The same plan as an older read: none of the fields 20271381303764 adds. */
function olderRead(p: Plan): Plan {
  const old: Plan = {
    ...p,
    dance: p.dance ? { x: p.dance.x, y: p.dance.y, w: p.dance.w, h: p.dance.h } : null,
    objects: p.objects.map((o) => {
      const c = { ...o };
      delete c.shape;
      delete c.width_m;
      delete c.length_m;
      return c;
    }),
  };
  delete old.doors;
  delete old.tunnels;
  delete old.hall_sections;
  delete old.standing;
  delete old.trusses;
  return old;
}

test('1 · the frame is the hall AND the foyer — a foyer booth and its footprint are on the map', () => {
  const { frame: f, booths } = supplierMapOf(CALE_ICE);
  const foyerBottom = CALE_ICE.cocktail!.y + CALE_ICE.cocktail!.h / 2;
  const foyerRight = CALE_ICE.cocktail!.x + CALE_ICE.cocktail!.w / 2;
  assert.ok(f.maxY >= foyerBottom - 1e-9, `the foyer's bottom (${foyerBottom}) is below the frame (${f.maxY})`);
  assert.ok(f.maxX >= foyerRight - 1e-9, `the foyer's right side (${foyerRight}) is outside the frame (${f.maxX})`);
  near(f.minX, 0, 'the hall\'s left wall is the frame\'s');
  near(f.minY, 0, 'the hall\'s back wall is the frame\'s');
  // Every booth — its centre and the whole of its footprint — lands on the map (0–100 % of the frame).
  for (const o of CALE_ICE.objects) {
    const fp = booths[o.object_id]!;
    for (const [x, y] of [[o.x - fp.w / 2, o.y - fp.h / 2], [o.x + fp.w / 2, o.y + fp.h / 2]] as const) {
      const l = frameLeft(f, x);
      const t = frameTop(f, y);
      assert.ok(l >= -1e-9 && l <= 100 + 1e-9 && t >= -1e-9 && t <= 100 + 1e-9, `${o.label} is clipped: ${l} %, ${t} %`);
    }
  }
  // Poco (y 145 % of the hall) sat at 145 % of the old hall-only map — off it. It is now inside the bottom tenth.
  const top = frameTop(f, 145.432);
  assert.ok(top > 90 && top < 100, `Poco is drawn at ${top} % of the map`);
  // A booth left OUTSIDE both rooms (the couple made the foyer smaller after it was placed) is still drawn whole.
  const lost = booth({ object_id: 'lost', label: 'Photo wall', zone: 'cocktail', x: 4, y: 155, width_m: 2, length_m: 1 });
  const g = supplierMapOf({ ...CALE_ICE, objects: [...CALE_ICE.objects, lost] });
  const lostFp = g.booths.lost!;
  for (const [x, y] of [[lost.x - lostFp.w / 2, lost.y - lostFp.h / 2], [lost.x + lostFp.w / 2, lost.y + lostFp.h / 2]] as const) {
    const l = frameLeft(g.frame, x);
    const t = frameTop(g.frame, y);
    assert.ok(l >= -1e-9 && l <= 100 + 1e-9 && t >= -1e-9 && t <= 100 + 1e-9, `a booth outside both rooms is clipped: ${l} %, ${t} %`);
  }
  // The frame's shape is the engine's room grown by the same ratio, so the hall inside it keeps its true shape.
  near(f.aspect, planAspect({ widthM: W, depthM: D }) * ((f.maxX - f.minX) / (f.maxY - f.minY)), 'the frame is not the room\'s shape');
});

test('2 · every saved door is drawn on its wall, and the old Entrance / Service are not drawn again over them', () => {
  const { parts } = supplierMapOf(CALE_ICE);
  assert.ok(parts, 'a plan that saved its parts drew none');
  assert.equal(parts.doors.length, 12, 'not every saved door is drawn');
  assert.deepEqual(
    parts.doors.map((d) => d.id).sort(),
    (CALE_ICE.doors as Array<{ id: string }>).map((d) => d.id).sort(),
  );
  const q1 = parts.doors.find((d) => d.id === 'q1-door-b')!;
  near(q1.x, 92, 'q1-door-b along the front wall');
  near(q1.y, 100, 'q1-door-b on the front wall');
  assert.ok(q1.horizontal);
  near(q1.span, (2 / W) * 100, 'a 2 m door is drawn 2 m wide');
  assert.equal(parts.doors.filter((d) => d.kind === 'service').length, 3, 'the three service doors');
  // The foyer's own doors stand on the foyer's walls (below the hall): its left wall and its front wall.
  const foyerLeft = parts.doors.find((d) => d.id === 'foyer-left')!;
  assert.equal(foyerLeft.room, 'second');
  near(foyerLeft.x, CALE_ICE.cocktail!.x - CALE_ICE.cocktail!.w / 2, 'the foyer\'s left door on its left wall', 1e-6);
  assert.ok(foyerLeft.y > 100, 'the foyer\'s left door is drawn in the hall');
  const front = parts.doors.find((d) => d.id === 'foyer-front-a')!;
  near(front.y, CALE_ICE.cocktail!.y + CALE_ICE.cocktail!.h / 2, 'the foyer\'s front door on its front wall', 1e-6);
  // The engine's poster draws no second Entrance / Service line (the A3 prints its old Entrance only with no parts).
  assert.deepEqual(supplierPlanOf(CALE_ICE).doors, [], 'the old Entrance / Service are drawn over the saved doors');
});

test('3 · the tunnel runs into the foyer; the pieces, the truss, the sections and the dividers are drawn', () => {
  const { parts } = supplierMapOf(CALE_ICE);
  assert.ok(parts);
  assert.equal(parts.tunnels.length, 1, 'the tunnel is not drawn');
  const t = parts.tunnels[0]!;
  assert.equal(t.along, 'y', 'a tunnel from the front wall is walked down the page');
  // Out of q1-door-b (front wall, 92 %), 3.5 m wide, 4.5 m long, into the foyer below the hall.
  near(t.x + t.w / 2, 92, 'the tunnel leaves its door');
  near(t.w, (3.5 / W) * 100, 'the tunnel is 3.5 m wide');
  near(t.y, 100, 'the tunnel starts at the front wall');
  near(t.h, (4.5 / D) * 100, 'the tunnel is 4.5 m long');
  assert.equal(parts.pieces.length, 11, 'not every standing table is drawn');
  for (const pc of parts.pieces) {
    assert.equal(pc.kind, 'standing');
    assert.equal(pc.shape, 'round');
    near(pc.w, (0.8 / W) * 100, `${pc.id} is not 0.8 m across`);
    assert.ok(pc.y > 100, `${pc.id} stands in the foyer`);
  }
  assert.equal(parts.trusses.length, 1, 'the truss is not drawn');
  const tr = parts.trusses[0]!;
  near(tr.w, (15.5 / W) * 100, 'the truss is 15.5 m wide');
  near(tr.h, (13 / D) * 100, 'the truss is 13 m long');
  near(tr.x + tr.w / 2, 48.897, 'the truss is centred where it hangs');
  assert.deepEqual(
    parts.sections.map((s) => s.name),
    ['Quezon 3', 'Quezon 2', 'Quezon 1'],
  );
  assert.deepEqual(
    parts.dividers.map((d) => [d.at, d.open]),
    [
      [30.6, true],
      [68.7, true],
    ],
  );
});

test('4 · the round dance floor is a circle across its shorter side, and the raised one says its height', () => {
  const { dance } = supplierMapOf(CALE_ICE);
  assert.ok(dance);
  assert.equal(dance.round, true);
  assert.equal(dance.raiseM, 0.3);
  const acrossM = Math.min((12.812 / 100) * W, (37.415 / 100) * D);
  near(dance.w, (acrossM / W) * 100, 'the round floor is not its across');
  near(dance.h, (acrossM / D) * 100, 'the round floor is not its across');
  near(dance.x + dance.w / 2, 48.917, 'the round floor is not centred');
  // A rectangle stays its own box; a flat floor says no height.
  const rect = supplierMapOf({ ...CALE_ICE, dance: { ...CALE_ICE.dance!, shape: 'rect', raised: false } }).dance!;
  assert.deepEqual([rect.round, rect.raiseM, rect.w, rect.h], [false, null, 12.812, 37.415]);
});

test('5 · each booth is drawn at its own size and shape (round is one size across)', () => {
  const { booths } = supplierMapOf(CALE_ICE);
  assert.equal(booths.cake!.shape, 'round');
  near(booths.cake!.w, (1.5 / W) * 100, 'the round cake table is not 1.5 m across');
  near(booths.cake!.h, (1.5 / D) * 100, 'the round cake table is not 1.5 m across');
  assert.equal(booths.reg!.shape, 'rect');
  near(booths.reg!.w, (6.5 / W) * 100, 'the registration table is not 6.5 m long');
});

test('6 · an older read (none of the new fields) draws exactly as before', () => {
  const old = olderRead(CALE_ICE);
  const m = supplierMapOf(old);
  assert.equal(m.parts, null, 'an older read drew venue parts');
  assert.deepEqual(m.booths, {}, 'an older read drew footprints it was never sent');
  assert.deepEqual([m.dance!.round, m.dance!.raiseM, m.dance!.w, m.dance!.h], [false, null, 12.812, 37.415]);
  // Its Entrance and Service are drawn as they always were.
  assert.deepEqual(supplierPlanOf(old).doors.map((d) => d.id), ['entrance', 'service']);
  // A plan with no room outside the hall keeps the hall as its frame, at the hall's own shape.
  const inHall = supplierMapOf({ ...old, cocktail: null, objects: [] });
  assert.deepEqual([inHall.frame.minX, inHall.frame.minY, inHall.frame.maxX, inHall.frame.maxY], [0, 0, 100, 100]);
  near(inHall.frame.aspect, W / D, 'the hall-only frame is not the hall');
  // An unsized room is the engine's default room (as the poster draws it), never a 4 : 3 board.
  const unsized = supplierMapOf({ ...old, venue: { width_m: null, length_m: null }, cocktail: null, objects: [] });
  near(unsized.frame.aspect, DEFAULT_ROOM_M.w / DEFAULT_ROOM_M.d, 'an unsized room is not the default room');
});

test('6 · a plan that saved sections but never a door list draws its old doors once, from the parts', () => {
  const p: Plan = { ...olderRead(CALE_ICE), hall_sections: CALE_ICE.hall_sections, doors: null, tunnels: null };
  const m = supplierMapOf(p);
  assert.ok(m.parts, 'saved sections were not drawn');
  assert.deepEqual(m.parts.doors.map((d) => d.id), ['entrance', 'service'], 'the old doors are the parts\' doors');
  assert.deepEqual(supplierPlanOf(p).doors, [], 'the old doors are drawn twice');
});

test('7 · one reader, one drawing: the A3\'s parts reader and the supplier foyer\'s frame and doors', () => {
  const LIB = stripComments(readFileSync(join(__dirname, 'supplier-seat-plan.ts'), 'utf8'));
  assert.match(LIB, /savedVenueParts\(/, 'the parts are not read through the A3 / 3D reader');
  assert.match(LIB, /cocktailFrameOf\(/, 'the frame is not the supplier foyer\'s frame');
  assert.match(LIB, /doorsDrawnOf\(/, 'the doors are not the supplier foyer\'s doors');
  assert.match(LIB, /cocktailPiecesOf\(/, 'the pieces are not the supplier foyer\'s pieces');
  assert.match(LIB, /boothFootprintOf\(/, 'the booths are not the supplier foyer\'s footprints');
  assert.match(LIB, /tunnelPlaceOf\(/, 'the tunnel is not the engine\'s (its one reader of where a tunnel stands, on a door or free)');
  // Drawn, never counted: nothing here adds a standing piece to a seat or a table.
  assert.doesNotMatch(LIB, /capacity[^\n]*standing|standing[^\n]*capacity/, 'a standing piece reached a seat count');
});

test('8 · the supplier\'s page draws every part on Cale-Ice — and an older read draws none, as before', () => {
  const html = draw(CALE_ICE);
  const parts = (kind: string) => count(html, new RegExp(`data-seat-plan-part="${kind}"`, 'g'));
  assert.deepEqual(
    { section: parts('section'), divider: parts('divider'), door: parts('door'), tunnel: parts('tunnel'), piece: parts('piece'), truss: parts('truss') },
    { section: 3, divider: 2, door: 12, tunnel: 1, piece: 11, truss: 1 },
    'the supplier\'s map does not draw every venue part',
  );
  assert.equal(count(html, /data-door-kind="service"/g), 3, 'the service doors are not drawn as service doors');
  assert.match(html, /data-dance-shape="round"/, 'the round dance floor is drawn as a rectangle');
  assert.match(html, /data-dance-raised=""/, 'the raised dance floor is drawn flat');
  assert.match(html, /Raised 0\.3 m/, 'the raised floor does not say its height');
  assert.match(html, /data-seat-plan-frame="hall-and-room"/, 'the map is framed on the hall alone');
  assert.equal(count(html, /data-seat-plan-booth-shape=/g), 3, 'a booth\'s footprint is not drawn');
  assert.match(html, /data-seat-plan-booth-shape="round"/, 'the round booth is drawn square');
  assert.match(html, />Poco</, 'the foyer booth is not on the map');
  // Its pin is placed on the FRAME (inside its bottom tenth), never at its hall percent (145 %, off the map).
  const pin = html.match(/style="left:clamp\(14px, ([\d.]+)%[^"]*;top:clamp\(21px, ([\d.]+)%[^"]*" title="Poco"/);
  assert.ok(pin, 'the foyer booth\'s pin is not drawn');
  const f = supplierMapOf(CALE_ICE).frame;
  near(Number(pin[1]), frameLeft(f, 28.541), 'Poco\'s pin is not on the frame', 1e-6);
  near(Number(pin[2]), frameTop(f, 145.432), 'Poco\'s pin is not on the frame', 1e-6);
  assert.doesNotMatch(html, />Entrance<|>Service</, 'the old Entrance / Service pills are drawn over the saved doors');
  // The hall's own box on the frame holds the poster: its walls and tables are the engine's.
  assert.match(html, /data-seat-plan-hall=""[^>]*><svg[^>]*data-plan-poster=""/, 'the poster is not in the hall\'s box');

  const before = draw(olderRead(CALE_ICE));
  assert.equal(count(before, /data-seat-plan-part=/g), 0, 'an older read drew venue parts');
  assert.equal(count(before, /data-seat-plan-booth-shape=/g), 0, 'an older read drew footprints');
  assert.match(before, /data-dance-shape="rect"/);
  assert.match(before, />Entrance</, 'an older read lost its Entrance');
  assert.match(before, />Service</, 'an older read lost its Service door');
});

/** A class list's z-index (`z-10`, `z-[5]`), or 0 for none — the stacking a browser paints by. */
const zOf = (cls: string) => {
  const m = cls.match(/(?:^|\s)z-(?:\[(\d+)\]|(\d+))(?=\s|$)/);
  return m ? Number(m[1] ?? m[2]) : 0;
};

test('9 · every door is drawn over the other suppliers\' pins, under only this supplier\'s own', () => {
  // On Cale-Ice at 1024 px the Q2 Service door sat wholly under the "LED wall" pin and the foyer's left door under the
  // "Massage Area" pin; at 375 px all three Service doors were hidden. The hosts' plan keeps every door on top.
  const html = draw(CALE_ICE);
  const chips = [...html.matchAll(/<span role="img" aria-label="(?:Main|Service) door"[^>]*class="([^"]*)"/g)].map((m) => zOf(m[1]!));
  const barTags = [...html.matchAll(/data-seat-plan-part="door"[^>]*class="([^"]*)" style="([^"]*)"/g)];
  const bars = barTags.map((m) => zOf(m[1]!));
  const pins = [...html.matchAll(/<div class="([^"]*)" style="left:clamp\(14px[^"]*" title="([^"]*)"/g)].map((m) => ({ z: zOf(m[1]!), title: m[2]! }));
  assert.equal(chips.length, 12, 'not every door has its mark');
  assert.equal(bars.length, 12);
  assert.equal(pins.length, CALE_ICE.objects.length, 'not every booth has its pin');
  const mine = pins.filter((p) => p.title === 'Poco');
  const others = pins.filter((p) => p.title !== 'Poco');
  assert.equal(mine.length, 1);
  const top = Math.max(...others.map((p) => p.z));
  for (const z of [...chips, ...bars]) {
    assert.ok(z > top, `a door (z ${z}) is drawn under another supplier's pin (z ${top})`);
    assert.ok(z < mine[0]!.z, `a door (z ${z}) covers this supplier's own pin (z ${mine[0]!.z})`);
  }
  // A door on the map's outermost wall lost half its 4 px bar to the map's edge: each bar is held whole on the map.
  for (const m of barTags) assert.match(m[2]!, /(?:^|;)(?:top|left):clamp\(2px, [\d.]+%, calc\(100% - 2px\)\)/, `a door's bar can be cut by the map's edge: ${m[2]}`);
});

test('10 · the dance floor\'s words fit the floor as drawn, as the hosts\' plan words it', () => {
  // At 375 px the round floor is ~36 px across: "DANCE / FLOOR / Raised / 0.3 m" wrapped to four lines and spilled
  // over the tables beside it. The box is a size container; the long words show only once it is 96 px wide.
  const html = draw(CALE_ICE);
  const floor = html.match(/<div data-dance-shape="round" data-dance-raised="" class="([^"]*)" style="[^"]*">((?:(?!<\/div>).)*)<\/div>/);
  assert.ok(floor, 'the dance floor is not drawn');
  assert.match(floor[1]!, /(?:^|\s)\[container-type:size\](?:\s|$)/, 'the dance floor is not a size container: its words cannot fit it');
  const words = [...floor[2]!.matchAll(/<span data-dance-words="(\w+)" class="([^"]*)">([^<]*)<\/span>/g)].map((m) => ({ key: m[1]!, cls: m[2]!, text: m[3]! }));
  assert.deepEqual(words.map((w) => [w.key, w.text]), [['short', 'Dance'], ['long', 'Dance floor'], ['raised', 'Raised 0.3 m']]);
  assert.match(words[0]!.cls, /\[@container\(min-width:96px\)\]:hidden/, 'the short word stays on a roomy floor');
  for (const w of words.slice(1)) {
    assert.match(w.cls, /(?:^|\s)hidden(?:\s|$)/, `"${w.text}" shows on a phone's small floor`);
    assert.match(w.cls, /\[@container\(min-width:96px\)\]:inline/, `"${w.text}" never shows on a roomy floor`);
  }
  assert.doesNotMatch(floor[2]!.replace(/<span[^>]*>[^<]*<\/span>/g, ''), /\S/, 'a word on the dance floor is outside its fitted spans');
});

test('11 · the tunnel has a rib every metre and says its size, as the hosts\' plan draws it', () => {
  const html = draw(CALE_ICE);
  const tunnel = html.match(/data-seat-plan-part="tunnel"((?:(?!<\/div>).)*)<\/div>/);
  assert.ok(tunnel, 'the tunnel is not drawn');
  // 4.5 m long: a rib at 1, 2, 3 and 4 m.
  assert.equal(count(tunnel[1]!, /data-tunnel-rib=""/g), 4, 'the 4.5 m tunnel does not have a rib every metre');
  const t = supplierMapOf(CALE_ICE).parts!.tunnels[0]!;
  const ys = [...tunnel[1]!.matchAll(/data-tunnel-rib="" x1="0" y1="([\d.]+)"/g)].map((m) => Number(m[1]));
  ys.forEach((y, i) => near(y, ((i + 1) / 4.5) * t.h, `rib ${i + 1} is not ${i + 1} m along`, 1e-6));
  assert.match(tunnel[1]!, /data-tunnel-size="" class="[^"]*">3\.5 × 4\.5 m</, 'the tunnel does not say its size');
  // Its size is a second line under the word, shown once the walk is long and wide enough to hold both lines inside.
  assert.match(tunnel[1]!, /data-tunnel-size="" class="hidden [^"]*\[@container\(min-height:72px\)_and_\(min-width:28px\)\]:block"/, 'the size line shows where it cannot fit');
  // A 6 m tunnel: five ribs.
  const six = draw({ ...CALE_ICE, tunnels: [{ ...(CALE_ICE.tunnels as Array<Record<string, unknown>>)[0]!, length_m: 6 }] });
  assert.equal(count(six, /data-tunnel-rib=""/g), 5);
});

test('12 · near a side a pin\'s name hangs inward, so the map\'s edge never cuts it', () => {
  // At 375 px the foyer's "Registration Table" (x 104 % of the hall, at the frame's right) had its name cut ~16 px.
  const edge = booth({ object_id: 'buffet', label: 'Buffet', x: 1.5, y: 50 });
  const html = draw({ ...CALE_ICE, objects: [...CALE_ICE.objects, edge] });
  const nameCls = (label: string) => html.match(new RegExp(`<span data-pin-name="" class="([^"]*)">${label}</span>`))?.[1] ?? '';
  const f = supplierMapOf({ ...CALE_ICE, objects: [...CALE_ICE.objects, edge] }).frame;
  assert.ok(frameLeft(f, 103.986) > 82 && frameLeft(f, 1.5) < 18, 'the fixture no longer stands at the sides');
  assert.match(nameCls('Registration Table'), /(?:^|\s)-translate-x-\[calc\(50%_-_14px\)\](?:\s|$)/, 'a name at the right edge is cut');
  assert.match(nameCls('Buffet'), /(?:^|\s)translate-x-\[calc\(50%_-_14px\)\](?:\s|$)/, 'a name at the left edge is cut');
  assert.doesNotMatch(nameCls('Cake'), /translate-x/, 'a name in the middle of the map is moved off its pin');
});

test('13 · a table a free board left past the walls is inside the frame, and the poster draws it there', () => {
  // lib/seating.ts contract § 1: a table's place may exceed 0–100 (free auto-grow); the A3 print grows for it.
  const t = (table_id: string, x: number, y: number): Plan['tables'][number] => ({
    table_id, label: table_id, table_type: 'round_10', capacity: 10, x, y, rotation_deg: 0, sort_order: 1, seated: 0, meal_counts: null,
  });
  const free: Plan = {
    ...olderRead(CALE_ICE),
    venue: { width_m: null, length_m: null },
    cocktail: null,
    dance: null,
    tables: [t('T3', 20, 115), t('T4', 80, 118), t('T5', -12, 60)],
    objects: [booth({ object_id: 'mine', label: 'Mine', x: 50, y: 125, is_mine: true })],
  };
  const { frame: f } = supplierMapOf(free);
  const drawn = supplierPlanOf(free);
  const room = planRoomM(drawn.room);
  for (const d of drawn.tables) {
    const rx = (planFootprintM(d) / 2 / room.widthM) * 100;
    const ry = (planFootprintM(d) / 2 / room.depthM) * 100;
    for (const [x, y] of [[d.x! - rx, d.y! - ry], [d.x! + rx, d.y! + ry]] as const) {
      const l = frameLeft(f, x);
      const top = frameTop(f, y);
      assert.ok(l >= -1e-9 && l <= 100 + 1e-9 && top >= -1e-9 && top <= 100 + 1e-9, `${d.id} is cut off the map: ${l} %, ${top} %`);
    }
  }
  // The poster draws past the hall's own box (an svg clips at its box unless told not to).
  assert.match(draw(free), /<svg[^>]*class="[^"]*(?:^|\s)overflow-visible(?:\s|")[^>]*data-plan-poster=""/, 'the poster clips a table past the walls');
  // A sized hall whose tables stand inside it keeps the hall as its frame (test 6): the tables never grow it for nothing.
});

test('14 · the old Walk-through Entrance and the old doors\' widths are drawn as the hosts\' plan draws them', () => {
  const p: Plan = {
    ...olderRead(CALE_ICE),
    cocktail: null,
    objects: [],
    hall_sections: CALE_ICE.hall_sections,
    doors: null,
    tunnels: null,
    entrance: { x: 50, y: 100, kind: 'tunnel', depth_m: 5, width_m: 4 },
    service_entrance: { x: 20, y: 0, width_m: 3 },
  };
  const m = supplierMapOf(p);
  assert.ok(m.parts);
  assert.equal(m.parts.tunnels.length, 1, 'the old Walk-through Entrance is not drawn as a tunnel');
  assert.equal(m.parts.tunnels[0]!.lengthM, 5);
  near(m.parts.doors.find((d) => d.id === 'entrance')!.span, (4 / W) * 100, 'the Entrance is not its own 4 m');
  near(m.parts.doors.find((d) => d.id === 'service')!.span, (3 / W) * 100, 'the Service door is not its own 3 m');
  // An older read sent none of them: a door at the standard 2 m, no tunnel — as before.
  const old = supplierMapOf({ ...p, entrance: { x: 50, y: 100 }, service_entrance: { x: 20, y: 0 } });
  assert.equal(old.parts!.tunnels.length, 0);
  near(old.parts!.doors.find((d) => d.id === 'entrance')!.span, (2 / W) * 100, 'an older read\'s Entrance is not the standard width');
});
