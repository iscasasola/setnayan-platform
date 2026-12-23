/**
 * the-first-run-saves-in-sight.test.ts — in the first run, a save that fails is seen, and the form can be filled in.
 *
 * A walk of a new couple's nine steps at 360 px, 24 Dec 2026 (invented couple, the save told to fail):
 *   1  step 5: the refusal sat BESIDE "Create my event" and pushed the button off the right edge
 *   2  step 9 ("In your words"): the stop's card covered the form's own Year box, so the year was typed blind and Keep
 *      pointed "Please fill out this field" at a box nobody could see
 *   3  the same form's "That did not save" landed below the sheet's fold, so the press read as nothing
 *   4  any other event: "leave it blank if you're not sure yet" stood over a Continue that does not work while blank
 *
 * SABOTAGE: `flex-wrap` off · the `answering` arm out of `place` · the `scrollIntoView` out of SafeForm.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(import.meta.dirname, '..', '..');
const read = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('1 · the refusal takes its own row, above the button', () => {
  assert.match(read('app/onboarding/wedding/_components/onboarding-shell.tsx'), /<div className="bottom flex-wrap">\s*\{commitError && \(\s*<p role="alert" className="basis-full /);
});

test('2 · once a field of the lit form is entered, the card steps aside; the marker still ends the run', () => {
  const tour = read('app/_components/spotlight-tour.tsx');
  assert.match(tour, /addEventListener\('focusin', onField\)/);
  assert.match(tour, /if \(!step\?\.until \|\| [^\n]*matches\('input, textarea, select'\)\) return;/, 'a stop that waits for nothing would be lifted by a focus');
  const place = tour.slice(tour.indexOf('const place = useCallback'));
  const marker = place.indexOf('drawn(step.until)');
  const aside = place.indexOf('if (answering.current)');
  assert.ok(aside > 0 && marker > 0 && marker < aside, 'the marker that ends the run is read before the card steps aside');
  assert.match(place, /answering\.current = false;\s*targetRef\.current = null;/, 'closing the form no longer brings the stop back');
});

test('3 · a form that did not save brings its line into view', () => {
  assert.match(read('app/dashboard/[eventId]/_components/safe-form.tsx'), /if \(failed\) said\.current\?\.scrollIntoView\(\{ block: 'nearest' \}\);/);
});

test('4 · the date step never offers a blank it refuses', () => {
  const generic = read('app/onboarding/[type]/_components/generic-onboarding.tsx');
  assert.match(generic, /return celebrationDates\.length > 0;/, 'a date is needed: the words follow this');
  assert.doesNotMatch(generic, /leave it blank/);
  assert.match(generic, /Not sure yet\? Pick that instead of specific dates\./);
});
