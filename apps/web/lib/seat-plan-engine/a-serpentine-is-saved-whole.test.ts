/**
 * a-serpentine-is-saved-whole.test.ts — owner, 6 Dec 2026, on Cale-Ice: *"they do not link properly"* · *"why does it
 * intersect with itself?"*.
 *
 * Measured from production: Table 1's four pieces were saved with their spots turned 195° and their angles 210°, so
 * every piece faced 15° past where it stood and every joint opened 0.6 m. Those rows are the fixture below.
 *
 *   1 · The pieces as saved are NOT whole; the same spots at the angles 15° back ARE (the joints meet within 5 mm).
 *   2 · A whole S-curve and a whole curve laid by the engine are whole; one piece pulled away is not.
 *   3 · The editor's set write (`persistGroupTransform`) checks it first and never BREAKS a whole serpentine. (7 Dec 2026,
 *       review of #8828: it used to refuse every turn of one already apart — see a-broken-serpentine-is-mended.test.ts.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serpentineChainPoses, serpentineIsWhole, type PiecePose } from './sets';
import { M_PER_PX } from './geometry';

const W = 42.93;
const D = 14.7;
const poses = (rows: [number, number, number][]): PiecePose[] =>
  rows.map(([x, y, rot]) => ({ x: (x / 100) * W, y: (y / 100) * D, rot, scale: M_PER_PX }));

test('1 · Cale-Ice Table 1 as saved is broken; 15° back it is whole', () => {
  const saved = poses([[62.67, 39.37, 120], [59.89, 52.76, 300], [60.01, 68.41, 120], [57.22, 81.8, 300]]);
  assert.equal(serpentineIsWhole(saved), false);
  assert.equal(serpentineIsWhole(saved.map((p) => ({ ...p, rot: (p.rot + 345) % 360 }))), true);
});

test('2 · engine-laid chains are whole; a piece pulled away is not', () => {
  const first: PiecePose = { x: 10, y: 5, rot: 90, scale: M_PER_PX };
  for (const bend of ['s', 'curve'] as const) {
    const ch = serpentineChainPoses(first, 4, bend);
    assert.equal(serpentineIsWhole(ch), true, bend);
    assert.equal(serpentineIsWhole(ch.map((p, i) => (i === 2 ? { ...p, x: p.x + 1 } : p))), false, `${bend}, pulled`);
  }
  assert.equal(serpentineIsWhole([first]), true);
});

test('3 · the set write refuses to break a whole serpentine', () => {
  const ed = readFileSync(join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8');
  const fn = ed.slice(ed.indexOf('const persistGroupTransform = ('), ed.indexOf('startTransition(async () => {', ed.indexOf('const persistGroupTransform = (')));
  assert.match(fn, /if \(setTurnBreaksSerpentine\(was, now\)\) \{[\s\S]*sayRefused\([\s\S]*return;\s*\}/);
});
