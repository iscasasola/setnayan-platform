/**
 * a-hall-starts-the-floor.test.ts — owner, 7 Dec 2026: *"a venue can create their floor plan templates… the vendors could
 * also prefill the seatplan so the guests can just fill up the chairs"* → "Yes, build it".
 *
 *   1 · A hall table keeps its chairs in the couple type that holds them (round · long · family head · half-moon).
 *   2 · Every table lands at the venue's spot and turn, in the venue's order; an unplaced one is left for the grid.
 *   3 · The room's size and every door come across; two doors on one spot are one door; the list stays ≤ 40.
 *   4 · The wiring: the page reads the hall only on an empty floor · the editor wires both buttons · the write rides
 *       `createTable` (no new server action), is lock-gated, refuses a floor with tables, reads the hall itself.
 *
 * 🧱 WHAT THE COUPLE ALREADY DREW STAYS (7 Dec 2026, the seat-plan audit of #8849 — the card shows on a floor with no
 * TABLE, which includes the Room step, where doors, tunnels and the foyer are drawn first):
 *   5 · Their foyer door stays · a door of theirs the venue's meets keeps its id, width and tunnel · a hall door the
 *       venue lacks is replaced, counted · a tunnel whose Main door is gone (or is a Service door now) goes, counted.
 *   6 · A Walk-through on the old Entrance stays a tunnel on the venue's Main door there; with none there, it goes and
 *       the Entrance is a plain door again (no ghost walk-through in the guest's 3D).
 *   7 · A hall with no size writes no size; a hall with no doors writes no door list, tunnel list or entrance column.
 *   8 · The venue's built-in stage stands against its wall where the venue's own review drew it; a hall with none leaves
 *       the couple's stage alone.
 *   9 · A built-in bar arrives as a booth, beside the stage, never on it — nor in a doorway, nor on another bar: its
 *       wall's free spot, else a side wall's, else it is left out and counted (a stage wider than half its wall, a door
 *       at back·right, four bars on one wall).
 *  10 · Nothing of theirs goes in silence: the words said back.
 *  11 · The wiring: the floor is read before the first write (unread → refused, nothing written), the hall's merge is
 *       what is written, the editor says `told`, and the hall reader carries the fixed things.
 *  12 · The card promises only what arrives: "Stage, doors and …" only when the hall brings a stage and doors.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_FLOOR_PLAN } from '@/lib/seating';
import { drawPlan, type FloorPlanRead } from '@/lib/floor-plan-read';
import { HALL_BAR_LABEL, hallFloorForEvent, hallTablesForEvent, hallTableType, hallToldWords, type FloorBeforeHall, type HallPlan } from './hall-to-event';
import { doorFrontRect, floorDoorsOf, floorTunnelsOf, venueRoomsOf, type RectM } from './venue-parts';
import { hallPlacedWords } from '@/app/dashboard/[eventId]/seating/_components/seat-floor-start';
import type { ShopAreaPlan } from './plan';

const hall: ShopAreaPlan = {
  areaId: 'pool-1',
  name: 'Grand Ballroom',
  room: { widthM: 30, lengthM: 20 },
  tables: [
    { id: 'u1', label: 'Table 1', shape: 'round', chairs: 10, chairsAtEnds: false, x: 20, y: 30, rotationDeg: 0 },
    { id: 'u2', label: 'Family', shape: 'long', chairs: 14, chairsAtEnds: true, x: 50, y: 15, rotationDeg: 90 },
    { id: 'u3', label: '', shape: 'half_moon', chairs: 6, chairsAtEnds: false, x: null, y: null, rotationDeg: 0 },
  ],
  doors: [
    { id: 'd1', kind: 'main', wall: 'front', along: 'middle' },
    { id: 'd2', kind: 'service', wall: 'back', along: 'left' },
    { id: 'd3', kind: 'main', wall: 'front', along: 'middle' },
  ],
};

test('1 · a hall table keeps its chairs in the couple type that holds them', () => {
  assert.equal(hallTableType('round', 8, false), 'round_8');
  assert.equal(hallTableType('round', 10, false), 'round_10');
  assert.equal(hallTableType('round', 12, false), 'round_12');
  assert.equal(hallTableType('long', 6, false), 'long_banquet_6');
  assert.equal(hallTableType('long', 10, false), 'long_banquet_10');
  assert.equal(hallTableType('long', 12, false), 'family_head_12', 'more chairs than a banquet seats');
  assert.equal(hallTableType('long', 8, true), 'family_head_12', 'chairs at the ends');
  assert.equal(hallTableType('long', 16, true), 'family_head_16');
  assert.equal(hallTableType('half_moon', 6, false), 'round_8');
  const [, fam] = hallTablesForEvent(hall);
  assert.equal(fam!.capacity, 14);
  const [over] = hallTablesForEvent({ ...hall, tables: [{ ...hall.tables[0]!, chairs: 15 }] });
  assert.equal(over!.table_type, 'round_12');
  assert.equal(over!.capacity, 12, 'a count above the type is capped at its most');
});

test('2 · every table lands at the venue spot and turn, in its order', () => {
  const rows = hallTablesForEvent(hall);
  assert.deepEqual(
    rows.map((r) => [r.table_label, r.sort_order, r.x_pos, r.y_pos, r.rotation_deg]),
    [
      ['Table 1', 0, 20, 30, 0],
      ['Family', 1, 50, 15, 90],
      ['Table 3', 2, null, null, 0],
    ],
  );
  assert.equal(rows[0]!.label_is_auto, true);
  assert.equal(rows[1]!.label_is_auto, false);
});

/** An empty floor: nothing drawn yet (no row, or a row of defaults). */
const EMPTY: FloorBeforeHall = { ...DEFAULT_FLOOR_PLAN };

