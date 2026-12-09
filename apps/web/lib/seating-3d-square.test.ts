/**
 * 🟦 A SQUARE TABLE IS A SQUARE IN EVERY 3D ROOM (owner 2 Dec 2026, "Yes, both" — DECISION_LOG "SEAT PLAN: EVERY ROOM
 * PART HAS A SIZE, AND A SQUARE TABLE"; changelog.d/seat-plan-tables-step.md promised it "drawn the same way in 2D, in
 * the 3D room, in print, in the guest's wayfinding map").
 *
 * The fault, measured: the 3D's own `shapeHintFor` was a prefix list (round / long_banquet / family_head / sweetheart)
 * that fell through to 'serpentine', so a Square 8 stood in the couple's 3D room, the guest's 3D venue and the 3D demo
 * as one serpentine piece with five chairs on a curve.
 *
 * What fails here if somebody breaks it:
 *   · any catalogue type the 3D reads as another shape than the catalogue (the 2D plan's, the print's);
 *   · a Square 8 without its chairs on four sides, or a chair on it turned toward a corner instead of its own edge;
 *   · a 3D reader of a table row that stops reading the shape through the 3D's `shapeHintFor`.
 * Sabotage that goes red: drop the `isCoupleTableType` line from `shapeHintFor` in lib/seating-3d.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TABLE_TYPE_CATALOG, shapeHintFor as catalogueShapeHint, squareSideCounts, tableGeometry, M_PER_PX } from '@/lib/seat-plan-engine/geometry';
import { stripComments } from '@/lib/strip-comments';
import { chairLocalPositions, shapeHintFor, tableDims, venueSceneTable } from './seating-3d';

const WEB = join(__dirname, '..');
const code = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
/** An angle folded into (−π, π]. */
const fold = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

test('every catalogue table type is the same shape in the 3D room as in the catalogue (2D, print, map)', () => {
  for (const { type, shapeHint } of TABLE_TYPE_CATALOG) {
    assert.equal(shapeHintFor(type), shapeHint, `${type}: the 3D draws a ${shapeHintFor(type)}, the catalogue a ${shapeHint}`);
    assert.equal(shapeHintFor(type), catalogueShapeHint(type), `${type}: the 3D and the engine read two shapes`);
  }
  // A string outside the catalogue (a stale demo value) still reads by its prefix, as before.
  assert.equal(shapeHintFor('round_6'), 'round');
  assert.equal(shapeHintFor('long_banquet_12'), 'long_banquet');
});

test('a Square 8 stands with two chairs on each of its four sides, each square to its own edge', () => {
  assert.equal(shapeHintFor('square'), 'square', 'a Square is drawn as another shape in 3D');
  const dims = tableDims('square', 8);
  assert.equal(dims.round, false);
  assert.ok(Math.abs(dims.w - dims.d) < 1e-9, 'a Square top is not square');
  const chairs = chairLocalPositions('square', 8);
  assert.equal(chairs.length, 8);
  const half = dims.w / 2;
  const side = (c: { x: number; z: number }) =>
    Math.abs(c.x) > half ? (c.x > 0 ? 'right' : 'left') : c.z < 0 ? 'top' : 'bottom';
  const count = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const c of chairs) count[side(c)] += 1;
  const [top, right, bottom, left] = squareSideCounts(8);
  assert.deepEqual(count, { top, right, bottom, left }, 'the chairs are not on the four sides the 2D plan puts them');
  assert.deepEqual(count, { top: 2, right: 2, bottom: 2, left: 2 });
  // The gaze (faceY: 0 looks down +z) points straight across the table from each chair's own edge.
  const gaze = { top: 0, right: -Math.PI / 2, bottom: Math.PI, left: Math.PI / 2 };
  for (const c of chairs) {
    const want = gaze[side(c)];
    assert.ok(Math.abs(fold(c.faceY - want)) < 1e-9, `a ${side(c)} chair at (${c.x.toFixed(2)}, ${c.z.toFixed(2)}) looks ${c.faceY}, not across its edge`);
  }
  // The same spots the 2D plan draws (plan y → world z), at the one scale.
  const g = tableGeometry('square', 8);
  chairs.forEach((c, i) => assert.ok(Math.abs(c.x - g.seats[i]!.x * M_PER_PX) < 1e-9 && Math.abs(c.z - g.seats[i]!.y * M_PER_PX) < 1e-9));
});

test('the guest’s 3D venue, the couple’s 3D room and the 3D demo all read the shape through the 3D’s own reader', () => {
  // The guest's walk: a published scene table becomes the room's table here.
  assert.equal(venueSceneTable({ id: 'S89T-1', type: 'square', capacity: 8, xPct: 50, yPct: 50, rotationDeg: 0, removedSeats: [] }).shape, 'square');
  assert.match(code('app/[slug]/venue/_components/guest-venue-3d.tsx'), /scene\.tables\.map\(venueSceneTable\)|venueSceneTable\)/, 'the guest’s venue no longer builds its tables through venueSceneTable');
  for (const f of ['app/dashboard/[eventId]/seating/lab/_components/seating-room.tsx', 'app/_actions/plan3d-demo-actions.ts']) {
    const src = code(f);
    assert.match(src, /shape: shapeHintFor\(t\.table_type\)/, `${f} no longer reads the table's shape`);
    assert.match(src, /shapeHintFor,?[\s\S]*?\} from '@\/lib\/seating-3d'/, `${f} reads its shape from somewhere else than the 3D's reader`);
  }
});
