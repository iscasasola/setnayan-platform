/**
 * 🏪 A PLAN SAVES EVERY BOOTH IT CAN MAKE (production fault, 8 Dec 2026).
 *
 * Cale-Ice's hall (Quezon Ballroom, 42.93 × 14.70 m) holds 21 booths. The save refused any list over a hidden 12
 * (`MAX_BOOTHS` in seating/actions.ts) with a bare "Invalid input", while the editor's ＋ Supplier booth had no cap at
 * all. Every move the host made read "1 unsaved", the toast said "Couldn’t save that — please try again." under a ✓,
 * and a reload put everything back. This file holds the four ends of the fix:
 *   1 · a 21-booth plan saves (the parse takes it);
 *   2 · one past the ONE cap (`FLOOR_BOOTHS_MAX`) is refused in the plan's own words, never "Invalid input";
 *   3 · the editor's ＋ stops at that same cap and says why, and the save and the venue's bars read it too;
 *   4 · a failure is never said under the success ✓ (every failure notice goes through `sayRefused`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseBoothsPayload } from '@/lib/floor-booths-payload';
import {
  BOOTHS_AT_CAP_WORDS,
  BOOTHS_OVER_CAP_WORDS,
  FLOOR_BOOTHS_MAX,
  FLOOR_SIGNS_MAX,
  FloorSaveRefused,
  VENUE_PART_MAX,
} from '@/lib/seat-plan-engine';

const SEATING = join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'seating');
const actions = readFileSync(join(SEATING, 'actions.ts'), 'utf8');
const editor = readFileSync(join(SEATING, '_components', 'seating-editor.tsx'), 'utf8');

const booths = (n: number) =>
  JSON.stringify(
    Array.from({ length: n }, (_, i) => ({
      booth_id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      booth_type: 'custom',
      label: `Booth ${i + 1}`,
      x_pos: 50,
      y_pos: 96,
      zone: i % 3 === 0 ? 'cocktail' : 'reception',
      event_vendor_id: null,
      offerings: null,
    })),
  );

test('1 · Cale-Ice’s 21 booths save', () => {
  // The save parses with THIS parse (no second copy with its own cap left in the actions).
  assert.match(actions, /import \{ parseBoothsPayload, sizeFieldsOf, type BoothPayload \} from '@\/lib\/floor-booths-payload';/);
  assert.doesNotMatch(actions, /function parseBoothsPayload\(/);
  const got = parseBoothsPayload(booths(21));
  assert.equal(got.length, 21);
  assert.deepEqual(
    got.map((b) => b.sort_order),
    Array.from({ length: 21 }, (_, i) => i),
  );
});

test('1 · the cap fits a 43 m hall (at least 40, the doors’ own cap) and the plan at the cap saves', () => {
  assert.doesNotMatch(actions, /arr\.length > MAX_BOOTHS/, 'the old hidden cap of 12');
  assert.ok(FLOOR_BOOTHS_MAX >= 40, `a plan holds ${FLOOR_BOOTHS_MAX} booths`);
  assert.ok(FLOOR_BOOTHS_MAX >= 21, 'Cale-Ice holds 21');
  assert.equal(FLOOR_BOOTHS_MAX, VENUE_PART_MAX.doors);
  assert.equal(parseBoothsPayload(booths(FLOOR_BOOTHS_MAX)).length, FLOOR_BOOTHS_MAX);
});

test('2 · one past the cap is refused in the plan’s words, never "Invalid input"', () => {
  assert.throws(
    () => parseBoothsPayload(booths(FLOOR_BOOTHS_MAX + 1)),
    (err: unknown) => err instanceof FloorSaveRefused && err.message === BOOTHS_OVER_CAP_WORDS,
  );
  assert.match(BOOTHS_OVER_CAP_WORDS, new RegExp(`more than ${FLOOR_BOOTHS_MAX} booths`));
  assert.doesNotMatch(BOOTHS_OVER_CAP_WORDS, /invalid/i);
  // The save hands the words back (a thrown message is hidden in production); the editor throws them to its Save.
  assert.match(actions, /export async function saveBooths\(formData: FormData\): Promise<\{ refusedWhy: string \} \| void>/);
  assert.match(actions, /if \(err instanceof FloorSaveRefused\) return \{ refusedWhy: err\.message \};/);
  assert.match(editor, /const res = await answerOrGiveUp\(saveBooths\(fd\)\);\s*\n\s*if \(res\?\.refusedWhy\) throw new FloorSaveRefused\(res\.refusedWhy\);/);
  assert.match(editor, /sayRefused\(err instanceof FloorSaveRefused \? err\.message : SEAT_PLAN_NOT_SAVED\)/);
});

test('3 · the editor’s ＋, the save and the venue’s bars read the ONE cap', () => {
  assert.doesNotMatch(actions, /MAX_BOOTHS|MAX_SIGNS/, 'no second, hand-typed cap in the actions');
  assert.match(actions, /FLOOR_BOOTHS_MAX - have\.length/, 'landHallBars fills to the same cap');
  const add = editor.slice(editor.indexOf('const addBooth = ('), editor.indexOf('const setBoothType = ('));
  assert.match(add, /if \(booths\.length >= FLOOR_BOOTHS_MAX\) return sayRefused\(BOOTHS_AT_CAP_WORDS\);/);
  assert.match(BOOTHS_AT_CAP_WORDS, new RegExp(`up to ${FLOOR_BOOTHS_MAX} booths`));
  assert.match(editor, /if \(signs\.length >= FLOOR_SIGNS_MAX\) return sayRefused\(SIGNS_AT_CAP_WORDS\);/);
  assert.equal(FLOOR_SIGNS_MAX, 24);
});

test('4 · a failure is never said under the success ✓', () => {
  // The Guests toast draws `bad` only for a notice set through `sayRefused`; a plain `setNotice` wears the ✓.
  assert.match(editor, /bad: notice === refusedNotice/);
  const plain = [...editor.matchAll(/setNotice\(([^;]*)\);/g)].map((m) => m[1] ?? '');
  const failures = plain.filter((arg) =>
    /SEAT_PLAN_NOT_SAVED|^failed$|Couldn|couldn|wasn’t saved|weren’t saved|didn’t save|not saved/.test(arg),
  );
  assert.deepEqual(failures, [], 'a failure set through setNotice draws the ✓; say it with sayRefused');
});
