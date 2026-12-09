/**
 * a-broken-serpentine-is-mended.test.ts — review of #8828 (7 Dec 2026). Owner, 6 Dec, on Cale-Ice Table 1: *"they do not
 * link properly"* · *"why does it intersect with itself?"*.
 *
 * #8828 refused every set write that left a serpentine apart. But every set write is a RIGID turn (each member's spot and
 * angle turned by the same amount), which keeps a whole serpentine whole — so the refusal only ever fired on a serpentine
 * that was ALREADY apart, refused every turn of it with a message that blamed the turn, and snapped it back past unsaved
 * drags. The skew Table 1 was saved with (spots turned 195°, angles 210°) came from somewhere else.
 *
 *   1 · A rigid turn never breaks a whole serpentine, and never counts as breaking one already apart (so it is never
 *       refused); a piece pulled away from a whole one does break it.
 *   2 · THE PATH THAT BREAKS ONE: angles one turn step ahead of their spots, then a rigid turn. That is exactly Table 1's
 *       saved signature — and what a failed set write left on screen (the refresh put the spots back where they were
 *       saved; the angle overrides stayed). The editor now puts BOTH back on a failure, writes a set's spots and angles
 *       in ONE pose write, and draws a table nobody moved at its saved angle as well as its saved spot.
 *   3 · `serpentineMend` joins Table 1 up by turning every piece back one step on its own spot; a piece pulled away is
 *       mended by laying the rest again off the first piece; a whole one needs nothing.
 *   4 · The editor holds to all of it (source guards).
 *
 * SABOTAGE (each seen RED, then restored): the reconcile of `rotById` removed from the layout effect · the guard back to
 * `!serpentineIsWhole(after)` · the row's "Join them" removed · `putSetBack` dropped from a failed `writeSetPoses`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serpentineChainPoses, serpentineIsWhole, type PiecePose } from './sets';
import { M_PER_PX, rotatePoint } from './geometry';
import { serpentineMend, setTurnBreaksSerpentine } from './serpentine-mend';

const W = 42.93;
const D = 14.7;
const poses = (rows: [number, number, number][]): PiecePose[] =>
  rows.map(([x, y, rot]) => ({ x: (x / 100) * W, y: (y / 100) * D, rot, scale: M_PER_PX }));
const norm = (d: number) => ((d % 360) + 360) % 360;
/** A rigid turn about the set's middle — what `applyGroupRotation` and a set's turn-to-fit do. */
const turnSet = (ps: ReadonlyArray<PiecePose>, deg: number): PiecePose[] => {
  const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
  const cy = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  return ps.map((p) => {
    const r = rotatePoint({ x: p.x - cx, y: p.y - cy }, deg);
    return { ...p, x: cx + r.x, y: cy + r.y, rot: norm(p.rot + deg) };
  });
};

/** Table 1 as saved in production (a-serpentine-is-saved-whole.test.ts's fixture) — apart. */
const SAVED = poses([[62.67, 39.37, 120], [59.89, 52.76, 300], [60.01, 68.41, 120], [57.22, 81.8, 300]]);
/** The same spots, every angle one step back — whole. */
const WHOLE = SAVED.map((p) => ({ ...p, rot: norm(p.rot - 15) }));

test('1 · a rigid turn never breaks a whole serpentine, and never "breaks" one already apart', () => {
  assert.equal(serpentineIsWhole(WHOLE), true);
  assert.equal(serpentineIsWhole(SAVED), false);
  for (let deg = -180; deg <= 180; deg += 15) {
    assert.equal(setTurnBreaksSerpentine(WHOLE, turnSet(WHOLE, deg)), false, `whole, turned ${deg}°`);
    assert.equal(setTurnBreaksSerpentine(SAVED, turnSet(SAVED, deg)), false, `apart, turned ${deg}° — refused again`);
  }
  for (const bend of ['s', 'curve'] as const) {
    const ch = serpentineChainPoses({ x: 20, y: 7, rot: 30, scale: M_PER_PX }, 4, bend);
    assert.equal(setTurnBreaksSerpentine(ch, turnSet(ch, 105)), false, bend);
    assert.equal(setTurnBreaksSerpentine(ch, ch.map((p, i) => (i === 3 ? { ...p, x: p.x + 1 } : p))), true, `${bend}, pulled apart`);
  }
});

test('2 · angles one step ahead of their spots, then turned, is Table 1’s saved signature', () => {
  // A failed ±15° set write: the spots went back where they were saved (WHOLE's), the angles stayed one step on.
  const skewed = WHOLE.map((p) => ({ ...p, rot: norm(p.rot + 15) }));
  assert.equal(serpentineIsWhole(skewed), false, 'the screen already showed it apart');
  for (const deg of [195, -165, 90, 180]) {
    const saved = turnSet(skewed, deg);
    const spotsOnly = turnSet(WHOLE, deg);
    saved.forEach((p, i) => {
      assert.ok(Math.hypot(p.x - spotsOnly[i]!.x, p.y - spotsOnly[i]!.y) < 1e-9, 'the spots turned rigidly');
      assert.equal(norm(p.rot - spotsOnly[i]!.rot), 15, 'each piece one step past its spot');
    });
    assert.equal(serpentineIsWhole(saved), false);
  }
});

