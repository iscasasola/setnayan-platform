/**
 * 🔒 lib/seat-plan-engine/venue-parts.ts — the six Room-step parts (owner 5 Dec 2026, drawing
 * `prototypes/seat_plan_venue_parts_2026-12-05`), on the Cale-Ice-like sample: hall 54 × 18 m, Foyer 54 × 8 m docked
 * under its front (bottom) wall.
 *
 * What fails here if somebody breaks it:
 *   · a saved plan that moves when it opens (today's Entrance / Service door / Walk-through must read as they were);
 *   · two doors on one wall overlapping, or a door past a corner (door spacing);
 *   · a tunnel shorter than 2 m, wider than 6 m, or longer than its room is deep (tunnel limits);
 *   · a standing table counted as a seat or offered to Auto arrange as a table;
 *   · the truss blocking a table (it hangs overhead);
 *   · a section narrower than 2 m; a round part checked as a box.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDivider,
  addVenueDoor,
  blocksTables,
  danceRaiseOf,
  doorIsShared,
  doorsClash,
  floorDoorsOf,
  floorTunnelsOf,
  hallSectionsOf,
  legacyDoorColumns,
  moveDivider,
  moveDoorAlong,
  removeDivider,
  sectionAt,
  shapeAtPct,
  shapeGapM,
  floorPieceOf,
  standingTablesOf,
  trussesOf,
  tunnelMaxLengthM,
  tunnelRect,
  tunnelSizeProblem,
  venuePartObstaclesM,
  venuePartsFrom,
  venuePartZonesPct,
  venuePartsChanged,
  venuePartsPostFields,
  venuePartsStateOf,
  venueRoomsOf,
  type Tunnel,
  type VenueDoor,
} from './venue-parts';
import { planFromSeating } from './plan';

/** Cale-Ice: hall 54 × 18 m; the Foyer 54 × 8 m right under the hall's front wall (cocktail_* is percent of the hall). */
const CALE_ICE = {
  venue_width_m: 54,
  venue_length_m: 18,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 100 + (4 / 18) * 100,
  cocktail_w: 100,
  cocktail_h: (8 / 18) * 100,
};
const rooms = venueRoomsOf(CALE_ICE);
const LEGACY = {
  entrance_enabled: true,
  entrance_x: 50,
  entrance_y: 94,
  entrance_kind: 'door' as const,
  entrance_depth_m: 3,
  entrance_width_m: null,
  service_entrance_enabled: true,
  service_entrance_x: 97,
  service_entrance_y: 50,
  service_entrance_width_m: 2.5,
};
const door = (over: Partial<VenueDoor>): VenueDoor => ({ id: 'd', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 2, ...over });

test('the Foyer docks under the hall: 54 × 8 m, from 18 m down', () => {
  assert.ok(rooms.second);
  assert.ok(Math.abs(rooms.second.x) < 1e-9 && Math.abs(rooms.second.y - 18) < 1e-9);
  assert.ok(Math.abs(rooms.second.w - 54) < 1e-9 && Math.abs(rooms.second.h - 8) < 1e-9);
});

// ── (2) doors ───────────────────────────────────────────────────────────────

test("a plan that never saved doors reads as today's Entrance + Service door, on the same walls", () => {
  const doors = floorDoorsOf(LEGACY);
  assert.deepEqual(
    doors.map((d) => [d.id, d.kind, d.room, d.wall, d.at, d.widthM]),
    [
      ['entrance', 'main', 'hall', 'bottom', 50, null],
      ['service', 'service', 'hall', 'right', 50, 2.5],
    ],
  );
  // The same walls and points the shared engine already gives a supplier looking at this plan.
  const plan = planFromSeating([], { ...LEGACY, venue_width_m: 54, venue_length_m: 18 });
  assert.deepEqual(plan.doors.map((d) => d.wall), doors.map((d) => d.wall));
});

