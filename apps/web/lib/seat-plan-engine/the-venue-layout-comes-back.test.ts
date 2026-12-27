/**
 * the-venue-layout-comes-back.test.ts — ↩ "PUT THE VENUE'S LAYOUT BACK", WITH UNDO (the approved drawing of 20 Nov 2026,
 * § 10: *"'Put the venue's layout back' is a new line in ⋯, with Undo, for when a hand-changed floor goes wrong"*) — and
 * 🧱 a dragged standing piece never leaves its room.
 *
 *   1 · The venue's tables go back to its spot, turn, shape and chairs — found by name first, then in plan order, round
 *       for round and long for long. Nothing that already stands right is touched.
 *   2 · What the couple made stays: a table the venue does not have, a joined set, a serpentine (even a lone, unlinked
 *       piece), the sweetheart table (one that wears a venue table's name holds its place — never added twice). A venue
 *       table with no partner comes back, empty.
 *   3 · Nobody is moved to another table. A guest in a chair the venue's table lacks takes a free chair at the SAME
 *       table while one is left; only the real surplus — more guests than the venue's table seats — comes off.
 *   4 · The Undo's floor goes back through the Save's own parsers, and only what the hall changed.
 *   5 · The Undo is only a claim from the browser: every field is read again.
 *   6 · The Undo never takes what came since: someone seated at a table it would remove, or in a chair a table would
 *       lose, or a table joined (or a brought-back table locked) since, or a guest given a free chair locked to it since
 *       — refused, nothing written. Each guest given a free chair goes back to their own, unless they moved since.
 *   7 · One line says what happened; the ask names who loses a seat.
 *   8 · 🧱 A dragged standing table, coffee table or chair stays in the room it is let go in — hall or foyer.
 *   9 · The wiring: createTable's `from_hall` path (no new action), the lock asked first, NOBODY unseated unnamed, the
 *       Tables step's line, the sheet that names them, one lasting Undo; the drag runs `keepFloorPieceInRoom`.
 *
 * SABOTAGES (each run on the commit → red → restored with `git checkout --`, 7 Dec 2026): `moveVpart` back to the
 * bare clamp → 9 · `keepFloorPieceInRoom` returning `t` → 8 · the `pinned` refusal never firing → 9 and
 * lib/every-seat-write-asks-the-lock.test.ts · the `ask` gate never firing → 9 · the Undo's `if (blocked)` never
 * firing → 9 · `layoutUndoBlocked` blind to a table joined since → 6 · a joined set reshaped like a venue table → 2 ·
 * the toast's `lasting` dropped → 9. Review round (7 Dec 2026, each run on the commit → red → restored): the plain
 * "every chair it lacks comes off" back in place of `seatsAtFewerChairs` → 3 · `theirsAsBuilt` blind to a serpentine →
 * 2 · `layoutUndoBlocked` reading the chair a guest sits in now, not the one `reseatsBack` gives back → 6 · the bars
 * left out of `layoutBackWords` → 7 · the reseat write dropped from the put back → 9 · the `pinned` refusal blind to a
 * reseat → 9 and lib/every-seat-write-asks-the-lock.test.ts · the editor's Undo clearing its line before the lock is
 * asked → 9. On Cale-Ice's own tables (read only, every table name drawn as a 10-seat round): 31 named before, 30 now —
 * exactly the surplus — and Table 24's guest takes the free chair.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_FLOOR_PLAN } from '@/lib/seating';
import { stripComments } from '@/lib/strip-comments';
import {
  floorBeforeOf,
  floorChangedBy,
  floorFromBefore,
  hallFloorForEvent,
  hallLayoutBack,
  hallTablesForEvent,
  layoutBackAskWords,
  layoutBackWords,
  layoutUndoBlocked,
  parseLayoutBackUndo,
  reseatsBack,
  type FloorBeforeHall,
  type FloorSeat,
  type FloorTable,
  type LayoutBackUndo,
} from './hall-to-event';
import { floorPieceOf, keepFloorPieceInRoom, venueRoomsOf, type RectM, type StandingTable } from './venue-parts';
import type { ShopAreaPlan } from './plan';

const WEB = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

/** The venue's hall: Table 1 (round 10), Family (long, 14), Table 3 (round 8) — as hall-starts-the-floor's sample. */
const hallPlan: ShopAreaPlan = {
  areaId: 'pool-1',
  name: 'Grand Ballroom',
  room: { widthM: 30, lengthM: 20 },
  tables: [
    { id: 'u1', label: 'Table 1', shape: 'round', chairs: 10, chairsAtEnds: false, x: 20, y: 30, rotationDeg: 0 },
    { id: 'u2', label: 'Family', shape: 'long', chairs: 14, chairsAtEnds: true, x: 50, y: 15, rotationDeg: 90 },
    { id: 'u3', label: 'Table 3', shape: 'round', chairs: 8, chairsAtEnds: false, x: 80, y: 30, rotationDeg: 0 },
  ],
  doors: [{ id: 'd1', kind: 'main', wall: 'front', along: 'middle' }],
};
const HALL = hallTablesForEvent(hallPlan);

