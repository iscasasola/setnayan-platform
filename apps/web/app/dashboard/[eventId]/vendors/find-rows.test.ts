/**
 * find-rows.test.ts — FIND IS ONE FLAT LIST OF CATEGORY ROWS (owner
 * 2026-10-07; corpus `SUPPLIERS_BUILD_PLAN_2026-10-07_fable.md` § PR2;
 * acceptance pictures 01 and 20; owner rulings 2026-10-08 "1. yes 2. go").
 *
 *   T1  no folder level in the one-screen shape — every folder is open and
 *       headless, and a folder with no category on the event draws nothing;
 *   T2  the heading is "Cover your event", and under it "Covered N of M"
 *       through <Count>, counting booked or covered (`ringCoveredCount`);
 *   T3  each row: the name, "· N yours", ONE state word from the pure rule —
 *       the old count bubble and "✓ Covered" chip do not also draw;
 *   T4  "Add a category" (was "＋ Add to your event", 2026-10-26) is ONE
 *       dropdown of every category not on the event, grouped; picking one runs
 *       the shipped add — the row itself is guarded in `add-category-row.test.ts`;
 *   T5  "Not needed · Remove ‹Category›" names what it removes, and keeps the
 *       shipped confirm.
 *
 * Owner 3 Dec: retire the old bench. The flat category rows (T1 · T3 · T4 · T5) lived only in the deleted
 * `shortlist-categories.tsx`; the approved Find/My list (`prototypes/suppliers_simplest_2026-12-02/`) draws no category
 * rows, so those tests are retired. The heading words (T2's shell half) still ship and are kept.
 *
 * Source assertions, comments stripped (the bench is a client tree fed by a
 * server page; this runner has no DOM). The rules themselves are EXECUTED:
 * `categoryRowState` / `ringCoveredCount` in `lib/suppliers-shell.test.ts`,
 * the ring and the kept category in `lib/explore-in-plan.test.ts`.
 *
 * SABOTAGE, each seen red (2026-10-08; the PR body has the runs):
 *   T1 draw the folder heads · T2 count over all tiles, bare number
 *   T3 keep the count bubble · clip the name · T4 a second plus sign · chips per
 *      folder / every category listed
 *   T5 the old label
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors', '_components');
const SHELL = stripComments(readFileSync(join(DIR, 'services-takeover.tsx'), 'utf8'));

// T2 retired 3 Dec 2026 (PR 2, drawing suppliers_simplest_2026-12-02): the shell's section headings left with the
// Build body — the switch says "Find" and "My list" (`SUPPLIERS_MODE_LABEL`), so "Cover your event" names nothing.
test('T2 · the shell names no retired section heading', () => {
  assert.doesNotMatch(SHELL, /SECTION_HEADING|Cover your event/);
});
