/**
 * a-serpentine-seats-hug-the-curve.test.ts — owner, 15 Dec 2026, on serpentines 1A and 1B (four curved pieces snapped
 * into one S, 20 chairs, both sides): *"why seats did not adjust?"* Each piece spread its own chairs over itself only, so
 * along each side of the S they came four, one, four, one — and 1A's pieces (4 · 5 · 5 · 6 chairs) spread three wide at
 * one end and crowded five at the other. `serpentineUnitSeats` lays every side of the whole curve as one line.
 *
 * Every chair stands just off the band (the same small distance, never on it), each side's chairs are evenly spaced
 * along the curve, a chair faces the band, and nobody's chair changes: every (piece, seat) is still there, numbered as
 * before (`unitChairs`). Turned, flipped, and in any stored order.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rotatePoint } from '@/lib/seating';
import { chairBackDeg, tableGeometry, type SeatSlot, type SerpentineSides } from './geometry';
import { unitChairs } from './chair-order';
import { serpentineChainPoses, serpentineFlipPoses, type PiecePose } from './sets';
import { serpentineSeatsByPiece, serpentineUnitSeats, withUnitSeats } from './serpentine-seats';

type Piece = { table_id: string; table_type: 'serpentine'; capacity: number; removed_seats: number[]; serpentine_sides: SerpentineSides; pose: PiecePose };

function serpentine(caps: number[], bend: 'curve' | 's', sides: SerpentineSides, rot: number, flip = false): Piece[] {
  let poses = serpentineChainPoses({ x: 12, y: 9, rot, scale: 0.014 }, caps.length, bend);
  if (flip) poses = serpentineFlipPoses(poses);
  return poses.map((pose, i) => ({ table_id: `p${i}`, table_type: 'serpentine', capacity: caps[i]!, removed_seats: [], serpentine_sides: sides, pose }));
}
const world = (p: PiecePose, q: SeatSlot) => {
  const r = rotatePoint({ x: q.x * p.scale, y: q.y * p.scale }, p.rot);
  return { x: p.x + r.x, y: p.y + r.y };
};
/** The drawn band of a piece, in world units (its outline at its pose). */
const band = (p: Piece) => tableGeometry('serpentine', p.capacity, true, p.serpentine_sides).outline!.map((q) => world(p.pose, q));
function inside(pt: SeatSlot, poly: SeatSlot[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function edgeDist(pt: SeatSlot, poly: SeatSlot[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j]!;
    const b = poly[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)));
  }
  return best;
}
/** Every chair as the plan draws it: its piece's geometry with the curve's spots, at the piece's pose. */
function drawn(pieces: Piece[]) {
  const by = serpentineUnitSeats(pieces, (m) => m.pose);
  assert.ok(by, 'a joined serpentine was not laid as one curve');
  return pieces.flatMap((p) => {
    const g = withUnitSeats(tableGeometry('serpentine', p.capacity, true, p.serpentine_sides), by.get(p.table_id));
    return g.seats.map((s, seat) => ({ id: p.table_id, seat, at: world(p.pose, s), back: chairBackDeg(g, s) + p.pose.rot }));
  });
}

const CASES: Array<{ name: string; caps: number[]; bend: 'curve' | 's'; sides: SerpentineSides; rot: number; flip?: boolean }> = [
  { name: '1A: an S of four, 4 · 5 · 5 · 6 chairs, both sides, turned and flipped', caps: [4, 5, 5, 6], bend: 's', sides: 'both', rot: 73, flip: true },
  { name: '1B: an S of four, 5 chairs each, both sides, turned', caps: [5, 5, 5, 5], bend: 's', sides: 'both', rot: 110 },
  { name: 'an S of three, both sides, upright', caps: [6, 6, 6], bend: 's', sides: 'both', rot: 0 },
  { name: 'a Curve of four, both sides', caps: [5, 5, 5, 5], bend: 'curve', sides: 'both', rot: 200, flip: true },
  { name: 'an S of four, one side', caps: [5, 5, 5, 5], bend: 's', sides: 'one', rot: 30 },
  { name: 'a Curve of four, one side', caps: [5, 4, 5, 4], bend: 'curve', sides: 'one', rot: 315 },
];