test('a saved list wins, even an empty one (every door removed)', () => {
  assert.deepEqual(floorDoorsOf({ ...LEGACY, doors: [] }), []);
  const saved = floorDoorsOf({ ...LEGACY, doors: [{ id: 'dr6', kind: 'main', room: 'second', wall: 'bottom', at: 30, width_m: 2 }] });
  assert.equal(saved.length, 1);
  assert.equal(saved[0]!.room, 'second');
});

test('no door, no Service door: the plan reads no doors', () => {
  assert.deepEqual(floorDoorsOf({ ...LEGACY, entrance_enabled: false, service_entrance_enabled: false }), []);
});

test('door spacing: two doors on one wall never overlap; a door stops at the corner', () => {
  const a = door({ id: 'a', at: 50 });
  // 2 m doors on a 54 m wall: centres 1 m apart overlap, 2 m apart just touch.
  assert.match(doorsClash(rooms, [a], door({ id: 'b', at: 50 + (1 / 54) * 100 })) ?? '', /next door/);
  assert.equal(doorsClash(rooms, [a], door({ id: 'b', at: 50 + (2 / 54) * 100 })), null);
  // The same spot on another wall, or in the other room, is fine.
  assert.equal(doorsClash(rooms, [a], door({ id: 'b', wall: 'top' })), null);
  assert.equal(doorsClash(rooms, [a], door({ id: 'b', room: 'second' })), null);
  // Past the corner.
  assert.match(doorsClash(rooms, [], door({ id: 'b', at: 1 })) ?? '', /corner/);
  // Moving along stops at the next door.
  assert.equal(moveDoorAlong(rooms, [a, door({ id: 'b', at: 50 + (2 / 54) * 100 })], a, 0.5), null);
  assert.ok(moveDoorAlong(rooms, [a], a, 0.5));
});

test('＋ Door finds free wall: nine doors fit the Cale-Ice hall and none overlap', () => {
  const doors: VenueDoor[] = [];
  for (let i = 0; i < 9; i++) {
    const d = addVenueDoor(rooms, doors, `dr${i}`);
    assert.ok(d, `door ${i}`);
    assert.equal(doorsClash(rooms, doors, d), null);
    doors.push(d);
  }
});

test("a hall door on the Foyer's wall opens into the Foyer; one on the back wall does not", () => {
  assert.equal(doorIsShared(rooms, door({ at: 50 })), true);
  assert.equal(doorIsShared(rooms, door({ wall: 'top' })), false);
  assert.equal(doorIsShared(venueRoomsOf({ ...CALE_ICE, cocktail_enabled: false }), door({})), false);
});

test('the doors write the legacy columns back: first Main = Entrance, first Service = Service door', () => {
  const cols = legacyDoorColumns(
    [door({ id: 'x', room: 'second' }), door({ id: 'm', at: 40 }), door({ id: 's', kind: 'service', wall: 'top', at: 20 })],
    [{ id: 't', doorId: 'm', side: 'in', widthM: 3, lengthM: 12 }],
  );
  assert.equal(cols.entrance_enabled, true);
  assert.deepEqual([cols.entrance_x, cols.entrance_y], [40, 100]);
  assert.equal(cols.entrance_kind, 'tunnel');
  assert.equal(cols.entrance_depth_m, 8, 'the old column keeps its own 8 m cap');
  assert.deepEqual([cols.service_entrance_x, cols.service_entrance_y], [20, 0]);
  // A tunnel standing outside, in the Foyer, is not the shipped inward Walk-through.
  assert.equal(legacyDoorColumns([door({ id: 'm' })], [{ id: 't', doorId: 'm', side: 'out', widthM: 3, lengthM: 6 }]).entrance_kind, 'door');
  assert.equal(legacyDoorColumns([], []).entrance_enabled, false);
});

// ── (5) tunnels ─────────────────────────────────────────────────────────────

