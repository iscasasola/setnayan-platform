/**
 * add-category-row.test.ts — ＋ ADD A CATEGORY IS THE LIST'S LAST ROW (owner 2026-10-26, verbatim: "yes. this will
 * apply to the inspiration board as well"; prototype `prototypes/suppliers_add_category_row_2026-10-26/index.html`;
 * DECISION_LOG "ADD A CATEGORY IS THE LIST'S LAST ROW"). Suppliers half only — the Mood Board half is a later plan.
 *
 *   R1  the second line is EXECUTED: the first three labels in the list's order, the first capitalised, the rest
 *       lower-cased word by word (an acronym kept), "…" only when more wait behind them;
 *   R2  the row is ONE button — the PickMenu's own, dressed by `trigger` — holding the ＋ disc, the title, that
 *       second line and a › chevron; the old sentence + ▾ pill do not also draw;
 *   R3  the row wears the category rows' own measures (56 px, the 36 px disc, 12 px gap, 15 px name, the template's
 *       second line) and a dashed edge only because it is pressable; the list's rule sits above it;
 *   R4  PickMenu's `trigger` replaces the pill's words AND its look — a row inside a pill would be a frame in a frame.
 *
 * Source assertions are anchored to the add block alone (`data-add-to-event` … `<FindThumbRow`), comments stripped.
 * T4 in `find-rows.test.ts` keeps the dropdown's options / onPick / error line.
 *
 * SABOTAGE, seen red (2026-10-26, this PR): put the old "Need something else?" sentence back beside the row → R2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ADD_CATEGORY_PREVIEW_COUNT, ADD_CATEGORY_TITLE, addCategoryPreview } from '@/lib/explore-info-copy';

// owner 3 Dec: retire the old bench — the ＋ Add a category row went with shortlist-categories.tsx (Find picks a
// category from its own dropdown). R1 (the copy) and R4 (PickMenu's trigger) still hold; R2 and R3 are retired.
const PICK = stripComments(
  readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'website', 'editor', '_components', 'pick-menu.tsx'), 'utf8'),
);
test('R1 · the second line names the first three, in order, and trails off only when more wait', () => {
  assert.equal(ADD_CATEGORY_TITLE, 'Add a category');
  assert.equal(ADD_CATEGORY_PREVIEW_COUNT, 3);
  assert.equal(addCategoryPreview(['Food Trucks', 'Photo Booth', 'Fireworks', 'Choir']), 'Food Trucks, photo booth, fireworks…');
  assert.equal(addCategoryPreview(['Food trucks', 'Photo booth', 'Fireworks']), 'Food trucks, photo booth, fireworks');
  assert.equal(addCategoryPreview(['Florist', 'Hair & Makeup (HMUA)']), 'Florist, hair & makeup (HMUA)');
  assert.equal(addCategoryPreview(['Cake', 'DJ', 'LED Wall', 'Band']), 'Cake, DJ, LED wall…');
  assert.equal(addCategoryPreview([]), '');
});

// owner 3 Dec: retire the old bench — R2 (the row is one button) and R3 (its measures) were the bench row's layout.

test('R4 · PickMenu draws `trigger` in place of the pill — its words, its arrow AND its look', () => {
  assert.match(PICK, /className=\{trigger \? className : `\$\{pickButtonClass\(compact\)\} \$\{className\}`\}/);
  assert.match(PICK, /\{trigger \?\? \(\s*<>/);
});