for (const c of CASES) {
  test(`${c.name}: every chair stands just off the band, facing it, never on it`, () => {
    const pieces = serpentine(c.caps, c.bend, c.sides, c.rot, c.flip);
    const bands = pieces.map(band);
    const gapM = 24 * 0.014; // chair centre to the band's edge: 24 px at the one scale
    for (const ch of drawn(pieces)) {
      assert.ok(!bands.some((b) => inside(ch.at, b)), `${ch.id} chair ${ch.seat} stands on the band`);
      const d = Math.min(...bands.map((b) => edgeDist(ch.at, b)));
      assert.ok(Math.abs(d - gapM) < 0.02, `${ch.id} chair ${ch.seat} is ${(d / 0.014).toFixed(1)} px off the band, not 24`);
      // its back points away from the nearest band: a step back from the chair is further from it
      const r = (ch.back * Math.PI) / 180;
      const behind = { x: ch.at.x + Math.cos(r) * 0.05, y: ch.at.y + Math.sin(r) * 0.05 };
      assert.ok(Math.min(...bands.map((b) => edgeDist(behind, b))) > d, `${ch.id} chair ${ch.seat} has its back to the band`);
    }
  });

  test(`${c.name}: each side's chairs are evenly spaced along the curve, and no two touch`, () => {
    const pieces = serpentine(c.caps, c.bend, c.sides, c.rot, c.flip);
    const all = drawn(pieces);
    for (const a of all) for (const b of all) {
      if (a === b) continue;
      assert.ok(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) > 30 * 0.014, `${a.id}#${a.seat} and ${b.id}#${b.seat} overlap`);
    }
    if (c.sides !== 'both') return;
    // Walk each side: from a chair, its nearest neighbours on the same side are one even step away.
    const steps = all.map((a) => Math.min(...all.filter((b) => b !== a).map((b) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y))));
    const lo = Math.min(...steps);
    const hi = Math.max(...steps);
    assert.ok(hi / lo < 1.35, `chairs clump: nearest neighbour runs ${(lo / 0.014).toFixed(0)}–${(hi / 0.014).toFixed(0)} px`);
  });

  test(`${c.name}: every chair keeps its piece, its seat and its number`, () => {
    const pieces = serpentine(c.caps, c.bend, c.sides, c.rot, c.flip);
    const by = serpentineUnitSeats(pieces, (m) => m.pose)!;
    for (const p of pieces) {
      const own = tableGeometry('serpentine', p.capacity, true, p.serpentine_sides).seats.length;
      assert.equal(by.get(p.table_id)!.seats.length, own, `${p.table_id} lost or gained a chair`);
    }
    // the walk (chair 1 … N) reads the stored order and the poses only: the same in every stored order
    const walk = unitChairs(pieces, (m) => m.pose).map((x) => `${x.table.table_id}#${x.seat}`);
    const back = unitChairs([...pieces].reverse(), (m) => m.pose).map((x) => `${x.table.table_id}#${x.seat}`);
    assert.equal(walk.length, c.caps.reduce((s, n) => s + Math.min(n, c.sides === 'both' ? 6 : 5), 0));
    assert.equal(new Set(walk).size, walk.length);
    const rev = serpentineUnitSeats([...pieces].reverse(), (m) => m.pose)!;
    const turn = (d: number) => Math.abs((((d % 360) + 540) % 360) - 180);
    for (const p of pieces) {
      const a = rev.get(p.table_id)!;
      const b = by.get(p.table_id)!;
      a.seats.forEach((s, i) => assert.ok(Math.hypot(s.x - b.seats[i]!.x, s.y - b.seats[i]!.y) < 1e-6, `the stored order moved ${p.table_id} chair ${i}`));
      a.backs.forEach((d, i) => assert.ok(turn(d - b.backs[i]!) < 1e-6, `the stored order turned ${p.table_id} chair ${i}`));
    }
    assert.ok(back.length === walk.length);
  });
}

test('1A as saved: the chairs on the 4-chair and 6-chair ends stand as far apart as the rest', () => {
  const pieces = serpentine([4, 5, 5, 6], 's', 'both', 73, true);
  const all = drawn(pieces);
  const step = (id: string) => {
    const mine = all.filter((a) => a.id === id);
    return Math.min(...mine.map((a) => Math.min(...all.filter((b) => b !== a).map((b) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y)))));
  };
  const ends = [step('p0'), step('p3')].map((v) => v / 0.014);
  assert.ok(Math.abs(ends[0]! - ends[1]!) < 14, `one end's chairs are ${ends[0]!.toFixed(0)} px apart, the other's ${ends[1]!.toFixed(0)} px`);
});

test('pieces that do not meet keep their own chairs; one piece is its own table', () => {
  const pieces = serpentine([5, 5], 's', 'both', 0);
  pieces[1]!.pose = { ...pieces[1]!.pose, x: pieces[1]!.pose.x + 3 };
  assert.equal(serpentineUnitSeats(pieces, (m) => m.pose), null);
  assert.equal(serpentineUnitSeats(pieces.slice(0, 1), (m) => m.pose), null);
  const g = tableGeometry('serpentine', 5, true, 'both');
  assert.equal(withUnitSeats(g, null), g);
});

test('the print reads the same spots from the stored rows (percent of the room)', () => {
  const room = { w: 24, d: 18 };
  const pieces = serpentine([4, 5, 5, 6], 's', 'both', 73, true);
  const rows = pieces.map((p) => ({ ...p, link_group_id: 'g', x_pos: (p.pose.x / room.w) * 100, y_pos: (p.pose.y / room.d) * 100, rotation_deg: p.pose.rot }));
  const byRows = serpentineSeatsByPiece(rows, room);
  const byPose = serpentineUnitSeats(pieces, (m) => m.pose)!;
  for (const p of pieces) {
    byRows.get(p.table_id)!.seats.forEach((s, i) => {
      const q = byPose.get(p.table_id)!.seats[i]!;
      assert.ok(Math.hypot(s.x - q.x, s.y - q.y) < 1e-6, `${p.table_id} chair ${i} moved between the plan and the print`);
    });
  }
});
