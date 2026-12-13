/**
 * a-serpentine-flips.test.ts — owner, 6 Dec 2026: *"serpentine can flip its orientation since it has a curve and we can
 * choose to flip it."* `serpentineFlipPoses` mirrors a set across the line through its two free ends.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieceEnds, serpentineBendOf, serpentineChainPoses, serpentineFlipPoses, type PiecePose } from './sets';

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const samePoint = (p: { x: number; y: number }, q: { x: number; y: number }, eps = 1e-6) => close(p.x, q.x, eps) && close(p.y, q.y, eps);
const sameEnds = (p: PiecePose, q: PiecePose) => {
  const [a1, a2] = pieceEnds(p);
  const [b1, b2] = pieceEnds(q);
  return (samePoint(a1, b1) && samePoint(a2, b2)) || (samePoint(a1, b2) && samePoint(a2, b1));
};
const reflect = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  const dx = p.x - a.x;
  const dy = p.y - a.y;
  const t = dx * ux + dy * uy;
  return { x: a.x + 2 * t * ux - dx, y: a.y + 2 * t * uy - dy };
};
const first: PiecePose = { x: 400, y: 300, rot: 30, scale: 1.3 };

test('one piece flips in place: its tips stay, it bulges the other way, twice is as it was', () => {
  const [f] = serpentineFlipPoses([first]);
  assert.ok(f);
  assert.ok(sameEnds(f!, first), 'the tips moved');
  assert.ok(close(((f!.rot - first.rot + 360) % 360), 180), 'a single piece is not turned half round');
  const [a, b] = pieceEnds(first);
  assert.ok(samePoint({ x: f!.x, y: f!.y }, reflect(first, a, b)), 'the centre is not mirrored across the tips');
  const [g] = serpentineFlipPoses([f!]);
  assert.ok(samePoint(g!, first) && close(g!.rot, first.rot), 'flipping twice is not the piece as it was');
});

for (const bend of ['curve', 's'] as const) {
  test(`a ${bend === 's' ? 'S-curve' : 'Curve'} of four is mirrored across its two ends, and stays one ${bend === 's' ? 'S-curve' : 'Curve'}`, () => {
    const set = serpentineChainPoses(first, 4, bend);
    const flipped = serpentineFlipPoses(set);
    assert.equal(flipped.length, 4);
    // Every piece is the mirror of its own: both of its ends are the reflected ends of the original.
    const lineA = pieceEnds(set[0]!).find((e) => !pieceEnds(set[1]!).some((o) => samePoint(o, e, 1e-3)))!;
    const lineB = pieceEnds(set[3]!).find((e) => !pieceEnds(set[2]!).some((o) => samePoint(o, e, 1e-3)))!;
    set.forEach((p, i) => {
      const want = pieceEnds(p).map((e) => reflect(e, lineA, lineB));
      const got = pieceEnds(flipped[i]!);
      const ok = (samePoint(got[0], want[0]!, 1e-6) && samePoint(got[1], want[1]!, 1e-6)) || (samePoint(got[0], want[1]!, 1e-6) && samePoint(got[1], want[0]!, 1e-6));
      assert.ok(ok, `piece ${i + 1} is not the mirror of itself`);
    });
    assert.ok(pieceEnds(flipped[0]!).some((e) => samePoint(e, lineA)) && pieceEnds(flipped[3]!).some((e) => samePoint(e, lineB)), 'the set’s ends moved');
    assert.equal(serpentineBendOf(flipped), bend, 'the flip changed the bend');
    const back = serpentineFlipPoses(flipped);
    back.forEach((p, i) => assert.ok(samePoint(p, set[i]!, 1e-6) && close(((p.rot - set[i]!.rot + 360) % 360) % 360, 0, 1e-6) , `flipping twice moved piece ${i + 1}`));
  });
}