test("today's Walk-through carries over as a tunnel of the same depth on the same door", () => {
  const legacy = { ...LEGACY, entrance_kind: 'tunnel' as const, entrance_depth_m: 4.5 };
  const tunnels = floorTunnelsOf(legacy);
  assert.equal(tunnels.length, 1);
  assert.equal(tunnels[0]!.doorId, floorDoorsOf(legacy)[0]!.id);
  assert.equal(tunnels[0]!.lengthM, 4.5);
  assert.equal(tunnels[0]!.side, 'in');
  // A 1.5 m walk-through stays 1.5 m (drawn as it was), even under the new tunnel's 2 m floor.
  assert.equal(floorTunnelsOf({ ...legacy, entrance_depth_m: 1.5 })[0]!.lengthM, 1.5);
  assert.deepEqual(floorTunnelsOf(LEGACY), [], 'a plain door has no tunnel');
  assert.deepEqual(floorTunnelsOf({ ...legacy, tunnels: [] }), [], 'a saved list wins');
});

test('tunnel limits: 1.5–6 m wide, at least 2 m long, no longer than its room is deep', () => {
  const d = door({ id: 'm' });
  const t = (o: Partial<Tunnel>): Tunnel => ({ id: 't', doorId: 'm', side: 'out', widthM: 3, lengthM: 6, ...o });
  assert.equal(tunnelSizeProblem(rooms, d, t({})), null, 'the Cale-Ice tunnel: 3 × 6 m in the Foyer');
  assert.match(tunnelSizeProblem(rooms, d, t({ widthM: 1 })) ?? '', /at least 1.5 m wide/);
  assert.match(tunnelSizeProblem(rooms, d, t({ widthM: 6.5 })) ?? '', /up to 6 m wide/);
  assert.match(tunnelSizeProblem(rooms, d, t({ lengthM: 1.5 })) ?? '', /Shorter than that is a door/);
  // The Foyer is 8 m deep → up to 7.5 m; the hall is 18 m deep → up to 17.5 m (past the old 8 m stop).
  assert.equal(tunnelMaxLengthM(rooms, d, t({})), 7.5);
  assert.match(tunnelSizeProblem(rooms, d, t({ lengthM: 8 })) ?? '', /up to 7.5 m long/);
  assert.equal(tunnelMaxLengthM(rooms, d, t({ side: 'in' })), 17.5);
  assert.equal(tunnelSizeProblem(rooms, d, t({ side: 'in', lengthM: 12 })), null);
  assert.match(tunnelSizeProblem(rooms, door({ id: 'm', kind: 'service' }), t({})) ?? '', /Main door/);
  assert.match(tunnelSizeProblem(rooms, undefined, t({})) ?? '', /Add a door first/);
});

test('a tunnel runs straight away from its door, into the room it stands in', () => {
  const d = door({ id: 'm', at: 50 });
  const out = tunnelRect(rooms, d, { id: 't', doorId: 'm', side: 'out', widthM: 3, lengthM: 6 });
  assert.deepEqual(out, { x: 25.5, y: 18, w: 3, h: 6 }, 'in the Foyer, below the door');
  const inside = tunnelRect(rooms, d, { id: 't', doorId: 'm', side: 'in', widthM: 3, lengthM: 6 });
  assert.deepEqual(inside, { x: 25.5, y: 12, w: 3, h: 6 }, 'in the hall, above the door');
  const left = tunnelRect(rooms, door({ id: 'm', wall: 'left', at: 50 }), { id: 't', doorId: 'm', side: 'in', widthM: 2, lengthM: 4 });
  assert.deepEqual(left, { x: 0, y: 8, w: 4, h: 2 });
  // 'out' on a door with no room beyond it stays inside.
  const back = tunnelRect(rooms, door({ id: 'm', wall: 'top' }), { id: 't', doorId: 'm', side: 'out', widthM: 3, lengthM: 6 });
  assert.equal(back?.y, 0);
});