const table = (id: string, label: string, over: Partial<FloorTable> = {}): FloorTable => ({
  table_id: id,
  table_label: label,
  table_type: 'round_10',
  capacity: 10,
  sort_order: 0,
  x_pos: 10,
  y_pos: 10,
  rotation_deg: 0,
  removed_seats: [],
  link_group_id: null,
  locked: false,
  ...over,
});
const seat = (guest: string, tableId: string, n: number | null, over: Partial<FloorSeat> = {}): FloorSeat => ({
  guest_id: guest,
  table_id: tableId,
  seat_number: n,
  locked: false,
  placed_by: null,
  placed_at: null,
  ...over,
});

test('1 · the venue’s tables go back to its spot, turn, shape and chairs — by name, then in order; what stands right is untouched', () => {
  const floor = [
    // "Table 1" dragged across the room and turned: found by its name.
    table('t1', 'Table 1', { x_pos: 70, y_pos: 70, rotation_deg: 45, sort_order: 0 }),
    // "Family" renamed "Lolo’s" and made a 10-seat banquet: found in plan order, a long table for the long one.
    table('t2', 'Lolo’s', { table_type: 'long_banquet_10', capacity: 10, x_pos: 40, y_pos: 40, sort_order: 1 }),
    // "Table 3" already where the venue has it.
    table('t3', 'Table 3', { table_type: 'round_8', capacity: 8, x_pos: 80, y_pos: 30, sort_order: 2 }),
  ];
  const back = hallLayoutBack(HALL, floor, []);
  assert.deepEqual(
    back.moves.map((m) => [m.tableId, m.to.table_type, m.to.capacity, m.to.x_pos, m.to.y_pos, m.to.rotation_deg]),
    [
      ['t1', 'round_10', 10, 20, 30, 0],
      ['t2', 'family_head_14', 14, 50, 15, 90],
    ],
  );
  assert.deepEqual(back.moves[0]!.was, { table_type: 'round_10', capacity: 10, x_pos: 70, y_pos: 70, rotation_deg: 45, removed_seats: [] }, 'the Undo’s copy is the table as it was');
  assert.equal(back.moves.some((m) => m.tableId === 't3'), false, 'a table already at the venue’s spot is not written');
  assert.deepEqual(back.add, [], 'every venue table has its partner');
  assert.deepEqual(back.kept, []);
  assert.deepEqual(
    back.placed.map((p) => [p.tableId, p.x, p.y]),
    [
      ['t1', 20, 30],
      ['t2', 50, 15],
      ['t3', 80, 30],
    ],
    'every table now at a venue spot is said, moved or not — the editor drops an unsaved spot for each',
  );

  // A chair the couple took away comes back with the venue's table.
  const gap = hallLayoutBack(HALL, [table('t1', 'Table 1', { x_pos: 20, y_pos: 30, removed_seats: [3] })], []);
  assert.deepEqual(gap.moves.find((m) => m.tableId === 't1')?.to.removed_seats, []);
  // A turn of 360° is the venue's 0°: nothing to put back.
  const turned = hallLayoutBack(HALL, [table('t1', 'Table 1', { x_pos: 20, y_pos: 30, rotation_deg: 360 })], []);
  assert.equal(turned.moves.some((m) => m.tableId === 't1'), false);
});

