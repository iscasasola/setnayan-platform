/**
 * 🪗 A FOLDED MARCH HEADING IS WHOLE (owner, live, 10 Dec 2026, a screenshot of Guests › March with every heading
 * folded: "When march folds" — each heading but the last showed only the top half of its words).
 *
 * In Guests a March heading carries `-mt-3` to sit tight under the walks above it. When the section above is FOLDED
 * there are no walks there, so the heading slid 12 px over the heading above and its paper background covered that
 * heading's words. The tuck is now taken only when the section above is open (or for the first heading).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'details-march.tsx'), 'utf8');

test('the heading tuck depends on the section above being open', () => {
  assert.match(src, /const tuck = secIndex === 0 \|\| !folded\.has\(shown\[secIndex - 1\]!\.key\);/);
});

test('the Guests heading never carries an unconditional -mt-3', () => {
  assert.doesNotMatch(src, /guests \? '-mt-3 items-end/);
  assert.match(src, /\$\{tuck \? '-mt-3' : 'mt-0'\} items-end/);
});