test('a tunnel whose door is gone (or turned Service) is dropped on save', () => {
  const out = venuePartsFrom((k) =>
    ({
      doors: JSON.stringify([{ id: 'a', kind: 'main', room: 'hall', wall: 'bottom', at: 40 }, { id: 'b', kind: 'service', room: 'hall', wall: 'bottom', at: 70 }]),
      tunnels: JSON.stringify([
        { id: 't1', door_id: 'a', side: 'in', width_m: 3, length_m: 6 },
        { id: 't2', door_id: 'b', side: 'in', width_m: 3, length_m: 6 },
        { id: 't3', door_id: 'gone', side: 'in', width_m: 3, length_m: 6 },
      ]),
    })[k],
  );
  assert.deepEqual((out.tunnels as Array<{ id: string }>).map((t) => t.id), ['t1']);
  assert.equal(out.entrance_kind, 'tunnel');
  assert.equal(out.service_entrance_enabled, true);
});

// ── (1) hall sections ───────────────────────────────────────────────────────

test('sections: Quezon 3 · Quezon 2 · Quezon 1, left to right, each open or closed', () => {
  const s = hallSectionsOf({
    dividers: [{ id: 'dv2', at: (37 / 54) * 100, open: false }, { id: 'dv1', at: (17 / 54) * 100, open: true }],
    names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
  });
  assert.deepEqual(s.dividers.map((d) => d.id), ['dv1', 'dv2'], 'sorted left to right');
  assert.equal(sectionAt(s, 10), 'Quezon 3');
  assert.equal(sectionAt(s, 50), 'Quezon 2');
  assert.equal(sectionAt(s, 90), 'Quezon 1');
  assert.equal(sectionAt(hallSectionsOf(null), 50), null, 'one hall, no names');
  assert.deepEqual(hallSectionsOf({ dividers: [{ id: 'x', at: 50 }], names: [] }).names, ['Section 1', 'Section 2']);
});

test('a section is at least 2 m wide; removing a divider joins two sections', () => {
  let s = hallSectionsOf(null);
  s = addDivider(s, 'a', 54)!;
  assert.deepEqual(s.names, ['Section 1', 'Section 2']);
  assert.equal(s.dividers[0]!.at, 50);
  s = addDivider(s, 'b', 54)!;
  assert.equal(s.dividers.length, 2);
  // 4 m hall → one divider at 2 m, then nothing is wide enough to split.
  const tiny = addDivider(hallSectionsOf(null), 'a', 4)!;
  assert.equal(addDivider(tiny, 'b', 4), null);
  // Moving a divider closer than 2 m to its neighbour is refused.
  const two = hallSectionsOf({ dividers: [{ id: 'a', at: 50 }, { id: 'b', at: 50 + (2.5 / 54) * 100 }] });
  assert.equal(moveDivider(two, 'a', 1, 54), null);
  assert.ok(moveDivider(two, 'a', 0.5, 54));
  const joined = removeDivider(hallSectionsOf({ dividers: [{ id: 'a', at: 30 }, { id: 'b', at: 60 }], names: ['A', 'B', 'C'] }), 'a');
  assert.deepEqual(joined.names, ['A', 'C']);
});

// ── (3) standing tables · (6) truss ─────────────────────────────────────────

test('standing tables are never seats: they are not tables of the plan, only floor the tables keep clear of', () => {
  const standing = standingTablesOf([{ id: 's1', x: 25, y: 120 }, { id: 's2', x: 30, y: 121 }, 'junk']);
  assert.equal(standing.length, 2);
  // The engine's Plan (seat counts, Auto arrange, cards, signs, the caterer's sheet all read event_tables) has none.
  const plan = planFromSeating([], { ...LEGACY, venue_width_m: 54, venue_length_m: 18 });
  assert.equal(plan.tables.length, 0);
  const obstacles = venuePartObstaclesM(rooms, { doors: [], tunnels: [], standing });
  assert.deepEqual(obstacles.map((o) => o.kind), ['standing', 'standing']);
  assert.equal(obstacles[0]!.shape.kind, 'circle');
  assert.equal((obstacles[0]!.shape as { r: number }).r, 0.4, 'round, 0.8 m across');
});

