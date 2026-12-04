/**
 * The approved ledger archetype (`prototypes/archetype_data_roster_ledger_comparison_2026-08-01.html`,
 * owner-approved 2026-08-04, BINDING — port, never redraw) states its own rule:
 *
 *   > "Money rows, grouped by category, **every numeral right-aligned in Space
 *   > Mono like a bank book**. The running total is furniture."
 *
 * 🔑 RIGHT-ALIGNMENT ALONE DOES NOT MAKE A COLUMN LINE UP. Proportional figures
 * give ₱1,000 and ₱950 different widths, so the digits stagger even when the
 * right edges match. `tabular-nums` is what makes the figures equal-width.
 *
 * ⚖ WHAT THIS DELIBERATELY DOES **NOT** DEMAND — measured before writing, because
 * a guard that cries wolf teaches you to skim past the one time it is right:
 *   • a bare **₱ symbol** beside an input is not a numeral;
 *   • money inside a **sentence** ("₱4,500 in your build") is prose — forcing it
 *     mono would make the sentence read like a receipt;
 *   • the vendor CARDS' serif-italic price (`.price` / `.hprice`) is a different
 *     archetype's treatment, applied consistently, and is not a ledger row.
 * All three were read and cleared. This guard covers ROWS in a list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
// 3 Dec 2026 (PR 2, drawing suppliers_simplest_2026-12-02): the locked build's cost column (`build-locked.tsx`,
// `RowPrice`) left with the Build tab. The money rows a couple compares now are Compare sets (S12) and Compare in a
// category (S8): the same ledger rule — equal-width figures, and a missing price STATED, never an empty space.
const SETS = join(WEB, 'app/dashboard/[eventId]/vendors/_components/sets-sheet.tsx');
const CATEGORY = join(WEB, 'app/dashboard/[eventId]/vendors/_components/category-compare.tsx');

test('the compare screens\' money uses equal-width figures', () => {
  const sets = stripComments(readFileSync(SETS, 'utf8'));
  const cell = sets.slice(sets.indexOf('function Cell('), sets.indexOf('function Total('));
  assert.match(cell, /\{c\.money \? <span className="block tabular-nums[^"]*">\{c\.money\}<\/span>/, 'a set row prints proportional figures');
  const total = sets.slice(sets.indexOf('function Total('));
  assert.match(total, /<b className="block tabular-nums">\{words\}<\/b>/, 'a set total prints proportional figures');
  const cat = stripComments(readFileSync(CATEGORY, 'utf8'));
  const quote = cat.slice(cat.indexOf("key: 'quote'"), cat.indexOf("key: 'until'"));
  assert.match(quote, /tabular-nums/, 'the quote row prints proportional figures');
});

test('a missing price is stated, never an empty space', () => {
  const lib = stripComments(readFileSync(join(WEB, 'lib/sets.ts'), 'utf8'));
  assert.match(lib, /const price = r\.costPhp == null \? 'No price yet' : `\$\{from \? 'from ' : ''\}\$\{formatPhp\(r\.costPhp\)\}`;/);
  const cmp = stripComments(readFileSync(join(WEB, 'lib/category-compare.ts'), 'utf8'));
  assert.match(cmp, /: \{ words: COMPARE_WORDS\.noPrice, from: true \}/);
});