test('2 · what the couple made stays; a venue table with no partner comes back, empty', () => {
  const floor = [
    table('t1', 'Table 1', { sort_order: 0 }),
    // A joined set wearing the venue's "Family" name: it holds that place as they built it — never reshaped, never added twice.
    table('j1', 'Family', { table_type: 'long_banquet_8', capacity: 8, link_group_id: 'g1', sort_order: 1 }),
    table('j2', 'Family', { table_type: 'long_banquet_8', capacity: 8, link_group_id: 'g1', sort_order: 2 }),
    // The sweetheart table: theirs, never taken as a venue table.
    table('sw', 'Sweetheart', { table_type: 'sweetheart_2', capacity: 2, sort_order: 3 }),
    // A square they added: no venue square, so it stays.
    table('sq', 'Barkada', { table_type: 'square', capacity: 8, sort_order: 4 }),
  ];
  const back = hallLayoutBack(HALL, floor, []);
  assert.deepEqual(back.moves.map((m) => m.tableId), ['t1'], 'only the venue’s own table moves');
  assert.deepEqual(back.add.map((h) => h.table_label), ['Table 3'], 'the venue’s Table 3 had no partner: it comes back');
  assert.equal(back.add[0]!.capacity, 8);
  assert.deepEqual(back.kept, ['Family', 'Sweetheart', 'Barkada'], 'a joined set counts once; theirs stay');
  assert.equal(back.placed.some((p) => p.tableId === 'j1' || p.tableId === 'sw'), false, 'what stays keeps its own spot');

  // The sweetheart table is never paired in order, even with a round table missing.
  const sw = hallLayoutBack(HALL, [table('sw', 'Sweetheart', { table_type: 'sweetheart_2', capacity: 2 })], []);
  assert.equal(sw.moves.length, 0);
  assert.equal(sw.add.length, 3);
  // A LONE serpentine (one piece of 5 seats or fewer is unlinked — `serpentinePiecesFor`) wearing "Table 3" is still
  // theirs: kept as built, holding the venue's Table 3 place, never turned into the venue's round nor added twice.
  const lone = hallLayoutBack(HALL, [table('t1', 'Table 1', { x_pos: 20, y_pos: 30 }), table('s', 'Table 3', { table_type: 'serpentine', capacity: 5 })], []);
  assert.equal(lone.moves.some((m) => m.tableId === 's'), false, 'never reshaped into the venue’s round');
  assert.deepEqual(lone.add.map((h) => h.table_label), ['Family'], 'the venue’s Table 3 is not added twice');
  assert.deepEqual(lone.kept, ['Table 3']);
  // With another name it is never paired in order either.
  const lone2 = hallLayoutBack(HALL, [table('s', 'Lolo’s', { table_type: 'serpentine', capacity: 5 })], []);
  assert.equal(lone2.moves.length, 0);
  assert.deepEqual(lone2.kept, ['Lolo’s']);
  // A round table never stands in for the long one.
  const rounds = hallLayoutBack(HALL, [table('a', 'A'), table('b', 'B'), table('c', 'C')], []);
  assert.deepEqual(rounds.moves.map((m) => [m.tableId, m.to.table_type]), [['a', 'round_10'], ['b', 'round_8']]);
  assert.deepEqual(rounds.add.map((h) => h.table_label), ['Family']);
  assert.deepEqual(rounds.kept, ['C']);
});

