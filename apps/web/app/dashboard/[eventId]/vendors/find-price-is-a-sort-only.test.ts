/**
 * 💸 FIND'S PRICE NEVER REMOVES A CARD (owner 2026-10-31, corpus DECISION_LOG "SEVEN OWNER ANSWERS" (1): *"sort only"*).
 *
 * Owner 3 Dec: retire the old bench. The old ⇅ (`find-sort-menu.tsx`) went with it, so the rules about that one sort
 * control (old S1 · S2 · S5) are retired with it — the approved Find (`prototypes/suppliers_simplest_2026-12-02/` S1)
 * draws no sort at all. What still applies to the new Find grid is kept:
 *
 *   S3  price never REMOVES a card: `FindFilters` has no price field, and with Rating at "any" every card passes —
 *       priced or unpriced, cheap or dear; the Find grid's read and rules filter nothing by price;
 *   S4  no range sheet: no `find-budget-range.tsx`, and no range input/state/scorer anywhere on Find.
 *
 * SABOTAGE, each seen red before this shipped:
 *   S3  put `price` back in `FIND_FILTERS_OFF` / drop a priced card   → "price never removes a card"
 *   S4  re-add a `FindBudgetRange` line                               → "no range sheet"
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments as strip } from '@/lib/strip-comments';
import { FIND_FILTERS_OFF, passesFindFilters, type FindCardRow } from '@/lib/find-service-cards';

const HERE = join(import.meta.dirname, '_components');
const LIB = join(import.meta.dirname, '..', '..', '..', '..', 'lib');
const GRID = strip(readFileSync(join(HERE, 'find-grid.tsx'), 'utf8'));
const RULES = strip(readFileSync(join(LIB, 'find-grid.ts'), 'utf8'));
const READ = strip(readFileSync(join(LIB, 'find-grid.server.ts'), 'utf8'));

test('S3 — price never removes a card: no price filter exists, every card passes at Rating "any"', () => {
  assert.deepEqual(Object.keys(FIND_FILTERS_OFF), ['rating'], 'the filters carry no price field');
  const shop = { rating: 4.8, reviewCount: 12 };
  const card = (fromPhp: number | null): FindCardRow => ({ serviceId: `s${fromPhp}`, profileId: 'p', service: 'catering', card: null, fromPhp });
  for (const p of [null, 1, 5_000, 80_000, 2_000_000]) {
    assert.equal(passesFindFilters(card(p), shop, FIND_FILTERS_OFF), true, `a ₱${p ?? '—'} card stays`);
  }
  for (const [name, src] of [['find-grid.tsx', GRID], ['lib/find-grid.ts', RULES], ['lib/find-grid.server.ts', READ]] as const) {
    assert.doesNotMatch(src, /priceBands|filters\.price|fromPhp\s*[<>]/, `${name} filters nothing by price`);
  }
});

test('S4 — no range sheet: nothing on Find asks for a price range', () => {
  assert.equal(existsSync(join(HERE, 'find-budget-range.tsx')), false, 'the range line is gone');
  for (const [name, src] of [['find-grid.tsx', GRID], ['lib/find-grid.ts', RULES], ['lib/find-grid.server.ts', READ]] as const) {
    assert.doesNotMatch(src, /FindBudgetRange|budgetRange|BudgetRange|rangeFitRatio|priceSpan|Your range/, `${name} asks no price range`);
  }
});