test('3 · mended with the least change', () => {
  const m = serpentineMend(SAVED);
  assert.ok(m && m.how === 'turn', 'Table 1 is not mended by a turn on its spots');
  assert.equal(m.turn, -15);
  assert.equal(serpentineIsWhole(m.poses), true);
  m.poses.forEach((p, i) => assert.deepEqual({ x: p.x, y: p.y }, { x: SAVED[i]!.x, y: SAVED[i]!.y }, 'a spot moved'));

  const pulled = WHOLE.map((p, i) => (i === 2 ? { ...p, x: p.x + 1.5 } : p));
  const r = serpentineMend(pulled);
  assert.ok(r && r.how === 'relay');
  assert.equal(serpentineIsWhole(r.poses), true);
  assert.deepEqual(r.poses[0], pulled[0], 'the first piece moved');

  assert.equal(serpentineMend(WHOLE), null, 'a whole serpentine is changed');
  assert.equal(serpentineMend(SAVED.slice(0, 1)), null, 'one piece is changed');
});

test('4 · the editor: refuses only a break, writes a set at once, puts both back, draws saved angles, offers Join them', () => {
  const ed = readFileSync(join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8');
  const fn = ed.slice(ed.indexOf('const persistGroupTransform = ('), ed.indexOf('// Rotate a whole unit by a discrete step'));
  assert.match(fn, /if \(setTurnBreaksSerpentine\(was, now\)\) \{\s*putSetBack\(ids, before\);/, 'a turn of an apart serpentine is refused again');
  assert.doesNotMatch(fn, /if \(!whole\)/);
  assert.match(fn, /if \(batch\.length > 1 \|\| !isVenue\) \{[\s\S]*?await commitWeld\(fw\);/, 'a set (or one table outside a hall) is written in two calls again');
  assert.match(fn, /if \(saved === null\) \{[\s\S]*?putSetBack\(ids, before\);/, 'a failed write leaves the angles turned');
  // Every caller says where the set stood before.
  assert.equal([...ed.matchAll(/persistGroupTransform\(nextPos, nextRot, /g)].length, 4);
  assert.doesNotMatch(ed, /persistGroupTransform\(nextPos, nextRot\);/);

  const place = ed.slice(ed.indexOf('const placedForRef = useRef'), ed.indexOf('}, [tables, venueScaled, canvasW, wallSettled, isPending]);'));
  assert.match(place, /if \(!\(dragRef\.current\?\.kind === 'table' \|\| rotateGestureRef\.current \|\| handleRotRef\.current\)\) \{\s*setRotById\(\(m\) => \{\s*const stale = tables\.filter\(\(t\) => t\.table_id in m && !dirty\.has\(t\.table_id\)\);/, 'a table nobody moved keeps a stale angle');

  const row = ed.slice(ed.indexOf('const serpentineRow = '), ed.indexOf('const barTable = '));
  assert.match(row, /const apart = venueScaled && u\.members\.length > 1 && !serpentineIsWhole\(u\.members\.map\(metrePoseOf\)\);/);
  assert.match(row, /action=\{\{ label: 'Join them', onClick: \(\) => mendSerpentine\(u\), disabled: !canEdit \}\}/, 'an apart serpentine is not offered a mend');
  const mend = ed.slice(ed.indexOf('const mendSerpentine = ('), ed.indexOf('const unitSeatsStepper = '));
  assert.match(mend, /const mend = serpentineMend\(ordered\.map\(metrePoseOf\)\);/);
  assert.match(mend, /const problem = serpentineFits\(/, 'a mend skips the fit check');
  assert.match(mend, /writeSetPoses\([\s\S]*?\{ rows: was, words: `“\$\{u\.label\}” is joined up` \}/, 'a mend has no Undo');

  // A failed "Join them" (or its Undo) puts every piece back — spots AND angles — like a failed set turn (review of the
  // U3 PR, 7 Dec 2026): a dirty piece is never reconciled by the refresh, so a mended angle left on screen would let Save
  // write the spots without it.
  const write = ed.slice(ed.indexOf('const writeSetPoses = ('), ed.indexOf('const unitRef = useRef({ resizeUnitOf'));
  assert.ok(write.indexOf('const before: SetBefore') > -1 && write.indexOf('const before: SetBefore') < write.indexOf('setPositions('), 'where the pieces stood is not read before they are drawn mended');
  assert.match(write, /if \(\(await runGated\(\(\) => commitWeld\(fw\)\)\) === null\) \{\s*(\/\/[^\n]*\n\s*)*putSetBack\(ids, before\);\s*return;/, 'a failed mend leaves the mended angles on screen');
});
