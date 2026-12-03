import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { inlineMoreSaveFailed } from '@/lib/explore-info-copy';

/**
 * A REFUSED SAVE IS SAID LIKE A REFUSED ADD OR REMOVE.
 *
 * 🚨 Seen on the batch-3 walk (2026-10-13, /dev/suppliers-lab with the writes failing, Chromium + WebKit): Save on a
 * "More to compare" card that the write refused showed only a red line under the section — "We couldn't save that
 * supplier." — naming nobody, with no Try again, no top toast, and the section's "· N" count gone (the count hides
 * while the LIST could not be read, and the refusal was written into that same list-error state). A refused Add or
 * Remove on the same page names the supplier, says it in the page's one top toast with Try again, and keeps the
 * counts. This holds Save to the same shape:
 *
 *   • the words NAME the supplier (`inlineMoreSaveFailed(v.name)`);
 *   • every refusal goes through ONE `refuse` — the section's own line AND the page's top toast (`benchLocal.say`);
 *   • a database refusal offers Try again, and Try again IS the save again (signed-out / not-your-event do not:
 *     trying again cannot help);
 *   • the refusal is NOT the list's error — so `counted` (the "· N") does not hear it.
 *
 * Read off the source because `MoreToCompare` needs the whole bench to render; the walk (controller-2026-10-12/
 * batch3-followups/) presses it in a browser.
 */

// owner 3 Dec: retire the old bench — "More to compare" went with shortlist-categories.tsx. The rule holds for Find's
// "Add to list", the save on the page now: a refusal names the shop, says it in the toast, and Try again is the add again.
const HERE = dirname(fileURLToPath(import.meta.url));
const GRID = stripComments(readFileSync(join(HERE, '_components/find-grid.tsx'), 'utf8'));

function slice(code: string, from: string, to: string): string {
  const i = code.indexOf(from);
  assert.ok(i > -1, `anchor moved: ${from}`);
  const j = code.indexOf(to, i + from.length);
  assert.ok(j > -1, `end anchor moved: ${to}`);
  return code.slice(i, j);
}
const ADD = slice(GRID, 'const add = (item: FindGridItem) => {', 'const categoryOptions = ');

test('the words name who was not saved', () => {
  assert.equal(inlineMoreSaveFailed('Kusina ni Lola'), 'Kusina ni Lola could not be saved. Nothing was added.');
  const named = ADD.match(/setToast\(\{ tone: 'bad', words: `Couldn't add \$\{item\.shop\.name\}\.`, retry: \(\) => add\(item\) \}\)/g) ?? [];
  assert.equal(named.length, 2, 'both refusals (an answer that is not ok, and a throw) must name the shop, with Try again');
});

test('Try again is the same add, and the press is released either way', () => {
  assert.match(ADD, /\} finally \{\s*setBusy\(null\);/, 'a refused add leaves the button busy');
  assert.doesNotMatch(ADD, /router\.refresh\(\)/, 'a refused add refreshes the page instead of saying so');
});
