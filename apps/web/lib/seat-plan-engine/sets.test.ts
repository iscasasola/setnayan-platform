/**
 * 🔒 A JOINED SET IS ONE TABLE, AND A SERPENTINE IS ONE TABLE THAT GROWS (seat plan BUILD-PLAN § 4 row 5 · DECISION_LOG
 * 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", rulings 4–6 · drawing `prototypes/seat_plan_simple_2026-12-02`).
 *
 * What fails here if somebody breaks it:
 *   · a set of joined tables (or a serpentine) takes a 21st seat, or a set already past 20 in stored data is trimmed;
 *   · seats in a set differ by more than one between its tables;
 *   · a serpentine of any number of pieces stops reading as ONE table (one name, one count);
 *   · a serpentine stops growing a piece at seat 6, 11 and 16 (one side) / 7, 13 and 19 (both sides), or keeps an empty
 *     end piece when seats are taken away;
 *   · a serpentine's pieces overlap each other, or a piece is placed over another table or past the wall;
 *   · the side choice stops being read by the one geometry (2D, print and 3D draw the chairs from it).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkPlacement, groupTablesIntoUnits, metricScale, type EventTableRow, type WorldPose } from '../seating';
import { serpentineChairs } from '../seating-3d';
import {
  SET_SEAT_CAP,
  evenSeats,
  joinCapRefusal,
  orderSerpentineChain,
  pieceEnds,
  planUnitResize,
  planUnitSeats,
  seatCapRefusal,
  serpentineBendOf,
  serpentineChainPoses,
  serpentineChairSplit,
  serpentineFitProblem,
  serpentineGrowPoses,
  serpentinePiecesFor,
  setMemberChairs,
  tableGeometry,
  unitKindOf,
  unitSeats,
  type PiecePose,
} from './index';

const SCALE = 100 * metricScale('serpentine', 5); // centimetres per geometry px

test('a set of joined tables never takes a 21st seat', () => {
  assert.equal(SET_SEAT_CAP, 20);
  for (const kind of ['set', 'serpentine', 'single'] as const) {
    assert.equal(seatCapRefusal(19, 20, kind), null, `${kind}: 20 is allowed`);
    const why = seatCapRefusal(20, 21, kind);
    assert.ok(why && /up to 20/.test(why), `${kind}: the 21st seat is refused with the reason`);
  }
  assert.ok(joinCapRefusal(12, 9)?.includes('21'), 'a join past 20 says how many it would seat');
  assert.equal(joinCapRefusal(12, 8), null);
});

test('a set already over 20 in stored data is kept as it is: it never grows, and nothing is trimmed', () => {
  // Kept: asking for the same count (a re-spread) or fewer is allowed; more is refused.
  assert.equal(seatCapRefusal(22, 22, 'set'), null);
  assert.equal(seatCapRefusal(22, 21, 'set'), null);
  assert.match(seatCapRefusal(22, 23, 'set') ?? '', /already seats 22/);
  // Its 22 seated guests all keep a chair when the set is spread again at 22.
  const members = [
    { tableId: 'a', chairs: 11 },
    { tableId: 'b', chairs: 11 },
  ];
  const seated = Array.from({ length: 22 }, (_, i) => ({ guest_id: `g${i}`, table_id: i < 12 ? 'a' : 'b', seat_number: i < 12 ? i : i - 12 }));
  const plan = planUnitSeats(members, seated);
  assert.deepEqual(plan.unseat, [], 'nobody is unseated');
  assert.equal(plan.moves.length, 1, 'only the twelfth guest at a moves, to the free chair at b');
});

test('seats in a set differ by at most one between its tables, the extras on the first', () => {
  assert.deepEqual(evenSeats(20, 3), [7, 7, 6]);
  assert.deepEqual(evenSeats(13, 3), [5, 4, 4]);
  for (let total = 1; total <= SET_SEAT_CAP; total++) {
    for (let n = 1; n <= Math.min(total, 6); n++) {
      const s = evenSeats(total, n);
      assert.equal(s.reduce((a, b) => a + b, 0), total);
      assert.ok(Math.max(...s) - Math.min(...s) <= 1, `${total} over ${n}: ${s.join('·')}`);
      assert.ok(s.every((x, i) => i === 0 || x <= s[i - 1]!), 'the extra seats go to the first tables');
    }
  }
  // A long table keeps its own chairs (its size and joints don't move) and sets aside the ones past its share.
  const chairs = setMemberChairs(
    [
      { table_id: 'a', table_type: 'long_banquet_8', capacity: 8 },
      { table_id: 'b', table_type: 'long_banquet_8', capacity: 8 },
      { table_id: 'c', table_type: 'long_banquet_6', capacity: 6 },
    ],
    evenSeats(20, 3),
  )!;
  assert.deepEqual(chairs.map((c) => c.chairs), [7, 7, 6]);
  assert.deepEqual(chairs[0]!.removed_seats, [7]);
  assert.deepEqual(unitSeats(chairs), 20);
});

const piece = (id: string, i: number, label = 'Table 4'): EventTableRow => ({
  table_id: id,
  public_id: id,
  event_id: 'e',
  table_label: label,
  table_type: 'serpentine',
  capacity: 5,
  sort_order: i,
  x_pos: null,
  y_pos: null,
  link_group_id: 'g',
  link_group_label: 'Table 4',
});

test('a serpentine is one table to people: one name and one count, for any number of pieces', () => {
  for (let n = 1; n <= 4; n++) {
    const pieces = Array.from({ length: n }, (_, i) => ({ ...piece(`p${i}`, i), link_group_id: n > 1 ? 'g' : null }));
    const units = groupTablesIntoUnits(pieces);
    assert.equal(units.length, 1, `${n} pieces are one table`);
    assert.equal(units[0]!.label, 'Table 4');
    assert.equal(units[0]!.capacity, 5 * n, 'one count: every piece’s seats together');
    assert.equal(unitKindOf(pieces), 'serpentine');
  }
  // The plan draws one badge and one count on the first piece only (seating-editor `quietPiece`).
  const editor = readFileSync(join(__dirname, '../../app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(editor, /const quietPiece = !!serpUnit && serpUnit\.members\.length > 1 && serpUnit\.lead\.table_id !== t\.table_id;/);
  assert.match(editor, /members\.slice\(1\)\.forEach\(\(m\) => quiet\.add\(m\.table_id\)\)/);
});

test('a serpentine grows a piece at seat 6, 11 and 16 (one side), 7, 13 and 19 (both sides)', () => {
  const one = [1, 5, 6, 10, 11, 15, 16, 20].map((s) => serpentinePiecesFor(s, 'one'));
  assert.deepEqual(one, [1, 1, 2, 2, 3, 3, 4, 4]);
  const both = [6, 7, 12, 13, 18, 19, 20].map((s) => serpentinePiecesFor(s, 'both'));
  assert.deepEqual(both, [1, 2, 2, 3, 3, 4, 4]);
  // and its seats spread over its pieces: 13 → 5·4·4 (the drawing's own example)
  assert.deepEqual(evenSeats(13, serpentinePiecesFor(13)), [5, 4, 4]);
});

test('a serpentine drops its EMPTY end piece when seats are taken away, moving nobody out of the table', () => {
  // 11 seats on 3 pieces (4·4·3), 7 seated from the start; down to 10 → 2 pieces (5·5).
  const seated = [
    ...[0, 1, 2, 3].map((s) => ({ guest_id: `a${s}`, table_id: 'p0', seat_number: s })),
    ...[0, 1, 2].map((s) => ({ guest_id: `b${s}`, table_id: 'p1', seat_number: s })),
  ];
  const plan = planUnitSeats(
    [
      { tableId: 'p0', chairs: 5 },
      { tableId: 'p1', chairs: 5 },
      { tableId: 'p2', chairs: 0 },
    ],
    seated,
  );
  assert.deepEqual(plan.moves, [], 'nobody sat at the end piece, so nobody moves');
  assert.deepEqual(plan.unseat, []);
  // Someone at the end piece moves up into a free chair of the same table — never off it.
  const withEnd = planUnitSeats(
    [
      { tableId: 'p0', chairs: 5 },
      { tableId: 'p1', chairs: 0 },
    ],
    [{ guest_id: 'z', table_id: 'p1', seat_number: 2 }],
  );
  assert.deepEqual(withEnd.moves, [{ guest_id: 'z', table_id: 'p0', seat: 0 }]);
  // A locked seat is never moved: the change is refused.
  assert.equal(planUnitSeats([{ tableId: 'p0', chairs: 5 }, { tableId: 'p1', chairs: 0 }], [{ guest_id: 'z', table_id: 'p1', seat_number: 0, locked: true }]).refusedLocked, true);
  // Seating more people fills from the first piece on.
  const more = planUnitSeats([{ tableId: 'p0', chairs: 3 }, { tableId: 'p1', chairs: 3 }], [{ guest_id: 'x', table_id: 'p0', seat_number: 0 }], ['n1', 'n2']);
  assert.deepEqual(more.seats.map((s) => [s.table_id, s.seat]), [['p0', 1], ['p0', 2]]);
});

test('a serpentine’s pieces meet end to end, never overlap, and the oracle refuses a piece over another table or the wall', () => {
  const first: PiecePose = { x: 1200, y: 1500, rot: 0, scale: SCALE };
  for (const bend of ['curve', 's'] as const) {
    const poses = serpentineChainPoses(first, 4, bend);
    for (let i = 1; i < poses.length; i++) {
      const gap = Math.min(...pieceEnds(poses[i - 1]!).flatMap((a) => pieceEnds(poses[i]!).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
      assert.ok(gap < 0.5, `${bend}: piece ${i} meets the one before it (${gap.toFixed(2)} cm)`);
    }
    assert.equal(serpentineBendOf(poses), bend);
    const world: WorldPose[] = poses.map((p, i) => ({ ...p, tableId: `p${i}`, linkGroupId: 'g', shape: 'serpentine', capacity: 6 }));
    for (const w of world) assert.ok(checkPlacement(w, { others: world, zones: [] }, { gapPx: 120 }).valid, `${bend}: ${w.tableId} overlaps nothing`);
    // Grown from three pieces, the fourth lands where the whole chain says it does.
    const grown = serpentineGrowPoses(poses.slice(0, 3), 1, bend)[0]!;
    assert.ok(Math.hypot(grown.x - poses[3]!.x, grown.y - poses[3]!.y) < 0.01);
    // Pieces handed over in any order come back end to end.
    const shuffled = [poses[2]!, poses[0]!, poses[3]!, poses[1]!].map((p, i) => ({ ...p, i }));
    assert.deepEqual(orderSerpentineChain(shuffled).map((p) => p.i), [1, 3, 0, 2]);
    // Fits in an open room…
    assert.equal(serpentineFitProblem(world, [], [], 120, { width: 2400, height: 3000 }), null);
  }
  // …but never over another table, and never past the wall.
  const poses = serpentineChainPoses(first, 2, 'curve');
  const world: WorldPose[] = poses.map((p, i) => ({ ...p, tableId: `p${i}`, linkGroupId: 'g', shape: 'serpentine', capacity: 6 }));
  const round: WorldPose = { tableId: 'r', linkGroupId: null, shape: 'round', capacity: 10, x: poses[1]!.x, y: poses[1]!.y, rot: 0, scale: 100 * metricScale('round_10', 10) };
  assert.match(serpentineFitProblem(world, [round], [], 120, null) ?? '', /No room/);
  assert.match(serpentineFitProblem(world, [], [], 0, { width: poses[0]!.x + 10, height: 3000 }) ?? '', /wall/);
});

test('one side or both: the ONE chair rule the plan, the print and the 3D room read', () => {
  assert.deepEqual(serpentineChairSplit(5, 'one'), [5, 0]);
  assert.deepEqual(serpentineChairSplit(6, 'both'), [5, 1]);
  assert.deepEqual(serpentineChairSplit(9, 'one'), [5, 0], 'one side holds 5 a piece');
  assert.equal(tableGeometry('serpentine', 5).seats.length, 5);
  assert.equal(tableGeometry('serpentine', 6, false, 'both').seats.length, 6);
  assert.equal(serpentineChairs(6, false, 'both').length, 6, '3D seats the same six');
  assert.equal(serpentineChairs(5).length, 5);
});

test('the ONE plan the server writes: the cap, the even split, the grown pieces, the dropped end — and its refusals', () => {
  const longs = (n: number, cap = 8) => Array.from({ length: n }, (_, i) => ({ table_id: `t${i}`, table_type: 'long_banquet_8' as const, capacity: cap, removed_seats: [] as number[] }));
  // A set of 3 to 20 → 7 · 7 · 6, every table keeping its 8 chairs.
  const set = planUnitResize(longs(3), [], 20);
  assert.ok('slots' in set);
  assert.deepEqual(set.slots.map((x) => x.chairs), [7, 7, 6]);
  assert.deepEqual(set.slots.map((x) => x.write!.capacity), [8, 8, 8]);
  // The 21st seat is refused; a set already at 22 is kept (same count) and can't grow.
  assert.ok('refusedWhy' in planUnitResize(longs(3, 6), [], 21), 'a set of 18 never takes a 21st seat');
  assert.ok('slots' in planUnitResize(longs(3, 8), [], 22, { current: 22 }));
  assert.ok('refusedWhy' in planUnitResize(longs(3, 8), [], 23, { current: 22 }));
  // A serpentine of one piece to 6 seats needs ONE new piece placed; without it the change is refused.
  const one = [{ table_id: 's0', table_type: 'serpentine' as const, capacity: 5, removed_seats: [] as number[] }];
  assert.ok('refusedWhy' in planUnitResize(one, [], 6));
  const grown = planUnitResize(one, [], 6, { newPieces: 1 });
  assert.ok('slots' in grown && grown.add === 1 && grown.keepLinked);
  assert.deepEqual(grown.slots.map((x) => x.chairs), [3, 3]);
  // Both sides: 7 seats is still one piece away from 2 (6 a piece).
  const both = planUnitResize(one, [], 7, { sides: 'both', newPieces: 1 });
  assert.ok('slots' in both && both.sides === 'both' && both.slots[0]!.write!.serpentine_sides === 'both');
  // Down from 2 pieces to 5 seats: the empty end piece is dropped, the serpentine is one plain piece again.
  const two = [one[0]!, { ...one[0]!, table_id: 's1', capacity: 3 }];
  const shrunk = planUnitResize(two, [{ guest_id: 'g', table_id: 's0', seat_number: 0 }], 5);
  assert.ok('slots' in shrunk);
  assert.deepEqual(shrunk.drop, ['s1']);
  assert.equal(shrunk.keepLinked, false);
  // Someone in a seat that would go: refused with the words; a locked seat that would move: refused as locked.
  assert.match(String((planUnitResize(two, [{ guest_id: 'g', table_id: 's1', seat_number: 2 }, ...['a', 'b', 'c', 'd', 'e'].map((g, i) => ({ guest_id: g, table_id: 's0', seat_number: i }))], 5) as { refusedWhy: string }).refusedWhy), /Take them off first/);
  assert.ok('refusedLocked' in planUnitResize(two, [{ guest_id: 'g', table_id: 's1', seat_number: 0, locked: true }], 5));
});
