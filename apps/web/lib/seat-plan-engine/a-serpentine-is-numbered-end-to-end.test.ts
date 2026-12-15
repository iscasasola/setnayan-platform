/**
 * a-serpentine-is-numbered-end-to-end.test.ts — owner, 14 Dec 2026, on serpentine 1A (four curved pieces in one S,
 * "1 of 20"): *"That is seat number 1 but it is located at the center"*. A joined table's chairs are numbered 1 … N in
 * walking order (`unitChairs`, lib/seat-plan-engine/chair-order.ts): chair 1 at one end of the run, and every next
 * number the next chair along it, whatever order the pieces were made in and whichever way each one faces.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rotatePoint } from '@/lib/seating';
import { tableGeometry, type SerpentineSides } from './geometry';
import { chairNumbering, storedPoseM, unitChairs } from './chair-order';
import { growEndOfFirst, freeEndOfLast, pieceEnds, serpentineChainPoses, type PiecePose } from './sets';

type Piece = { table_id: string; table_type: 'serpentine'; capacity: number; removed_seats: number[]; serpentine_sides: SerpentineSides; pose: PiecePose };

const SCALE = 1.25;
/** A laid serpentine: `count` pieces of `seats` chairs, off the first piece at (400, 300). */
function serpentine(count: number, bend: 'curve' | 's', seats: number, sides: SerpentineSides, startFree: 1 | -1 = 1): Piece[] {
  return serpentineChainPoses({ x: 400, y: 300, rot: 20, scale: SCALE }, count, bend, startFree).map((pose, i) => ({
    table_id: `p${i}`,
    table_type: 'serpentine',
    capacity: seats,
    removed_seats: [],
    serpentine_sides: sides,
    pose,
  }));
}
/** A chair where the plan draws it (the linked chain's even spacing, as the editor and the print draw it). */
function chairAt(p: Piece, seat: number): { x: number; y: number } {
  const s = tableGeometry('serpentine', p.capacity, true, p.serpentine_sides).seats[seat]!;
  const r = rotatePoint({ x: s.x * p.pose.scale, y: s.y * p.pose.scale }, p.pose.rot);
  return { x: p.pose.x + r.x, y: p.pose.y + r.y };
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Every order of the pieces (the stored order a real plan could hold). */
function orders<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** The walk's properties, for one stored order of one laid serpentine. */
function assertWalks(laid: Piece[], stored: Piece[], label: string) {
  const chairs = unitChairs(stored, (m) => m.pose);
  const total = laid.reduce((n, p) => n + p.capacity, 0);
  assert.equal(chairs.length, total, `${label}: every chair is numbered once`);
  assert.equal(new Set(chairs.map((c) => `${c.table.table_id}#${c.seat}`)).size, total, `${label}: a chair is numbered twice`);

  // Chair 1 is at an end: the chair nearest one of the run's two free tips; the last chair is at the other.
  const poses = laid.map((p) => p.pose);
  const [f0, f1] = pieceEnds(poses[0]!);
  const tipA = growEndOfFirst(poses) === 1 ? f1 : f0;
  const [l0, l1] = pieceEnds(poses[poses.length - 1]!);
  const tipB = freeEndOfLast(poses) === 1 ? l0 : l1;
  const all = chairs.map((c) => chairAt(c.table as Piece, c.seat));
  const nearest = (tip: { x: number; y: number }) => all.reduce((best, p, i) => (dist(p, tip) < dist(all[best]!, tip) ? i : best), 0);
  const ends = new Set([nearest(tipA), nearest(tipB)]);
  assert.ok(ends.has(0), `${label}: chair 1 is not at an end of the run`);
  assert.ok(ends.has(total - 1), `${label}: the last chair is not at the other end`);

  // The numbers walk along the chain: piece by piece in chain order, never back to an earlier piece.
  const chainIndex = new Map(laid.map((p, i) => [p.table_id, i]));
  const along = chairs.map((c) => chainIndex.get(c.table.table_id)!);
  const forward = along[0]! <= along[along.length - 1]!;
  for (let i = 1; i < along.length; i++) {
    assert.ok(forward ? along[i]! >= along[i - 1]! : along[i]! <= along[i - 1]!, `${label}: chair ${i + 1} jumps back along the run`);
  }
  // …and each next number is a near chair: within two chair spacings (the S joint crosses the band), never across the run.
  const gaps = all.slice(1).map((p, i) => dist(p, all[i]!));
  const spacing = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]!;
  const runLength = dist(tipA, tipB);
  for (let i = 0; i < gaps.length; i++) {
    assert.ok(gaps[i]! <= 2.5 * spacing, `${label}: chair ${i + 1} → ${i + 2} is ${gaps[i]!.toFixed(0)} apart (a chair is ${spacing.toFixed(0)})`);
    assert.ok(gaps[i]! < runLength / 2, `${label}: chair ${i + 1} → ${i + 2} crosses the run`);
  }
}