test('a coffee table and a loose chair are the same part, another kind: never seats, floor at their own size', () => {
  // Owner 6 Dec 2026: "allow to add … chairs, stand tables, coffee table (for hotels)" — the couple's seat plan.
  const pieces = standingTablesOf([
    { id: 's1', x: 25, y: 120 },
    { id: 'c1', x: 40, y: 120, kind: 'coffee' },
    { id: 'h1', x: 50, y: 120, kind: 'chair' },
    { id: 'x1', x: 60, y: 120, kind: 'sofa' },
  ]);
  // A standing table is stored exactly as before (no kind written); an unknown kind reads as a standing table.
  assert.deepEqual(pieces[0], { id: 's1', x: 25, y: 120 });
  assert.equal(pieces[1]!.kind, 'coffee');
  assert.equal(pieces[2]!.kind, 'chair');
  assert.equal(pieces[3]!.kind, undefined);
  assert.deepEqual(pieces.map((p) => floorPieceOf(p).kind), ['standing', 'coffee', 'chair', 'standing']);
  const obstacles = venuePartObstaclesM(rooms, { doors: [], tunnels: [], standing: pieces });
  assert.deepEqual(obstacles.map((o) => o.shape.kind), ['circle', 'rect', 'rect', 'circle']);
  const coffee = obstacles[1]!.shape as { w: number; h: number };
  assert.deepEqual([coffee.w, coffee.h], [1.2, 0.6], 'a coffee table is 1.2 × 0.6 m');
  const chair = obstacles[2]!.shape as { w: number; h: number };
  assert.deepEqual([chair.w, chair.h], [0.5, 0.5], 'a chair is 0.5 m');
});

test('the truss never blocks: tables stand under it', () => {
  assert.equal(blocksTables('truss'), false);
  assert.equal(blocksTables('standing'), true);
  assert.equal(blocksTables('tunnel'), true);
  const trusses = trussesOf([{ id: 'tr', x: 50, y: 50, width_m: 19, length_m: 13, from: 'stylist' }]);
  assert.equal(trusses[0]!.from, 'stylist');
  assert.equal(trussesOf([{ x: 50, y: 50 }])[0]!.from, 'standard', 'standard size until the stylist sends theirs');
  assert.deepEqual([trussesOf([{}])[0]!.widthM, trussesOf([{}])[0]!.lengthM], [6, 6]);
  const obstacles = venuePartObstaclesM(rooms, { doors: [door({ id: 'm' })], tunnels: [], standing: [], trusses });
  assert.ok(obstacles.every((o) => o.kind !== 'truss'));
  assert.deepEqual(obstacles.map((o) => o.kind), ['door_front'], 'the floor in front of a Main door stays clear');
});

test('the floor is kept clear in front of every Main door of the hall, not a Service door or a Foyer door', () => {
  const obstacles = venuePartObstaclesM(rooms, {
    doors: [door({ id: 'm' }), door({ id: 's', kind: 'service', wall: 'top' }), door({ id: 'f', room: 'second' })],
    tunnels: [],
    standing: [],
  });
  assert.deepEqual(obstacles.map((o) => o.id), ['m']);
});

// ── (4) round shapes · raised dance floor ───────────────────────────────────

test('a round part is checked as a circle, not its box', () => {
  const box = { w: 54, d: 18 };
  // A 5.5 m round dance floor at the middle; a point-like part sitting in its box corner is clear of the circle.
  const round = shapeAtPct(box, 50, 50, 5.5, 5.5, 'round');
  const rect = shapeAtPct(box, 50, 50, 5.5, 5.5, 'rect');
  const corner = { kind: 'circle' as const, cx: 27 + 2.6, cy: 9 + 2.6, r: 0.05 };
  assert.equal(shapeGapM(rect, corner), 0);
  assert.ok(shapeGapM(round, corner) > 0.8);
});