test('3 · the room size and every door come across', () => {
  const { floor: f, replaced } = hallFloorForEvent(hall, EMPTY);
  assert.equal(f.venue_width_m, 30);
  assert.equal(f.venue_length_m, 20);
  assert.equal(f.entrance_enabled, true);
  assert.equal(f.service_entrance_enabled, true);
  assert.deepEqual(
    f.doors!.map((d) => [d.kind, d.wall, d.at]),
    [
      ['main', 'bottom', 50],
      ['service', 'top', 20],
    ],
    'two doors on one spot are one door',
  );
  assert.deepEqual(replaced, { doors: 0, tunnels: 0 }, 'an empty floor loses nothing');
  const many = hallFloorForEvent({ ...hall, doors: Array.from({ length: 60 }, (_, i) => ({ id: `d${i}`, kind: 'main' as const, wall: (['front', 'back', 'left', 'right'] as const)[i % 4]!, along: 'middle' as const })) }, EMPTY);
  assert.ok(many.floor.doors!.length <= 40);
});

test('4 · the wiring: empty floor only, both buttons, one lock-gated write that reads the hall itself', () => {
  const web = join(__dirname, '..', '..');
  const page = readFileSync(join(web, 'app/dashboard/[eventId]/seating/page.tsx'), 'utf8');
  // ↩ Read on a floor WITH tables too: it is what "Put the venue's layout back" brings back (the-venue-layout-comes-back).
  // The start itself still refuses a floor with tables on the server (`HALL_REFUSED.notEmpty`, below).
  assert.match(page, /\[\{ noSeat, chapter: seatChapter \}, bookedHall\] = await Promise\.all\(\[\s*readSeatPlanChapter\(supabase, eventId\),\s*readBookedHall\(createAdminClient\(\), eventId\)\.catch\(\(\) => null\),/, 'the hall is read in the same round as the chapter');
  assert.match(page, /venueHall=\{venueHall\}/);
  const ed = readFileSync(join(web, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /onStartFromHall: startFromHall,\s*onStartEmpty: \(\) => setHallSkipped\(true\),/);
  assert.match(ed, /fd\.set\('from_hall', '1'\);/);
  const act = readFileSync(join(web, 'app/dashboard/[eventId]/seating/actions.ts'), 'utf8');
  assert.match(act, /if \(formData\.get\('from_hall'\) === '1'\) return startFromBookedHall\(formData\);/, 'rides createTable');
  assert.doesNotMatch(act, /export async function startFromBookedHall/, 'no new server action (route budget)');
  const fn = act.slice(act.indexOf('async function startFromBookedHall('), act.indexOf('async function venueLayoutBack('));
  const lock = fn.indexOf('assertSeatingLockHeld(');
  const empty = fn.indexOf('refused: HALL_REFUSED.notEmpty');
  const read = fn.indexOf('readBookedHall(createAdminClient(), eventId)');
  const write = fn.indexOf(".from('event_tables').insert(");
  assert.ok(lock > 0 && empty > lock && read > empty && write > read, 'lock → empty floor → read the hall → write');
});

// ── 🧱 What the couple already drew stays ─────────────────────────────────────────────────────────────────────────

/** The Room step before the hall: a door with a 6 m tunnel where the venue has its Main door (front · middle = bottom 50),
 *  a door of their own on the right wall (the venue has none there) with a tunnel, a door on the foyer's wall, a door
 *  where the venue has a SERVICE door (back · left = top 20) with a tunnel — and their room, 40 × 25 m, with a foyer. */
const drawn: FloorBeforeHall = {
  ...DEFAULT_FLOOR_PLAN,
  venue_width_m: 40,
  venue_length_m: 25,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 120,
  cocktail_w: 100,
  cocktail_h: 40,
  doors: [
    { id: 'their-main', kind: 'main', room: 'hall', wall: 'bottom', at: 52, width_m: 3 },
    { id: 'their-side', kind: 'main', room: 'hall', wall: 'right', at: 40, width_m: null },
    { id: 'their-foyer', kind: 'main', room: 'second', wall: 'bottom', at: 30, width_m: null },
    { id: 'their-back', kind: 'main', room: 'hall', wall: 'top', at: 21, width_m: null },
  ],
  tunnels: [
    { id: 't-main', door_id: 'their-main', side: 'in', width_m: 3, length_m: 6 },
    { id: 't-side', door_id: 'their-side', side: 'in', width_m: 3, length_m: 4 },
    { id: 't-back', door_id: 'their-back', side: 'in', width_m: 3, length_m: 4 },
  ],
};

test('5 · their foyer door stays; their door where the venue has one keeps its tunnel; the rest is replaced and counted', () => {
  const { floor: f, replaced } = hallFloorForEvent(hall, drawn);
  const doors = floorDoorsOf({ ...DEFAULT_FLOOR_PLAN, doors: f.doors });
  assert.deepEqual(
    doors.map((d) => [d.id, d.kind, d.room, d.wall, d.at, d.widthM]),
    [
      ['their-main', 'main', 'hall', 'bottom', 50, 3],
      ['their-back', 'service', 'hall', 'top', 20, null],
      ['their-foyer', 'main', 'second', 'bottom', 30, null],
    ],
    "the venue's door at the venue's spot and kind, under the couple's id and width · the foyer door kept",
  );
  const tunnels = floorTunnelsOf({ ...DEFAULT_FLOOR_PLAN, tunnels: f.tunnels });
  assert.deepEqual(tunnels.map((t) => [t.id, t.doorId, t.lengthM]), [['t-main', 'their-main', 6]], 'the tunnel stays joined to its door');
  assert.deepEqual(replaced, { doors: 1, tunnels: 2 }, 'their side door is replaced · its tunnel and the one on a door now Service go');
  assert.equal(f.entrance_enabled, true);
  assert.equal(f.entrance_kind, 'tunnel', 'the Entrance is still a walk-through: its tunnel stayed');
  assert.equal(f.entrance_x, 50);
  assert.equal(f.entrance_y, 100);
});

test('6 · a Walk-through on the old Entrance stays on the venue Main door there, or goes with it', () => {
  const legacy: FloorBeforeHall = { ...DEFAULT_FLOOR_PLAN, entrance_enabled: true, entrance_x: 50, entrance_y: 100, entrance_kind: 'tunnel', entrance_depth_m: 4 };
  const kept = hallFloorForEvent(hall, legacy);
  assert.deepEqual(kept.floor.tunnels, [{ id: 'tunnel-entrance', door_id: 'entrance', side: 'in', width_m: 1.5, length_m: 4 }]);
  assert.equal(kept.floor.doors![0]!.id, 'entrance');
  assert.equal(kept.floor.entrance_kind, 'tunnel');
  assert.deepEqual(kept.replaced, { doors: 0, tunnels: 0 });
  const elsewhere = hallFloorForEvent(hall, { ...legacy, entrance_x: 0, entrance_y: 50 });
  assert.deepEqual(elsewhere.floor.tunnels, []);
  assert.equal(elsewhere.floor.entrance_kind, 'door', 'no ghost walk-through left on the Entrance');
  assert.deepEqual(elsewhere.replaced, { doors: 1, tunnels: 1 });
});

test('7 · a hall with no size or no doors writes no size and no door list over theirs', () => {
  const bare: HallPlan = { ...hall, room: null, doors: [] };
  const { floor: f, replaced } = hallFloorForEvent(bare, drawn);
  for (const k of ['venue_width_m', 'venue_length_m', 'doors', 'tunnels', 'entrance_enabled', 'entrance_kind', 'service_entrance_enabled'] as const) {
    assert.equal(k in f, false, `${k} is not written`);
  }
  assert.deepEqual(replaced, { doors: 0, tunnels: 0 });
  const sizeOnly = hallFloorForEvent({ ...hall, room: null }, drawn);
  assert.equal('venue_width_m' in sizeOnly.floor, false, 'their doors are matched on THEIR room when the hall has no size');
  assert.equal(sizeOnly.floor.doors![0]!.id, 'their-main');
});

/** The venue's own floor-plan review: one 30 × 20 m hall holding the thing — where `drawPlan` draws it, in percent. */
function reviewDrew(fixed: { kind: 'stage' | 'bar'; widthM: number | null; lengthM: number | null; wall: 'front' | 'back' | 'left' | 'right' | null }) {
  const read: FloorPlanRead = {
    halls: [{ name: 'Hall', written: 'HALL', box: { x: 0, y: 0, w: 30, h: 20 }, widthM: 30, lengthM: 20, from: 'written', area: false, add: true, connectsTo: null, fixed: [{ ...fixed, from: 'written', keep: true }] }],
    doors: [],
    joined: [],
    joinedOff: [],
    airwalls: [],
    notRead: [],
  };
  const d = drawPlan(read)!;
  const s = (324 - 32) / 30;
  const b = d.fixed[0]!;
  const x = (b.x - 2 - 16) / s;
  const y = (b.y - 2 - 16) / s;
  const w = (b.w + 4) / s;
  const h = (b.h + 4) / s;
  return { x: ((x + w / 2) / 30) * 100, y: ((y + h / 2) / 20) * 100, w: (w / 30) * 100, h: (h / 20) * 100 };
}

test("8 · the venue's built-in stage stands against its wall, where its own review drew it", () => {
  for (const wall of ['back', 'left', 'front'] as const) {
    const { floor: f } = hallFloorForEvent({ ...hall, fixed: [{ kind: 'stage', w: 8, l: 3, wall }] }, EMPTY);
    const drew = reviewDrew({ kind: 'stage', widthM: 8, lengthM: 3, wall });
    const got = { x: f.stage_x, y: f.stage_y, w: f.stage_w, h: f.stage_h };
    for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(got[k]! - drew[k]) < 0.2, `${wall} wall · stage_${k} ${got[k]} ≈ ${drew[k]}`);
  }
  const back = hallFloorForEvent({ ...hall, fixed: [{ kind: 'stage', w: 8, l: 3, wall: 'back' }] }, EMPTY).floor;
  assert.deepEqual([back.stage_x, back.stage_y, back.stage_w, back.stage_h], [50, 7.5, 26.7, 15], 'an 8 × 3 m stage on a 30 × 20 m back wall');
  // Read with no size: the couple's own stage — 24 % × 7 % of THEIR room (no size yet: the 20 × 30 m board) = 4.8 × 2.1 m —
  // its long side along the wall: 2.1 m of the hall's 30 m across, 4.8 m of its 20 m down.
  const side = hallFloorForEvent({ ...hall, fixed: [{ kind: 'stage', wall: 'left' }] }, EMPTY).floor;
  assert.deepEqual([side.stage_x, side.stage_y, side.stage_w, side.stage_h], [3.5, 50, 7, 24]);
  // Their stage's metres are of the room they drew, never rescaled by the hall's: 6 × 2 m in a 20 × 15 m room stays
  // 6 × 2 m in a 40 × 30 m hall (it was once 12 × 4 m — their percents read against the hall).
  const theirRoom: FloorBeforeHall = { ...EMPTY, venue_width_m: 20, venue_length_m: 15, stage_w: 30, stage_h: (2 / 15) * 100 };
  const big = hallFloorForEvent({ ...hall, room: { widthM: 40, lengthM: 30 }, fixed: [{ kind: 'stage' }] }, theirRoom).floor;
  assert.ok(Math.abs(((big.stage_w ?? 0) / 100) * 40 - 6) < 0.1, `their stage stays 6 m long (got ${((big.stage_w ?? 0) / 100) * 40})`);
  assert.ok(Math.abs(((big.stage_h ?? 0) / 100) * 30 - 2) < 0.1, `their stage stays 2 m deep (got ${((big.stage_h ?? 0) / 100) * 30})`);
  const none = hallFloorForEvent({ ...hall, fixed: [{ kind: 'pillar' }] }, EMPTY).floor;
  for (const k of ['stage_x', 'stage_y', 'stage_w', 'stage_h'] as const) assert.equal(k in none, false, 'no built-in stage: the couple’s stays');
});

test('9 · a built-in bar arrives as a booth, beside the stage, never on it', () => {
  const { bars } = hallFloorForEvent({ ...hall, fixed: [{ kind: 'stage', w: 8, l: 3 }, { kind: 'bar' }, { kind: 'bar', w: 6, l: 1, wall: 'left' }] }, EMPTY);
  assert.equal(bars.length, 2);
  for (const b of bars) {
    assert.equal(b.booth_type, 'mobile_bar');
    assert.equal(b.label, HALL_BAR_LABEL);
    assert.equal(b.zone, 'reception');
  }
  const [first, second] = bars;
  // The stage takes the back wall's middle (11–19 m); the bar (a booth's 2 × 1 m) goes to its right spot, 80 %.
  assert.deepEqual([first!.x_pos, first!.y_pos, first!.width_m, first!.length_m], [80, 2.5, 2, 1]);
  // A 6 × 1 m bar on the left wall lies along it: 1 m across the room, 6 m down it.
  assert.deepEqual([second!.x_pos, second!.y_pos, second!.width_m, second!.length_m], [1.7, 50, 1, 6]);

  // A stage longer than half its wall (12 m of a 15 m back wall) takes all three spots there: the bar goes to a side
  // wall — never back to the middle, on the stage.
  const narrow: HallPlan = { ...hall, room: { widthM: 15, lengthM: 20 }, doors: [{ id: 'd1', kind: 'main', wall: 'front', along: 'middle' }] };
  const wide = hallFloorForEvent({ ...narrow, fixed: [{ kind: 'stage', w: 12, l: 3, wall: 'back' }, { kind: 'bar' }] }, EMPTY);
  assert.equal(wide.bars.length, 1);
  assert.equal(wide.barsLeftOut, 0);
  assert.deepEqual([wide.bars[0]!.x_pos, wide.bars[0]!.y_pos, wide.bars[0]!.width_m, wide.bars[0]!.length_m], [3.3, 50, 1, 2], 'on the left wall, beside it');
  assertClear(wide, { widthM: 15, lengthM: 20 });

  // A Service door at back·right (the kitchen) is the bar's right spot: it takes the left one, never the doorway.
  const kitchen: HallPlan = { ...hall, doors: [{ id: 'd1', kind: 'main', wall: 'front', along: 'middle' }, { id: 'k', kind: 'service', wall: 'back', along: 'right' }] };
  const k = hallFloorForEvent({ ...kitchen, fixed: [{ kind: 'stage', w: 8, l: 3 }, { kind: 'bar' }] }, EMPTY);
  assert.deepEqual([k.bars[0]!.x_pos, k.bars[0]!.y_pos], [20, 2.5], 'beside the stage on its left, clear of the kitchen door');
  assertClear(k, { widthM: 30, lengthM: 20 });

  // No built-in stage: the couple's own (their default, top middle) is still the stage the bar must not stand on.
  const theirs = hallFloorForEvent({ ...kitchen, fixed: [{ kind: 'bar' }] }, EMPTY);
  assert.notEqual(theirs.bars[0]!.x_pos, 50, 'the bar stood on the couple’s own stage');
  assertClear(theirs, { widthM: 30, lengthM: 20 });

  // Four bars on one wall never stack; a bar with no free spot anywhere is left out and COUNTED, so the couple is told.
  const four = hallFloorForEvent({ ...kitchen, fixed: [{ kind: 'stage', w: 8, l: 3 }, { kind: 'bar' }, { kind: 'bar' }, { kind: 'bar' }, { kind: 'bar' }] }, EMPTY);
  assert.equal(four.bars.length + four.barsLeftOut, 4);
  assert.equal(new Set(four.bars.map((b) => `${b.x_pos}:${b.y_pos}`)).size, four.bars.length, 'two bars on one spot');
  assertClear(four, { widthM: 30, lengthM: 20 });
  const many = hallFloorForEvent({ ...narrow, fixed: [{ kind: 'stage', w: 12, l: 3 }, ...Array.from({ length: 12 }, () => ({ kind: 'bar' as const, w: 6, l: 1 }))] }, EMPTY);
  assert.ok(many.barsLeftOut > 0, 'a full hall left no bar out');
  assert.equal(many.bars.length + many.barsLeftOut, 12);
  assertClear(many, { widthM: 15, lengthM: 20 });
  assert.match(hallToldWords({ doors: 0, tunnels: 0, barsNotAdded: many.barsLeftOut }) ?? '', /built-in bars could not be added/);
});

/** Every bar stands clear of the stage, of every hall doorway's keep-clear box, and of every other bar. */
function assertClear(r: ReturnType<typeof hallFloorForEvent>, room: { widthM: number; lengthM: number }) {
  const box = { w: room.widthM, d: room.lengthM };
  const rect = (x: number, y: number, wM: number, lM: number): RectM => ({ x: (x / 100) * box.w - wM / 2, y: (y / 100) * box.d - lM / 2, w: wM, h: lM });
  const meet = (a: RectM, b: RectM) => a.x < b.x + b.w - 0.02 && b.x < a.x + a.w - 0.02 && a.y < b.y + b.h - 0.02 && b.y < a.y + a.h - 0.02;
  const f = r.floor;
  const stage = rect(f.stage_x ?? DEFAULT_FLOOR_PLAN.stage_x, f.stage_y ?? DEFAULT_FLOOR_PLAN.stage_y, ((f.stage_w ?? DEFAULT_FLOOR_PLAN.stage_w) / 100) * box.w, ((f.stage_h ?? DEFAULT_FLOOR_PLAN.stage_h) / 100) * box.d);
  const rooms = venueRoomsOf({ venue_width_m: box.w, venue_length_m: box.d });
  const doors = floorDoorsOf({ ...DEFAULT_FLOOR_PLAN, doors: f.doors }).filter((d) => d.room === 'hall');
  const bars = r.bars.map((b) => rect(b.x_pos, b.y_pos, b.width_m!, b.length_m!));
  bars.forEach((b, i) => {
    assert.ok(!meet(b, stage), `bar ${i + 1} stands on the stage`);
    for (const d of doors) assert.ok(!meet(b, doorFrontRect(rooms, d)!), `bar ${i + 1} stands in the ${d.wall} ${d.at} % doorway`);
    bars.forEach((o, j) => assert.ok(j === i || !meet(b, o), `bars ${i + 1} and ${j + 1} stack`));
  });
}

test('10 · nothing of theirs goes in silence', () => {
  assert.equal(hallToldWords({ doors: 0, tunnels: 0, barsNotAdded: 0 }), null);
  assert.equal(
    hallToldWords({ doors: 1, tunnels: 2, barsNotAdded: 1 }),
    'the venue’s doors replaced 1 door you drew · 2 tunnels you drew lost their Main door, so they were removed · the venue’s built-in bar could not be added',
  );
  assert.equal(hallToldWords({ doors: 0, tunnels: 1, barsNotAdded: 0 }), 'a tunnel you drew lost its Main door, so it was removed');
});

test('11 · the wiring: the floor is read first, its merge is written, the editor says what went', () => {
  const web = join(__dirname, '..', '..');
  const act = readFileSync(join(web, 'app/dashboard/[eventId]/seating/actions.ts'), 'utf8');
  const fn = act.slice(act.indexOf('async function startFromBookedHall('), act.indexOf('export async function deleteTable'));
  const readFloor = fn.indexOf('fetchFloorPlanMeasured(supabase, eventId)');
  const refused = fn.indexOf('refused: HALL_REFUSED.floorUnread');
  const write = fn.indexOf(".from('event_tables').insert(");
  assert.ok(readFloor > 0 && refused > readFloor && write > refused, 'read the couple’s floor → refuse an unread one → write');
  assert.match(fn, /if \(!before\.measured\) return/, 'an unread floor writes nothing');
  assert.match(fn, /const onto = hallFloorForEvent\(hall\.plan, before\.plan\);/);
  assert.match(fn, /\.upsert\(\{ event_id: eventId, \.\.\.onto\.floor,/, 'what is written is the merge onto their floor');
  assert.match(fn, /told: hallToldWords\(\{ \.\.\.onto\.replaced, barsNotAdded \}\)/, 'what of theirs went is said back');
  assert.match(fn, /b\.label === HALL_BAR_LABEL/, 'a second start never adds the bar twice');
  assert.match(fn, /let barsNotAdded = onto\.barsLeftOut;/, 'a bar with no free spot is said, not dropped');
  const ed = readFileSync(join(web, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /const told = res\.told \? ` · \$\{res\.told\}` : '';/);
  assert.match(ed, /tables'\} placed\$\{told\}`/, 'the floor note carries it');
  const reader = readFileSync(join(web, 'lib/booked-hall.server.ts'), 'utf8');
  assert.match(reader, /space_length_m, space_details'/, 'the hall reader reads the fixed things');
  assert.match(reader, /cleanDetails\('hall', pool\.space_details\)\.fixed/);
});

test('12 · the card promises only what arrives — a stage and doors only when the hall brings them', () => {
  assert.equal(hallPlacedWords({ tables: 6, stage: true, doors: true }), 'Stage, doors and 6 tables are already placed.');
  assert.equal(hallPlacedWords({ tables: 6, doors: true }), 'Doors and 6 tables are already placed.', 'a hall drawn in Spaces has no stage');
  assert.equal(hallPlacedWords({ tables: 1, stage: true }), 'Stage and 1 table are already placed.');
  assert.equal(hallPlacedWords({ tables: 1 }), '1 table is already placed.');
  const web = join(__dirname, '..', '..');
  const page = readFileSync(join(web, 'app/dashboard/[eventId]/seating/page.tsx'), 'utf8');
  assert.match(page, /stage: \(bookedHall\.plan\.fixed \?\? \[\]\)\.some\(\(f\) => f\.kind === 'stage'\)/, 'the page says whether the stage arrives');
  assert.match(page, /doors: bookedHall\.plan\.doors\.length > 0/, 'the page says whether doors arrive');
  const card = readFileSync(join(web, 'app/dashboard/[eventId]/seating/_components/seat-floor-start.tsx'), 'utf8');
  assert.match(card, /\{hallPlacedWords\(hall\)\}/);
  assert.doesNotMatch(card, />\s*Stage, doors and \{/, 'the card promises a stage and doors again, whatever the hall brings');
});
