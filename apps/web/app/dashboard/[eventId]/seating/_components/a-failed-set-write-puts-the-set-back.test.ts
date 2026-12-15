/**
 * a-failed-set-write-puts-the-set-back.test.ts — ↩ A FLIP OR A RESHAPE THAT DID NOT SAVE LEAVES THE SERPENTINE AS IT WAS
 * (QA walk, 15 Dec 2026, Guests › Plan › Tables, 390 px touch and 1280 px mouse, the pose write made to fail).
 *
 * Flip and Curve / S-curve draw the new spots and angles first and then save them in one write (`commitWeld`). When that
 * write failed (the line dropped, the edit lock was lost) they only said "Couldn't save that" and left the new poses
 * drawn. The next refresh then read the pieces at their SAVED spots with the NEW angles for one pass, laid them again
 * off the first piece (`relayJoinedSets`, test 2), marked those spots as unsaved moves, and dropped the angles back to
 * the saved ones: a serpentine drawn apart ("Its pieces don't meet end to end"), its broken spots waiting for Done.
 * A set turn already put the set back on a failed write (`writeSetPoses` → `putSetBack`); these two now do the same.
 *
 * Sabotage: take `putSetBack(` out of either failure branch → 1 goes red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { labJoinsRoom } from '@/app/dev/guests-lab/lab-seat-joins-room';
import { M_PER_PX } from '@/lib/seating';
import { orderUnitMembers, relayJoinedSets, serpentineFlipPoses, serpentineIsWhole, type PiecePose } from '@/lib/seat-plan-engine';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const between = (from: string, to: string) => {
  const a = ed.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = ed.indexOf(to, a);
  assert.ok(b > a, `missing after it: ${to}`);
  return ed.slice(a, b);
};
/** The failure branch of a pose write: taken before the draw, put back when the write did not save. */
const PUTS_BACK = /const before = setBeforeOf\(batch\.map\(\(b\) => b\.tableId\)\);[\s\S]*?if \(\(await runGated\(\(\) => commitWeld\(fw\)\)\) === null\) \{[\s\S]*?putSetBack\(batch\.map\(\(b\) => b\.tableId\), before\);\s*return;\s*\}/;

test('1 · a flip and a reshape whose write did not save put every piece back: its spot and its angle', () => {
  assert.match(between('const flipSerpentine = ', 'type SetPoseRow = '), PUTS_BACK, 'a failed flip leaves the new poses drawn');
  assert.match(between('const reshapeSerpentine = ', 'const flipSerpentine = '), PUTS_BACK, 'a failed reshape leaves the new poses drawn');
  // The mend's own write keeps doing it (🔒 lib/seat-plan-engine/a-broken-serpentine-is-mended.test.ts 4).
  assert.match(between('const writeSetPoses = ', 'const unitRef = useRef('), /=== null\) \{[\s\S]*?putSetBack\(ids, before\);/);
  // Where a set is drawn now: its spot and angle overrides, the two together.
  assert.match(between('const setBeforeOf = ', 'const putSetBack = '), /const p = positions\[id\];\s*const r = rotById\[id\];\s*if \(p\) before\.pos\[id\] = p;\s*if \(r !== undefined\) before\.rot\[id\] = r;/);
});

test('2 · why: new angles left on the saved spots are an apart serpentine, and the refresh lays it again', () => {
  const room = labJoinsRoom({ serpSeats: 20, bend: 's', sides: 'both' });
  const serp = room.tables.filter((t) => t.table_id.startsWith('lab-s-'));
  const box = { w: room.room.w, d: room.room.d };
  const pose = (t: (typeof serp)[number]): PiecePose => ({ x: (Number(t.x_pos) / 100) * box.w, y: (Number(t.y_pos) / 100) * box.d, rot: Number(t.rotation_deg) || 0, scale: M_PER_PX });
  const ordered = orderUnitMembers(serp, pose);
  const saved = ordered.map(pose);
  const flipped = serpentineFlipPoses(saved);
  assert.ok(serpentineIsWhole(saved) && serpentineIsWhole(flipped), 'the lab serpentine, and its flip, are whole');
  // What a failed flip left for the refresh: each piece at its saved spot, with its flipped angle.
  const skew = saved.map((p, i) => ({ ...p, rot: flipped[i]!.rot }));
  assert.equal(serpentineIsWhole(skew), false);
  const rows = ordered.map((t, i) => ({ ...t, rotation_deg: flipped[i]!.rot }));
  assert.ok(Object.keys(relayJoinedSets(rows, box, true)).length > 0, 'the refresh moves the pieces of the skewed set');
  // Put back (saved spots, saved angles) there is nothing to lay again.
  assert.deepEqual(relayJoinedSets(ordered, box, true), {});
});

test('3 · the cleared-table line counts its locked seats in plain words: "1 locked stays", "2 locked stay"', () => {
  assert.match(between('const clearTable = ', 'queueSeat('), /locked \$\{stay === 1 \? 'stays' : 'stay'\}/);
});
