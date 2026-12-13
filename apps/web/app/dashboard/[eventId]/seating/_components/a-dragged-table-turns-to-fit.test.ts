/**
 * a-dragged-table-turns-to-fit.test.ts — owner, 6 Dec 2026: *"when a long,serpentine or any table is being drag, it
 * should be able to auto rotate to fit in spaces so it will be easy for them to drag and drop them without necessarily
 * rotating the table"*.
 *
 * The angle itself is chosen by `turnToFit` (lib/seat-plan-engine/turn-to-fit.ts, tested there). This file holds the
 * editor to using it:
 *   1 · one table dragged where it does not fit as it is is drawn at the turn that fits, and that counts as fitting;
 *   2 · a joined set (a serpentine wave) turns as one, round its own middle, from the layout it had at the start;
 *   3 · a kept drop saves the turn WITH the spot (one write per table), a refused or cancelled drop puts every angle back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const between = (from: string, to: string) => {
  const a = ed.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = ed.indexOf(to, a);
  assert.ok(b > a, `missing after it: ${to}`);
  return ed.slice(a, b);
};

test('0 · the turn is taken once per drag, with every member’s angle before it', () => {
  const start = between('dragStartRef.current = start;', 'setDragInvalid(false);');
  assert.match(start, /from: grabbed \? rotationOf\(grabbed\) : 0,/);
  assert.match(start, /prev: Object\.fromEntries\(unit\.map\(\(id\) => \[id, rotById\[id\]\]\)\),/);
  assert.match(start, /snap: unit\.length > 1 && rect && rect\.width > 0 \? groupSnap\(unit, rect\) : null,/);
});

test('1 · one table turns to the smallest fitting angle, and a turn that fits is not refused', () => {
  const free = between('A TABLE TURNS ITSELF TO FIT', 'setDragInvalid((cur) => (cur === !valid ? cur : !valid));');
  assert.match(free, /turnsToFit\(movingShape\)/, 'round and sweetheart tables never turn');
  assert.match(free, /const deg = turnToFit\(dt\.from, fitsAt, dt\.rot\);/);
  assert.match(free, /setRotById\(\(m\) => \(\{ \.\.\.m, \[d\.id\]: shown \}\)\);/, 'the turn is drawn while dragging');
  assert.match(free, /valid = deg !== null;/, 'a fitting turn is not drawn red');
  assert.match(free, /!e\.altKey/, 'Alt drags free, unturned');
});

test('2 · a joined set turns as one, round its own middle', () => {
  const unit = between('A JOINED SET (a serpentine wave', 'const posOf = (id: string) => {');
  assert.match(unit, /rotatePoint\(\{ x: p\.px - s\.cx, y: p\.py - s\.cy \}, turn\)/);
  assert.match(unit, /const turn = turnToFit\(0, fits, dt\.rot\);/);
  assert.match(unit, /checkPlacement\(\{ \.\.\.poseAt\(t, m\.x, m\.y, rectWH\), rot: m\.rot \}/, 'every piece is checked at its turned angle');
  assert.match(unit, /if \(m\.x < lo \|\| m\.x > hi \|\| m\.y < lo \|\| m\.y > hi\) return false;/, 'a turn never puts a piece past the wall');
});

test('3 · a kept drop saves the turn with the spot; a refusal takes it back', () => {
  const release = between('const dragTurn = dragTurnRef.current;', '// A NON-table element moved');
  assert.match(release, /dragTurnRef\.current = null;/);
  const refused = between('Invalid release → snap back', 'sayDropRefused(dropHit);');
  assert.match(refused, /if \(turned\) undoDragTurn\(turned\);/);
  const kept = between('} else if (turned) {', '// A NON-table element moved');
  // 7 Dec 2026 (review of #8828): the write is told where the drag began, so a refused or failed one puts it back there.
  assert.match(kept, /persistGroupTransform\(nextPos, nextRot, turned\.snap \? snapBefore\(turned\.snap\) : \{ pos: startPositions \?\? \{\}, rot: \{ \[d\.id\]: turned\.from \} \}\);/);
  // 10 Dec 2026 (owner: *"maybe we can remove the Drop here toolbar?"*): no Cancel any more — a valid drop lands at once
  // (`landDrop`), so only a refusal takes the turn back.
  assert.doesNotMatch(release, /landDrop\([\s\S]*?\},\s*\(\) => \{/, 'a kept drop has a Cancel again');
});