for (const bend of ['s', 'curve'] as const) {
  for (const startFree of [1, -1] as const) {
    test(`a four-piece ${bend === 's' ? 'S-curve' : 'Curve'} of 20 (grown off its ${startFree === 1 ? 'right' : 'left'} tip) is numbered end to end, in every stored order`, () => {
      const laid = serpentine(4, bend, 5, 'one', startFree);
      for (const stored of orders(laid)) assertWalks(laid, stored, `${bend} · ${stored.map((p) => p.table_id).join(',')}`);
    });
  }
}

test('three pieces seated on both sides (6 a piece) walk end to end too, the inside chair with its own piece', () => {
  const laid = serpentine(3, 's', 6, 'both');
  for (const stored of orders(laid)) {
    const chairs = unitChairs(stored, (m) => m.pose);
    assert.equal(chairs.length, 18);
    const chainIndex = new Map(laid.map((p, i) => [p.table_id, i]));
    const along = chairs.map((c) => chainIndex.get(c.table.table_id)!);
    const up = along[0]! <= along[along.length - 1]!;
    for (let i = 1; i < along.length; i++) assert.ok(up ? along[i]! >= along[i - 1]! : along[i]! <= along[i - 1]!, 'a chair jumps back along the run');
    // The first piece's outer chairs start at the run's free tip.
    const poses = laid.map((p) => p.pose);
    const firstPiece = laid[along[0]!]!;
    const [a, b] = pieceEnds(firstPiece.pose);
    const isFirstOfChain = along[0] === 0;
    const tip = isFirstOfChain ? (growEndOfFirst(poses) === 1 ? b : a) : (freeEndOfLast(poses) === 1 ? a : b);
    const outer = chairs.slice(0, 5).map((c) => dist(chairAt(c.table as Piece, c.seat), tip));
    assert.ok(outer.every((d, i) => i === 0 || d > outer[i - 1]!), 'the first piece is not walked from its free tip');
  }
});

test('the owner’s 1A: the bottom piece stored first, chair 1 is no longer at its joint in the middle of the run', () => {
  const laid = serpentine(4, 's', 5, 'one');
  // The piece made first stands at the far end of the chain from the end the chain is read from.
  const stored = [laid[3]!, laid[0]!, laid[1]!, laid[2]!];
  const chairs = unitChairs(stored, (m) => m.pose);
  const one = chairAt(chairs[0]!.table as Piece, chairs[0]!.seat);
  const poses = laid.map((p) => p.pose);
  const [l0, l1] = pieceEnds(poses[3]!);
  const freeTip = freeEndOfLast(poses) === 1 ? l0 : l1;
  const joint = freeEndOfLast(poses) === 1 ? l1 : l0;
  assert.ok(dist(one, freeTip) < dist(one, joint), 'chair 1 sits at the joint, not at the run’s end');
});

test('one table keeps its own numbers; a removed chair is no number; a chair the table does not offer has none', () => {
  const round = { table_id: 'r', table_type: 'round_10' as const, capacity: 10, removed_seats: [3] };
  const n = chairNumbering([{ members: [round] }], () => null);
  assert.equal(n.of('r', 0), 0);
  assert.equal(n.of('r', 2), 2);
  assert.equal(n.of('r', 3), null, 'a removed chair has no number');
  assert.equal(n.of('r', 4), 3, 'the chair after a removed one is the next number');
  assert.equal(n.of('r', 10), null);
  assert.equal(n.of('r', null), null);
});

test('a joined set of long tables runs along its first table, a table turned against the run read from its far end', () => {
  const t = (id: string, x: number, rot: number) => ({ table_id: id, table_type: 'long_banquet_8' as const, capacity: 8, removed_seats: [], pose: { x, y: 0, rot, scale: 1 } });
  // Stored out of order; the middle table is turned half round.
  const stored = [t('a', 0, 0), t('c', 400, 0), t('b', 200, 180)];
  const chairs = unitChairs(stored, (m) => m.pose);
  assert.deepEqual([...new Set(chairs.map((c) => c.table.table_id))], ['a', 'b', 'c'], 'the tables are not read along the run');
  // Table b, turned: its bottom row (4…7) reads first, from its far end, then its top row.
  assert.deepEqual(chairs.filter((c) => c.table.table_id === 'b').map((c) => c.seat), [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(chairs.filter((c) => c.table.table_id === 'a').map((c) => c.seat), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('a piece with no spot on the plan keeps the stored order (nothing is guessed)', () => {
  const laid = serpentine(3, 's', 5, 'one');
  const stored = [laid[2]!, laid[0]!, laid[1]!];
  const chairs = unitChairs(stored, (m) => (m.table_id === 'p0' ? null : m.pose));
  assert.deepEqual(chairs.slice(0, 5).map((c) => `${c.table.table_id}#${c.seat}`), ['p2#0', 'p2#1', 'p2#2', 'p2#3', 'p2#4']);
});

test('the stored spot reads as metres of the room; a missing spot is none', () => {
  assert.deepEqual(storedPoseM({ x_pos: 50, y_pos: '25', rotation_deg: 90 }, { w: 20, d: 40 }), { x: 10, y: 10, rot: 90, scale: storedPoseM({ x_pos: 0, y_pos: 0 }, { w: 1, d: 1 })!.scale });
  assert.equal(storedPoseM({ x_pos: null, y_pos: 10 }, { w: 20, d: 30 }), null);
});