test('3 · nobody is moved to another table; a chair the venue’s table lacks takes a free one at the same table; only the surplus comes off', () => {
  const floor = [table('t1', 'Table 1', { table_type: 'round_12', capacity: 12 }), table('t3', 'Table 3', { table_type: 'round_10', capacity: 10, x_pos: 80, y_pos: 30 })];
  const seats = [
    // Table 1 goes from 12 chairs to 10: chairs 10 and 11 are gone, but 3 guests fit 10 chairs — both take a free chair.
    seat('g-a', 't1', 0),
    seat('g-b', 't1', 10),
    seat('g-c', 't1', 11),
    // Table 3 goes from 10 to 8 with chairs 0–5 named, and three unnumbered guests: 9 for 8 chairs, so one comes off.
    ...Array.from({ length: 6 }, (_, i) => seat(`g-3${i}`, 't3', i)),
    seat('g-x', 't3', null),
    seat('g-y', 't3', null),
    seat('g-z', 't3', null),
  ];
  const back = hallLayoutBack(HALL, floor, seats);
  assert.deepEqual(back.unseat.map((s) => s.guest_id), ['g-z'], 'only the surplus');
  assert.deepEqual(back.unseat[0], { guest_id: 'g-z', table_id: 't3', seat_number: null, locked: false, placed_by: null, placed_at: null }, 'kept to be put back by the Undo');
  assert.deepEqual(
    back.reseat,
    [
      { guest_id: 'g-b', table_id: 't1', was: 10, to: 1 },
      { guest_id: 'g-c', table_id: 't1', was: 11, to: 2 },
    ],
    'each takes the lowest free chair at their own table',
  );

  // Cale-Ice Table 24 (a round_12 with 11 guests, chairs 10 and 11 taken, one of 0–9 free) back to a venue round of 10:
  // ONE guest is the surplus; the other takes the free chair.
  const t24 = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11].map((n) => seat(`g${n}`, 't1', n));
  const cale = hallLayoutBack(HALL, [table('t1', 'Table 1', { table_type: 'round_12', capacity: 12 })], t24);
  assert.deepEqual(cale.unseat.map((s) => s.guest_id), ['g11'], 'exactly one unseated');
  assert.deepEqual(cale.reseat, [{ guest_id: 'g10', table_id: 't1', was: 10, to: 4 }], 'exactly one moved, to the free chair');

  // A guest with no chair named keeps their place first; a chair it lacks then takes what room is left.
  const mixed = hallLayoutBack(HALL, [table('t1', 'Table 1', { table_type: 'round_12', capacity: 12 })], [
    ...Array.from({ length: 8 }, (_, i) => seat(`n${i}`, 't1', i)),
    seat('loose', 't1', null),
    seat('far', 't1', 11),
  ]);
  assert.deepEqual(mixed.unseat, []);
  assert.deepEqual(mixed.reseat, [{ guest_id: 'far', table_id: 't1', was: 11, to: 8 }]);
  // Every chair of the ten taken: a chair it lacks has nowhere to go at that table — off, never to another table.
  const full = hallLayoutBack(HALL, [table('t1', 'Table 1', { table_type: 'round_12', capacity: 12 })], Array.from({ length: 12 }, (_, i) => seat(`f${i}`, 't1', i)));
  assert.deepEqual(full.unseat.map((s) => s.guest_id).sort(), ['f10', 'f11']);
  assert.deepEqual(full.reseat, []);
  // A table that keeps or gains chairs loses nobody, and moves nobody.
  const more = hallLayoutBack(HALL, [table('t1', 'Table 1', { table_type: 'round_8', capacity: 8 })], [seat('g-a', 't1', 7)]);
  assert.deepEqual(more.unseat, []);
  assert.deepEqual(more.reseat, []);
});

/** The couple's floor before: their own 40 × 25 m room, a door of theirs, a stage of their own. */
const before: FloorBeforeHall = {
  ...DEFAULT_FLOOR_PLAN,
  venue_width_m: 40,
  venue_length_m: 25,
  stage_x: 50,
  stage_y: 8,
  stage_w: 30,
  stage_h: 10,
  doors: [{ id: 'mine', kind: 'main', room: 'hall', wall: 'right', at: 40, width_m: 2 }],
  tunnels: null,
};

test('4 · the Undo’s floor goes back through the Save’s parsers — only what the hall changed', () => {
  const onto = hallFloorForEvent(hallPlan, before);
  assert.equal(floorChangedBy(onto.floor, before), true);
  const kept = floorBeforeOf(onto.floor, before);
  assert.equal(kept.venue_width_m, '40');
  assert.equal(kept.tunnels ?? null, null, 'an unsaved tunnel list stays unsaved');
  const back = floorFromBefore(JSON.parse(JSON.stringify(kept)));
  for (const k of Object.keys(onto.floor)) {
    assert.deepEqual(back[k], (before as Record<string, unknown>)[k], `${k} comes back as it was`);
  }
  assert.equal('cocktail_x' in back, false, 'a column the hall never touched is never written');
  // A floor that already is the hall's changes nothing.
  const already = { ...before, ...onto.floor } as FloorBeforeHall;
  assert.equal(floorChangedBy(onto.floor, already), false);
  // A stray key is never written.
  assert.deepEqual(floorFromBefore({ published_at: '2026-01-01', venue_width_m: '30' }), { venue_width_m: 30 });
  assert.deepEqual(floorFromBefore('venue_width_m'), {});
});

