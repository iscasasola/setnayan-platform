/**
 * find-thumb-row.test.ts — THE FLOATING ROW AT THE THUMB OF FIND (owner
 * 2026-10-07 evening; corpus `SUPPLIERS_BUILD_PLAN_2026-10-07_fable.md` § PR2
 * "UPDATED 2026-10-07 EVENING / LATE"; acceptance pictures 19–22):
 * ⇕ Expand all · Search all suppliers or add your own · ＋ Add your own.
 *
 *   T1  the row owns nothing and writes nothing — its three controls are the
 *       bench's own (open state, search text, the add form);
 *   T2  rule 4 — the box keeps its own text and the list hears it 250 ms after
 *       the last keystroke; the bench's old in-list search box is gone;
 *   T3  rule 5 — it rises once Find is on screen and slides down BEFORE the
 *       body swaps; a hidden Find body takes its row down;
 *   T4  rules 3 and 7 — one fit state for the row, the field keeps 60 %; the
 *       field is the frosted piece and Add keeps its full colour;
 *   T5  Expand all opens every category and a header tap folds just that one;
 *   T6  ＋ Add your own opens the form for the ONE open category, otherwise it
 *       asks which first — one dropdown of only the categories on the event;
 *   T7  an open category's header pins; the ONE open category is the scope of
 *       the words, the search and Add (2026-10-13 — the moment it opens; Expand
 *       all = everything); a pinned header's first tap goes back to its first
 *       card and a tap at its top folds it (rule 6). One Add on Find.
 *
 * Owner 3 Dec: retire the old bench. The approved Find (`prototypes/suppliers_simplest_2026-12-02/` S1) searches with
 * the shipped `SearchBox` at the top of the grid, so `FindThumbRow` is no longer mounted: T1 · T2 · T4 · T5 · T6 · T7
 * (the row, its expand-all, its add, the pinned category heads) are retired. T3's SHELL half — the body swaps only
 * after a risen row has slid down, and the shell tells every body which mode is on screen — still governs the switch
 * and is kept.
 *
 * Source assertions, comments stripped: the row is a portal over
 * `document.body` and this runner has no DOM. The open rule itself is EXECUTED
 * in `lib/suppliers-shell.test.ts` (`isCategoryOpen`), and the glass recipe in
 * `lib/floating-rows-are-glass.test.ts`.
 *
 * SABOTAGE, each seen red (2026-10-08; the PR body has the runs):
 *   T1 the row calls the search action itself   T2 search on every keystroke ·
 *   keep the in-list box   T3 stay up while Find is hidden · swap without the wait
 *   T4 drop the fit pass · call it where the row is not mounted · let the field
 *      shrink · frost Add   T5 a header tap closes them all
 *   T6 list every category in the dropdown
 *   T7 a scroll-box body · search everything while pinned · fold on the first tap
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors', '_components');
const code = (f: string) => stripComments(readFileSync(join(DIR, f), 'utf8'));

const SHELL = code('services-takeover.tsx');
const MODE = code('suppliers-mode.tsx');

/* ── T3 · rule 5 (the shell's half) ──────────────────────────────────────── */

test('T3 · the shell tells every body which one is on screen', () => {
  assert.match(SHELL, /const modeState = useMemo\(\(\) => \(\{ mode, leaving, thumbUp \}\), \[mode, leaving\]\);/);
  assert.match(SHELL, /<SuppliersModeContext\.Provider value=\{modeState\}>/);
  // Outside the shell a body renders as it would alone: Find, on screen, not leaving.
  assert.match(MODE, /createContext<SuppliersModeState>\(\{\s*mode: 'find',\s*leaving: false,\s*thumbUp: \{ current: false \},\s*\}\)/);
});

test('T3 · the body swaps only AFTER the row has slid down — and only when a row is up', () => {
  const goTo = SHELL.slice(SHELL.indexOf('const goToSection'), SHELL.indexOf('}, []);', SHELL.indexOf('const goToSection')));
  assert.match(
    goTo,
    /if \(nextMode !== modeRef\.current && thumbUp\.current && !prefersReducedMotion\(\)\) \{\s*setLeaving\(true\);\s*leaveTimer\.current = window\.setTimeout\(swap, THUMB_SLIDE_MS\);\s*return;\s*\}\s*swap\(\);/,
  );
  // The swap ends the wait — so a second press on the body being left brings its row back.
  assert.match(goTo, /flushSync\(\(\) => \{[\s\S]*?setLeaving\(false\);\s*\}\);/);
  assert.match(goTo, /if \(leaveTimer\.current != null\) window\.clearTimeout\(leaveTimer\.current\);/);
  assert.match(MODE, /export const THUMB_SLIDE_MS = 300;/);
});

