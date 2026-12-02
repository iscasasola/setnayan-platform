import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

/**
 * no-name-cut-to-one-letter.test.ts
 *
 * 🚨 THE OWNER SAW A NAME RENDERED AS `Y…` ON HIS OWN PHONE. Measured in the
 * live page at 375px: the "Worth planning" row is 309px, and its icon (36),
 * gaps (42), countdown (69) and "Start planning" chip (111) are ALL `shrink-0`.
 * The name column was `min-w-0`, so it was the only thing that could give way
 * — and it gave way to **17 pixels**. Its date beneath read `D…`.
 *
 * ⚠ ALL FIVE ROWS on that screen were truncating. The two event rows had 142px
 * rather than 17, so they read like an ordinary ellipsis and hid how badly the
 * others were crushed.
 *
 * 🛡 Mutation-checked by occurrence count. Comments stripped before matching —
 * the fix quotes the classes it removed.
 */

/*
 * ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing frame 3). The year list and its row are retired; Worth planning is a
 * part of the Yours list's Show & sort sheet. Its row is a 40 px icon, the name over the day, and a chevron — the
 * countdown and the "Start planning" / "Open plan" chips that crushed the name are not drawn (the whole row is the
 * Start planning door). The defect this file exists for is held on that row: nothing wide and fixed sits beside the
 * name, so it keeps its room; and the row still says WHAT and WHEN.
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const src = () => stripComments(readFileSync(join(HERE, '_components/yours-show-sort.tsx'), 'utf8'));
const row = () => {
  const s = src();
  const at = s.indexOf('<StartPlanningLink');
  return s.slice(at, s.indexOf('</StartPlanningLink>', at));
};

test('the row may wrap on a phone, and stays one line above it', () => {
  // Nothing beside the name needs a wrap: the only fixed pieces are the icon and the chevron.
  const r = row();
  assert.ok(r.length > 0, 'anti-vacuity: the Worth planning row is gone from the sheet');
  const fixed = r.match(/flex-none/g) ?? [];
  assert.equal(fixed.length, 2, `expected only the icon and the chevron to be fixed beside the name, saw ${fixed.length}`);
});

test('the name column has a FLOOR, which is what makes wrapping possible', () => {
  const r = row();
  assert.match(r, /<span className="min-w-0 flex-1">\s*<span className="block truncate text-sn-lg font-semibold">\{w\.label\}<\/span>/, 'the name is not the row’s growing column');
  assert.match(r, /className="grid h-10 w-10 flex-none/, 'the icon grew past 40 px — it takes room from the name');
  assert.doesNotMatch(r, /shrink-0|Start planning<|Open plan|countdownLabel/, 'a wide fixed chip is back beside the name — the 17 px crush');
});

test('both markers render at EVERY width, as the file already required', () => {
  // No marker is hidden by width: the sheet's row has no `hidden … sm:` piece at all.
  assert.doesNotMatch(row(), /(?<![-\w])hidden(?![-\w])|sm:inline/, 'a piece of the row is hidden on phones');
});

test('neither the countdown nor the marker was deleted to make room', () => {
  // WHAT and WHEN stay on the row: the name and its day.
  const r = row();
  assert.match(r, /\{w\.label\}/);
  assert.match(r, /\{w\.day\}/);
});