test('5 · the Undo is a claim from the browser: every field is read again', () => {
  const u = parseLayoutBackUndo({
    tables: [
      { table_id: 't1', table_type: 'round_10', capacity: 99, x_pos: 5000, y_pos: 'x', rotation_deg: -90, removed_seats: [3, 3, 70, 'a'] },
      { table_id: 't2', table_type: 'throne_1', capacity: 1, x_pos: 1, y_pos: 1, rotation_deg: 0, removed_seats: [] },
      { table_type: 'round_10', capacity: 10 },
    ],
    added: ['a1', 7, ''],
    seats: [{ guest_id: 'g1', table_id: 't1', seat_number: 2, locked: true, placed_by: null, placed_at: null }, { nope: true }],
    floor: { venue_width_m: '40', doors: null, published_at: '2026-01-01', stage_x: 5 },
    bars: ['b1', null],
    reseat: [
      { guest_id: 'g2', table_id: 't1', was: 10, to: 4 },
      { guest_id: 'g3', table_id: 't1', was: -1, to: 4 },
      { guest_id: '', table_id: 't1', was: 10, to: 4 },
      { guest_id: 'g4', table_id: 't1', was: 10.5, to: 4 },
      'g5',
    ],
  });
  assert.ok(u);
  assert.equal(u!.tables.length, 1, 'an unknown kind or a missing id is dropped');
  assert.deepEqual(u!.tables[0], { table_id: 't1', table_type: 'round_10', capacity: 10, x_pos: 900, y_pos: null, rotation_deg: 270, removed_seats: [3] });
  assert.deepEqual(u!.added, ['a1']);
  assert.deepEqual(u!.seats.map((s) => s.guest_id), ['g1']);
  assert.deepEqual(u!.floor, { venue_width_m: '40', doors: null }, 'only the hall’s columns, only strings or null');
  assert.deepEqual(u!.bars, ['b1']);
  assert.deepEqual(u!.reseat, [{ guest_id: 'g2', table_id: 't1', was: 10, to: 4 }], 'a chair is a whole number from 0; an id is a string');
  assert.deepEqual(parseLayoutBackUndo({})!.reseat, [], 'an Undo from before the reseat reads as none');
  assert.equal(parseLayoutBackUndo(null), null);
  assert.equal(parseLayoutBackUndo([]), null);
});

test('6 · the Undo never takes what came since', () => {
  const undo: LayoutBackUndo = {
    tables: [{ table_id: 't1', table_type: 'round_10', capacity: 10, x_pos: 70, y_pos: 70, rotation_deg: 0, removed_seats: [4] }],
    added: ['new3'],
    seats: [],
    reseat: [],
    floor: {},
    bars: [],
  };
  const tables = [table('t1', 'Table 1'), table('new3', 'Table 3')];
  assert.equal(layoutUndoBlocked(undo, [seat('g', 't1', 0)], tables), null, 'a seat the table keeps is fine');
  assert.match(layoutUndoBlocked(undo, [seat('g', 'new3', 0)], tables) ?? '', /a table the venue’s layout brought back/, 'a guest seated at an added table since');
  assert.match(layoutUndoBlocked(undo, [seat('g', 't1', 4)], tables) ?? '', /a table would lose/, 'a chair the couple had taken away');
  assert.match(layoutUndoBlocked(undo, [seat('g', 't1', 10)], tables) ?? '', /a table would lose/, 'a chair beyond its old count');
  const full = Array.from({ length: 10 }, (_, i) => seat(`g${i}`, 't1', null));
  assert.match(layoutUndoBlocked(undo, full, tables) ?? '', /a table would lose/, 'more people than the old table seats');
  assert.match(layoutUndoBlocked(undo, [], [table('t1', 'Table 1', { link_group_id: 'g9' }), table('new3', 'Table 3')]) ?? '', /joined or locked since/);
  assert.match(layoutUndoBlocked(undo, [], [table('t1', 'Table 1'), table('new3', 'Table 3', { locked: true })]) ?? '', /joined or locked since/);

  // A guest the put back gave a free chair counts in the chair they go back to — even one the venue’s table had and
  // the couple’s had taken away (chair 4 here): their own Undo is never refused by its own move.
  const moved: LayoutBackUndo = { ...undo, reseat: [{ guest_id: 'g10', table_id: 't1', was: 9, to: 4 }] };
  assert.equal(layoutUndoBlocked(moved, [seat('g10', 't1', 4)], tables), null, 'goes back to chair 9, which the table has');
  assert.deepEqual(reseatsBack(moved.reseat, [seat('g10', 't1', 4)]), moved.reseat);
  // Locked to the free chair since: a hand never moves a pinned guest — refused.
  assert.match(layoutUndoBlocked(moved, [seat('g10', 't1', 4, { locked: true })], tables) ?? '', /locked to it since/);
  // Moved since (another chair, another table, no seat): left where they are — and then counted where they now sit.
  assert.deepEqual(reseatsBack(moved.reseat, [seat('g10', 't1', 5)]), []);
  assert.deepEqual(reseatsBack(moved.reseat, []), []);
  assert.match(layoutUndoBlocked(moved, [seat('g10', 't1', 4, { guest_id: 'other' })], tables) ?? '', /a table would lose/, 'someone else in chair 4 since');
  // Their own chair taken since by someone else: they stay in the free chair.
  assert.deepEqual(reseatsBack(moved.reseat, [seat('g10', 't1', 4), seat('x', 't1', 9)]), []);
});

