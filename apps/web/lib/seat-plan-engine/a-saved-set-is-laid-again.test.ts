/**
 * 📏 A JOINED SET SAVED BEFORE THE ONE SCALE IS LAID AGAIN, AND A SET THAT FITS IS NEVER MOVED (owner 5 Dec 2026).
 *
 * Before `M_PER_PX` a serpentine piece drew at 0.009855 m a px and a Long banquet 8 at 0.011404; a joined set saved each
 * piece's own spot at that scale. At the one scale (0.014) those pieces grow, so the saved spots run into each other.
 * `relayJoinedSets` lays such a set again with the engine's own joins; the editor draws the result and marks it unsaved.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { M_PER_PX, pieceEnds, relayJoinedSets, serpentineChainPoses, tableGeometry, type RelayRow } from '@/lib/seat-plan-engine';

const ROOM = { w: 20, d: 30 };
const OLD_SERPENTINE_SCALE = 0.788382 / 80; // the band's old inner radius over its 80 px
const OLD_BANQUET_8_SCALE = 2.6 / 228; // the old 2.6 m footprint over a Long banquet 8's 228 px box
const pct = (xM: number, yM: number) => ({ x_pos: (xM / ROOM.w) * 100, y_pos: (yM / ROOM.d) * 100 });
const metres = (p: { x: number; y: number }) => ({ x: (p.x / 100) * ROOM.w, y: (p.y / 100) * ROOM.d });
const halfTop = (cap: number, scale: number) => (tableGeometry('long_banquet', cap).hub.w / 2) * scale;

function banquetRun(scale: number, id: string): RelayRow[] {
  const step = 2 * halfTop(8, scale);
  return [0, 1, 2].map((i) => ({ table_id: `${id}${i}`, table_type: 'long_banquet_8' as const, capacity: 8, link_group_id: id, rotation_deg: 0, ...pct(6 + i * step, 10) }));
}
function serpentine(scale: number, id: string): RelayRow[] {
  return serpentineChainPoses({ x: 10, y: 20, rot: 30, scale }, 3, 'curve').map((p, i) => ({
    table_id: `${id}${i}`, table_type: 'serpentine' as const, capacity: 5, link_group_id: id, rotation_deg: p.rot, ...pct(p.x, p.y),
  }));
}

test('1 · an old banquet-8 run comes out flush end to end, about its middle, with no overlap', () => {
  const rows = banquetRun(OLD_BANQUET_8_SCALE, 'b');
  const moved = relayJoinedSets(rows, ROOM);
  assert.ok(Object.keys(moved).length >= 2, 'the old run was not laid again');
  const at = rows.map((r) => metres(moved[r.table_id] ?? { x: Number(r.x_pos), y: Number(r.y_pos) }));
  const top = 2 * halfTop(8, M_PER_PX);
  for (let i = 1; i < at.length; i++) {
    assert.ok(Math.abs(at[i]!.x - at[i - 1]!.x - top) < 1e-6, `tables ${i - 1} and ${i} are ${(at[i]!.x - at[i - 1]!.x).toFixed(3)} m apart, the tops need ${top.toFixed(3)}`);
    assert.ok(Math.abs(at[i]!.y - 10) < 1e-6, 'the run left its line');
  }
  const was = (metres({ x: Number(rows[0]!.x_pos), y: 0 }).x + metres({ x: Number(rows[2]!.x_pos), y: 0 }).x) / 2;
  assert.ok(Math.abs((at[0]!.x + at[2]!.x) / 2 - was) < 1e-6, 'the run’s middle moved');
});

test('2 · an old 3-piece serpentine comes out as the same chain at the one scale, its ends meeting', () => {
  const rows = serpentine(OLD_SERPENTINE_SCALE, 's');
  const moved = relayJoinedSets(rows, ROOM);
  assert.equal(moved['s0'], undefined, 'the first piece moved');
  const want = serpentineChainPoses({ x: 10, y: 20, rot: 30, scale: M_PER_PX }, 3, 'curve');
  rows.forEach((r, i) => {
    const got = metres(moved[r.table_id] ?? { x: Number(r.x_pos), y: Number(r.y_pos) });
    assert.ok(Math.hypot(got.x - want[i]!.x, got.y - want[i]!.y) < 1e-6, `piece ${i} is not where the chain lays it`);
  });
  for (let i = 1; i < want.length; i++) {
    const gap = Math.min(...pieceEnds(want[i - 1]!).flatMap((a) => pieceEnds(want[i]!).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
    assert.ok(gap < 1e-6, `pieces ${i - 1} and ${i} do not meet`);
  }
  // an S-curve is read the same way
  const sRows = serpentineChainPoses({ x: 10, y: 20, rot: 0, scale: OLD_SERPENTINE_SCALE }, 3, 's').map((p, i) => ({
    table_id: `z${i}`, table_type: 'serpentine' as const, capacity: 5, link_group_id: 'z', rotation_deg: p.rot, ...pct(p.x, p.y),
  }));
  const sMoved = relayJoinedSets(sRows, ROOM);
  const sWant = serpentineChainPoses({ x: 10, y: 20, rot: 0, scale: M_PER_PX }, 3, 's');
  sRows.forEach((r, i) => {
    const got = metres(sMoved[r.table_id] ?? { x: Number(r.x_pos), y: Number(r.y_pos) });
    assert.ok(Math.hypot(got.x - sWant[i]!.x, got.y - sWant[i]!.y) < 1e-6, `S piece ${i} is not where the chain lays it`);
  });
});

test('3 · a set that already fits at the one scale, a lone table and a bent set are never moved', () => {
  assert.deepEqual(relayJoinedSets(banquetRun(M_PER_PX, 'b'), ROOM), {});
  assert.deepEqual(relayJoinedSets(serpentine(M_PER_PX, 's'), ROOM), {});
  assert.deepEqual(relayJoinedSets([{ table_id: 'r', table_type: 'round_10', capacity: 10, link_group_id: null, x_pos: 50, y_pos: 50 }], ROOM), {});
  // a set that is not one straight run is left as it is, never guessed at
  const bent = banquetRun(OLD_BANQUET_8_SCALE, 'k').map((r, i) => (i === 2 ? { ...r, y_pos: Number(r.y_pos) + 10 } : r));
  assert.deepEqual(relayJoinedSets(bent, ROOM), {});
});

test('4 · the editor draws the healed spots and marks them unsaved like a drag; nothing is written on load', () => {
  const ed = readFileSync(join(__dirname, '..', '..', 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /const relaid = relayJoinedSets\(tablesProp, roomM\);/, 'the editor does not lay old sets again on load');
  assert.match(ed, /relaidIdsRef\.current = Object\.keys\(relaid\);\s*return \{ \.\.\.saved, \.\.\.relaid \};/, 'the first paint does not draw the healed spots');
  assert.match(ed, /if \(!canEdit \|\| relaidIdsRef\.current\.length === 0\) return;\s*setDirty\(\(d\) => new Set\(\[\.\.\.d, \.\.\.relaidIdsRef\.current\]\)\);/, 'the healed pieces are not marked unsaved for Save, Done or leaving');
  // the auto-place pass keeps them, and reads the rows again, so a saved set needs nothing
  // (it reads the set as drawn, in the room as it is now — a-serpentine-stays-welded-when-the-room-changes.test.ts)
  assert.match(ed, /const relaid = relayJoinedSets\(drawnRows, roomM, venueScaled\);[\s\S]{0,400}setPositions\(\(prev\) => \{[\s\S]{0,600}placed\[t\.table_id\] = relaid\[t\.table_id\] \?\? kept \?\? \{ x: Number\(t\.x_pos\), y: Number\(t\.y_pos\) \};/);
  // nothing is written on load: the only writer is the unsaved path
  const load = ed.slice(ed.indexOf('const relaidIdsRef'), ed.indexOf('const [dragId, setDragId]'));
  assert.doesNotMatch(load, /updateTablePosition|commitWeld|FormData/, 'the load writes');
});
