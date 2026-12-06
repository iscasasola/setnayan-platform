/**
 * a-moved-set-grows-from-where-it-is.test.ts — owner, 6 Dec 2026, on the Cale-Ice plan from his phone:
 * *"Serpentine not growing correctly"*.
 *
 * What happened (read from the rows): Table 3 was dragged into the open (a drag is kept until Save), then grown by a
 * seat. The grow is worked out from where the pieces are DRAWN, and it saves the new piece at once — the dragged piece
 * was not saved. The refresh that followed drew every saved table from the database again, unsaved drag or not, so the
 * old piece jumped back to its saved spot and the new piece stood 5 m away, joined to nothing.
 *
 *   1 · A seat change on a set (grow, shrink, sides) saves the set's unsaved spots FIRST, in the same press.
 *   2 · Curve / S-curve re-lays the pieces off the first one: an unsaved first piece is written with them.
 *   3 · A refresh keeps a table that is moved but not saved where it is drawn (it still counts as unsaved).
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

test('1 · a seat change on a set saves its unsaved spots first, in the same press', () => {
  const helper = between('const unsavedSpotsOf = ', 'const resizeUnit = ');
  assert.match(helper, /dirty\.has\(m\.table_id\) && positions\[m\.table_id\]/, 'only the members moved and not yet saved');
  assert.match(helper, /commitWeld\(fw\)/, 'the spots are written through the one pose write');
  assert.match(helper, /n\.delete\(b\.tableId\)/, 'a spot once written is no longer unsaved');
  const resize = between('const resizeUnit = ', 'const resizeUnitOf = ');
  assert.match(resize, /const unsaved = unsavedSpotsOf\(ordered\);/);
  const save = resize.indexOf('await saveSpotsFirst(unsaved)');
  const change = resize.indexOf('updateTableType(fd)');
  assert.ok(save > 0 && change > save, 'the unsaved spots are written BEFORE the seat change');
  assert.match(resize, /if \(!\(await saveSpotsFirst\(unsaved\)\)\) return;/, 'a refused spot write stops the change');
});

test('2 · Curve / S-curve writes an unsaved first piece with the pieces re-laid off it', () => {
  const reshape = between('const reshapeSerpentine = ', 'const unitRef = useRef(');
  assert.match(reshape, /\.\.\.unsavedSpotsOf\(ordered\.slice\(0, 1\)\),/);
});

test('3 · a refresh keeps a moved-but-unsaved table where it is drawn', () => {
  const effect = between('const relaid = relayJoinedSets(tables, roomM);', 'Cleanup: greedy placement');
  assert.match(effect, /const kept = dirty\.has\(t\.table_id\) \? prev\[t\.table_id\] : undefined;/);
  assert.match(effect, /placed\[t\.table_id\] = kept \?\? relaid\[t\.table_id\] \?\? \{ x: Number\(t\.x_pos\), y: Number\(t\.y_pos\) \};/);
});