test('7 · one line says what happened; the ask names who loses a seat', () => {
  const none = { moved: 0, added: 0, kept: 0, reseated: 0, unseated: 0, bars: 0, floor: false, told: null };
  assert.equal(layoutBackWords('Grand Ballroom', { ...none, kept: 2 }), 'Your floor already has Grand Ballroom’s layout');
  assert.equal(
    layoutBackWords('Grand Ballroom', { moved: 2, added: 1, kept: 1, reseated: 2, unseated: 3, bars: 0, floor: true, told: 'the venue’s doors replaced 1 door you drew' }),
    'Grand Ballroom’s layout is back · 2 tables at the venue’s spot · 1 brought back · 1 of yours stays where it is · 2 guests moved to a free chair at the same table · 3 guests lost a seat · the venue’s doors replaced 1 door you drew',
  );
  assert.equal(
    layoutBackWords('Hall A', { ...none, moved: 1, kept: 2, reseated: 1, unseated: 1 }),
    'Hall A’s layout is back · 1 table at the venue’s spot · 2 of yours stay where they are · 1 guest moved to a free chair at the same table · 1 guest lost a seat',
  );
  // Only the venue's built-in bar came back: that is a change (with its Undo), never "already has".
  assert.equal(layoutBackWords('Grand Ballroom', { ...none, bars: 1 }), 'Grand Ballroom’s layout is back · 1 built-in bar added');
  // A bar that could not be added is said even when nothing else changed.
  assert.equal(
    layoutBackWords('Grand Ballroom', { ...none, told: 'the venue’s built-in bar could not be added' }),
    'Your floor already has Grand Ballroom’s layout · the venue’s built-in bar could not be added',
  );
  assert.equal(layoutBackAskWords(1), '1 guest loses a seat — the venue’s table has fewer chairs:');
  assert.equal(layoutBackAskWords(3), '3 guests lose a seat — the venue’s tables have fewer chairs:');
});

