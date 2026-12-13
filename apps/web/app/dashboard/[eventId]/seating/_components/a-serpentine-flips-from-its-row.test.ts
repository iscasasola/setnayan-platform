/**
 * a-serpentine-flips-from-its-row.test.ts — owner, 6 Dec 2026: *"serpentine can flip its orientation since it has a curve
 * and we can choose to flip it."* The serpentine's own row in the table dock carries Flip; it writes every piece through
 * the one pose write, after the same fit check a reshape asks, and flipping again is its undo.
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

test('Flip sits in the serpentine row of the table dock', () => {
  const row = between('const serpentineRow = ', 'const barTable = ');
  assert.match(row, /label="Flip"[\s\S]*?onClick=\{\(\) => flipSerpentine\(u\)\}/);
});

test('a flip mirrors the set, checks it fits, writes every piece, and undoes by flipping again', () => {
  const flip = between('const flipSerpentine = ', 'const unitRef = useRef(');
  assert.match(flip, /serpentineFlipPoses\(ordered\.map\(\(m\) => pxPoseOf\(m, rect\)\)\)/);
  assert.match(flip, /const problem = serpentineFits\(u, next, rect\);\s*if \(problem\) \{\s*sayRefused\(problem\);\s*return;/);
  assert.match(flip, /const batch = ordered\.map\(/, 'not every piece is written');
  assert.match(flip, /commitWeld\(fw\)/);
  assert.match(flip, /unitRef\.current\.flipSerpentine\(fresh, false\)/, 'the undo is not a flip back');
});