test('a raised dance floor is 0.1–1 m high', () => {
  assert.equal(danceRaiseOf({ dance_raised: false, dance_height_m: 0.5 }), null);
  assert.equal(danceRaiseOf({ dance_raised: true, dance_height_m: null }), 0.3);
  assert.equal(danceRaiseOf({ dance_raised: true, dance_height_m: 3 }), 1);
  assert.equal(danceRaiseOf({ dance_raised: true, dance_height_m: 0 }), 0.1);
});

test('a save that never sends the six parts writes none of them (an older page wipes nothing)', () => {
  assert.deepEqual(venuePartsFrom(() => undefined), {});
  const out = venuePartsFrom((k) => ({ dance_shape: 'round', dance_raised: 'true', dance_height_m: '0.3', hall_sections: '{"dividers":[]}' })[k]);
  assert.deepEqual(out, { dance_shape: 'round', dance_raised: true, dance_height_m: 0.3, hall_sections: null });
});

test('the no-table zones Auto arrange and the drop check share: standing tables, tunnels, Main-door fronts — never the truss', () => {
  const fp = {
    ...CALE_ICE,
    ...LEGACY,
    service_entrance_enabled: false,
    entrance_kind: 'tunnel',
    entrance_depth_m: 4,
    standing_tables: [{ id: 's1', x: 25, y: 50 }],
    trusses: [{ id: 'tr', x: 50, y: 50, width_m: 19, length_m: 13 }],
  };
  const zones = venuePartZonesPct(fp);
  assert.deepEqual(zones.map((z) => z.id), ['standing-s1', 'tunnel-tunnel-entrance', 'door_front-entrance']);
  const s1 = zones[0]!;
  assert.ok(Math.abs(s1.x - 25) < 1e-9 && Math.abs(s1.y - 50) < 1e-9);
  assert.ok(Math.abs(s1.w - (0.8 / 54) * 100) < 1e-9);
});

test("the editor's posted fields round-trip through the save parser, and only what changed is sent", () => {
  const fp = { ...CALE_ICE, ...LEGACY, entrance_kind: 'tunnel', entrance_depth_m: 4 };
  const base = venuePartsStateOf(fp);
  assert.deepEqual(venuePartsChanged(base, base), {}, 'an untouched plan sends nothing');
  const now = { ...base, standing: [{ id: 's1', x: 20, y: 120 }], danceShape: 'round' as const, danceRaiseM: 0.3 };
  const sent = venuePartsChanged(base, now);
  assert.deepEqual(Object.keys(sent).sort(), ['dance_height_m', 'dance_raised', 'dance_shape', 'standing_tables']);
  const saved = venuePartsFrom((k) => sent[k]);
  assert.deepEqual(saved.standing_tables, [{ id: 's1', x: 20, y: 120 }]);
  assert.equal(saved.dance_height_m, 0.3);
  // A saved round trip reads back the same state.
  const all = venuePartsFrom((k) => venuePartsPostFields(now)[k]);
  const again = venuePartsStateOf({ ...fp, ...all } as Parameters<typeof venuePartsStateOf>[0]);
  assert.deepEqual(again.doors, now.doors);
  assert.deepEqual(again.tunnels, now.tunnels);
  assert.deepEqual(again.standing, now.standing);
  assert.equal(again.danceRaiseM, 0.3);
});

test('a 1.5 m Walk-through keeps its depth through a save', () => {
  const fp = { ...CALE_ICE, ...LEGACY, entrance_kind: 'tunnel', entrance_depth_m: 1.5 };
  const st = venuePartsStateOf(fp);
  const saved = venuePartsFrom((k) => venuePartsPostFields(st)[k]);
  assert.equal((saved.tunnels as Array<{ length_m: number }>)[0]!.length_m, 1.5);
});