test('8 · 🧱 a dragged standing table, coffee table or chair stays in the room it is let go in', () => {
  // Hall 54 × 18 m with a Foyer 54 × 8 m under its front wall (the Cale-Ice sample of a-coffee-table-turns).
  const rooms = venueRoomsOf({ venue_width_m: 54, venue_length_m: 18, cocktail_enabled: true, cocktail_x: 50, cocktail_y: 100 + (4 / 18) * 100, cocktail_w: 100, cocktail_h: (8 / 18) * 100 });
  const inside = (t: StandingTable, R: RectM) => {
    const f = floorPieceOf(t);
    const xm = (t.x / 100) * 54;
    const ym = (t.y / 100) * 18;
    const e = 1e-9;
    return xm - f.w / 2 >= R.x - e && xm + f.w / 2 <= R.x + R.w + e && ym - f.l / 2 >= R.y - e && ym + f.l / 2 <= R.y + R.h + e;
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  // Let go half through the back wall: slid in, its edge on the wall; only that side moves.
  const atWall: StandingTable = { id: 'c1', x: 50, y: (17.9 / 18) * 100, kind: 'coffee' };
  assert.equal(inside(atWall, rooms.hall), false);
  const kept = keepFloorPieceInRoom(rooms, atWall);
  assert.ok(inside(kept, rooms.hall), 'the hall keeps it');
  assert.ok(near((kept.y / 100) * 18, 17.7), 'its long edge on the wall (0.6 m deep)');
  assert.equal(kept.x, atWall.x);
  // A turned coffee table on the side wall: its turned floor is what is kept inside.
  const turned: StandingTable = { id: 'c2', x: (53.9 / 54) * 100, y: 50, kind: 'coffee', rot: 90 };
  const t2 = keepFloorPieceInRoom(rooms, turned);
  assert.ok(inside(t2, rooms.hall));
  assert.ok(near((t2.x / 100) * 54, 53.7));
  assert.equal(t2.rot, 90, 'the turn is kept');
  // In the Foyer it stays in the Foyer: off the Foyer's far wall, never pulled into the hall.
  const inFoyer: StandingTable = { id: 's1', x: 30, y: (25.9 / 18) * 100 };
  const t3 = keepFloorPieceInRoom(rooms, inFoyer);
  assert.ok(inside(t3, rooms.second!), 'the Foyer keeps it');
  // Let go in no room at all (beyond the hall's side wall): into the nearer room, whole.
  const outside: StandingTable = { id: 'h1', x: 110, y: 50, kind: 'chair' };
  const t4 = keepFloorPieceInRoom(rooms, outside);
  assert.ok(inside(t4, rooms.hall));
  const belowFoyer: StandingTable = { id: 'h2', x: 20, y: (27 / 18) * 100, kind: 'chair' };
  assert.ok(inside(keepFloorPieceInRoom(rooms, belowFoyer), rooms.second!), 'past the Foyer’s far wall → the Foyer');
  // Well inside, it keeps its place to the last digit — the same object.
  const mid: StandingTable = { id: 's2', x: 33.3333, y: 44.4444 };
  assert.equal(keepFloorPieceInRoom(rooms, mid), mid);
  // A box of no size holds nothing (a free board, no room size, is gated off in the editor: `venueScaled`, test 9).
  assert.equal(keepFloorPieceInRoom({ hall: { x: 0, y: 0, w: 0, h: 0 }, second: null, box: { w: 0, d: 0 } }, outside), outside);
});

test('9 · the wiring: no new action, the lock first, nobody unseated unnamed, the Tables step’s line, one lasting Undo', () => {
  const act = read('app/dashboard/[eventId]/seating/actions.ts');
  const code = stripComments(act);
  const create = code.slice(code.indexOf('export async function createTable('), code.indexOf('export async function createTable(') + 400);
  assert.match(create, /if \(formData\.get\('from_hall'\) === '1'\) return startFromBookedHall\(formData\);/, 'rides createTable’s hall path');
  assert.match(act, /if \(formData\.get\('layout_back'\) !== null\) return venueLayoutBack\(formData\);/, 'the put back is the hall path with an intent field');
  for (const f of ['venueLayoutBack', 'undoVenueLayoutBack', 'landHallBars', 'startFromBookedHall']) {
    assert.doesNotMatch(code, new RegExp(`export async function ${f}\\(`), `${f} is not a new server action (route budget)`);
  }

  const fn = code.slice(code.indexOf('async function venueLayoutBack('), code.indexOf('async function undoVenueLayoutBack('));
  const firstWrite = fn.search(/\.from\('event_seat_assignments'\)\.delete\(|\.from\('event_tables'\)\.(update|insert)\(|\.from\('event_floor_plan'\)\.upsert\(/);
  const lock = fn.indexOf('assertSeatingLockHeld(supabase, eventId, lockId)');
  const pinned = fn.indexOf('if (pinned.length > 0) {');
  const ask = fn.indexOf('if (back.unseat.some((s) => !named.has(s.guest_id))) {');
  const asked = fn.indexOf('layoutBack: { ask: back.unseat.map(');
  assert.ok(lock > 0 && firstWrite > 0, 'the put back reads the lock and writes');
  assert.ok(pinned > lock && pinned < firstWrite, 'a locked seat refuses the put back before anything is written');
  assert.ok(ask > pinned && asked > ask && asked < firstWrite, 'anyone who would lose a seat unnamed is ASKED about — nothing written');
  assert.match(
    fn,
    /const pinned = \[\.\.\.back\.unseat, \.\.\.back\.reseat\]\.filter\(\(s\) => lockedGuests\.has\(s\.guest_id\) \|\| lockedTables\.has\(s\.table_id\)\);/,
    'a locked seat never comes off NOR changes chair',
  );
  const reseatWrite = fn.search(/\.update\(\{ seat_number: r\.to \}\)/);
  assert.ok(reseatWrite > asked, 'a guest in a chair the venue’s table lacks takes the free one given — after the lock and the ask');
  assert.match(fn, /reseat: back\.reseat,/, 'the Undo carries each reseat');
  assert.match(fn, /bars: bars\.added\.length,/, 'the line counts the bars it added');
  assert.doesNotMatch(fn, /applyReconcileForEvent/, 'a guest named as losing a seat is not quietly seated elsewhere');
  assert.match(fn, /layoutBack: \{ done: \{ words, undo, at: back\.placed \} \}/);

  const undo = code.slice(code.indexOf('async function undoVenueLayoutBack('), code.indexOf('async function landHallBars('));
  const blocked = undo.indexOf('const blocked = layoutUndoBlocked(undo, seatsNow, tablesNow);');
  const undoWrite = undo.search(/\.from\('event_tables'\)\.(delete|update)\(|\.from\('event_seat_assignments'\)\.insert\(/);
  assert.ok(blocked > 0 && undoWrite > blocked, 'the Undo checks what came since before it writes');
  assert.match(undo, /if \(blocked\) \{\s*await refreshSeatingLock\(supabase, lockId\);\s*return \{ tableId: null, hallTables: 0, refused: blocked, told: null \};\s*\}/, 'a blocked Undo is said, and writes nothing');
  assert.match(undo, /restorableSeats\(undo\.seats\.filter\(\(r\) => standing\.has\(r\.table_id\) && !noChair\.has\(r\.guest_id\)\), seatsAfter\)/, 'a seat goes back only where nobody sits now');
  assert.match(undo, /const reseats = reseatsBack\(undo\.reseat, seatsNow\);[\s\S]*\.update\(\{ seat_number: r\.was \}\)/, 'each guest given a free chair goes back to their own');
  assert.match(undo, /const floor = floorFromBefore\(undo\.floor\);/, 'the floor goes back through the Save’s parsers');

  const page = read('app/dashboard/[eventId]/seating/page.tsx');
  assert.match(page, /readBookedHall\(createAdminClient\(\), eventId\)\.catch\(\(\) => null\),/);
  assert.doesNotMatch(page, /tables\.length === 0 \? readBookedHall/, 'a floor with tables reads its hall too');

  const ed = stripComments(read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx'));
  assert.doesNotMatch(ed, /from '\.\.\/actions'/, 'the editor imports no action');
  assert.match(ed, /const layoutBackOption: PickOption\[\] =\s*venueHall && tables\.length > 0 && !isVenue \? \[\{ key: LAYOUT_BACK_KEY, label: 'Put the venue’s layout back'/);
  assert.match(ed, /\? \[\.\.\.stepParts\.filter\(\(o\) => o\.key === 'table'\), \.\.\.layoutBackOption, \.\.\.tableStepSeats\]/, 'the Tables step’s second line (then its seats: Auto arrange · Clear all seats)');
  assert.match(ed, /if \(k === LAYOUT_BACK_KEY\) return putLayoutBack\(\);/);
  const put = ed.slice(ed.indexOf('const putLayoutBack = '), ed.indexOf('const undoLayoutBack = '));
  assert.match(put, /fd\.set\('from_hall', '1'\);\s*fd\.set\('layout_back', 'put'\);\s*fd\.set\('unseat_ok', JSON\.stringify\(unseatOk\)\);/);
  assert.match(put, /runGated\(\(\) => createTable\(fd\)\)/);
  assert.match(put, /if \('ask' in lb\) return setAskLayoutBack\(lb\.ask\);/, 'the names come back to a sheet, not a write');
  assert.match(put, /setFloorNote\(\{ text: lb\.done\.words, undo: undo \? \(\) => undoLayoutBack\(undo\) : null, lasting: true \}\);/, 'ONE lasting Undo');
  assert.match(put, /takeServerSpots\(lb\.done\.at\);/, 'an unsaved spot never hides the venue’s');
  const undoEd = ed.slice(ed.indexOf('const undoLayoutBack = '), ed.indexOf('const buildDraft = '));
  assert.ok(
    undoEd.indexOf('if (!touchTakes()) return setFloorNote(') >= 0 && undoEd.indexOf('if (!touchTakes())') < undoEd.indexOf('setFloorNote(null);'),
    'with the lock gone, the Undo is kept (and said) — never cleared before the lock is asked',
  );
  const sheet = ed.slice(ed.indexOf('data-seat-layout-back-ask'), ed.indexOf('data-seat-layout-back-go'));
  assert.match(sheet, /\{layoutBackAskWords\(askLayoutBack\.length\)\} Undo puts every seat back\./);
  assert.match(sheet, /askLayoutBack\.map\(\(g\) => \(/, 'every name is listed');
  assert.match(sheet, /label="Keep my floor"/);
  assert.match(ed, /onClick=\{\(\) => putLayoutBack\(askLayoutBack\.map\(\(g\) => g\.guestId\)\)\}/, 'the press after the ask sends exactly the named');
  assert.match(ed, /lasting: floorNote\.lasting/, 'the toast carries the lasting life');

  const move = ed.slice(ed.indexOf('const moveVpart = '), ed.indexOf('const releaseVpart = '));
  assert.match(move, /const inRoom = \(o: VenuePartsState\['standing'\]\[number\]\) => \(venueScaled \? keepFloorPieceInRoom\(rooms, o\) : o\);/);
  assert.match(move, /o\.id === sel\.id \? inRoom\(\{ \.\.\.o, x: cx, y: cy \}\) : o/, 'the drag keeps a standing piece in its room');
});
