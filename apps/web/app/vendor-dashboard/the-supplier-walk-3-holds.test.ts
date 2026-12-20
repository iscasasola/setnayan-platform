/**
 * 🔒 THE SUPPLIER-SIDE WALK, ROUND 3 (20 Dec 2026) — WHAT RENDERING THE SCREENS FOUND.
 *
 * Owner, 20 Dec 2026: "yes keep going… you do not ask decisions from me." Rounds 1–2 read the supplier screens'
 * code; this round DREW them (the `/dev/supplier-lab`, `supplier-plan-lab`, `supplier-tools-lab`, `clients-lab` and
 * `review-lab` screens at 390 × 844 and 1440 × 900, the browser in America/Los_Angeles) and fixed what the pictures
 * showed. The clock half is `the-suppliers-clock-is-manilas.test.ts`; this file holds the rest:
 *
 *   1. The floor's main button ("Finish <part> → <next part>") ran 448 px wide on a 390 phone and pushed the whole
 *      on-the-day page sideways. It now names the next part, cut to fit; its title keeps the whole sentence.
 *   2. The floor clock said "~0h left in the couple's program" with a part still to come. Under an hour it says
 *      minutes; under a minute it says nothing.
 *   3. Toolkit drew a "Shop page widgets · See all 0" shelf with no tile under it (its widgets are plan ones, listed
 *      under "With a plan"). A widget shelf with no tile is not drawn, like the Forms shelves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { programLeftWords } from '@/lib/vendor-dayof-countdown';

const HERE = dirname(fileURLToPath(import.meta.url));
const code = (f: string) => stripComments(readFileSync(join(HERE, f), 'utf8'));

test('1 · the floor’s main button never carries two whole part names', () => {
  const src = code('on-the-day/live/[eventId]/_components/floor-command/schedule-updater.tsx');
  assert.doesNotMatch(src, /label=\{[^}]*`Finish \$\{action\.label\} → \$\{action\.nextLabel\}`/, 'the two-name label is back on the button');
  assert.match(src, /\? `Next: \$\{cutLabel\(action\.nextLabel\)\}`/);
  assert.match(src, /`Start \$\{cutLabel\(action\.label\)\}`/);
  assert.match(src, /title=\{/, 'the whole sentence is kept in the title');
  assert.match(src, /function cutLabel\(label: string, max = 24\): string \{/);
});

test('2 · the floor clock never says "~0h left"', () => {
  assert.equal(programLeftWords(0), null);
  assert.equal(programLeftWords(0.004), null);
  assert.equal(programLeftWords(null), null);
  assert.equal(programLeftWords(0.3), '~18m left in the couple’s program');
  assert.equal(programLeftWords(4.5), '~4.5h left in the couple’s program');
  const clock = code('on-the-day/live/[eventId]/_components/floor-clock.tsx');
  assert.match(clock, /programLeftWords\(clock\.hoursLeftInProgram\)/);
  assert.doesNotMatch(clock, /~\{clock\.hoursLeftInProgram\}h|`~\$\{clock\.hoursLeftInProgram\}h/, 'the raw hours are printed again');
});

test('3 · a Toolkit widget shelf with no tile is not drawn under "See all 0"', () => {
  const src = code('shop/store/_components/store-screens.tsx');
  const shelf = src.slice(src.indexOf('function FrontShelf('), src.indexOf('function FrontShelf(') + 900);
  assert.match(shelf, /const tiles = tools\.filter\(\(r\) => r\.tool\.shelves\.includes\(shelf\)\);\s*if \(tiles\.length === 0\) return null;/);
  assert.match(shelf, /\{tiles\.map\(\(r\) => \(/);
});
