/**
 * THE SET STRIP SAYS WHAT IT DOES NOT KNOW — drawing `suppliers_simplest_2026-12-02` S7 (3 Dec 2026):
 *
 *   "The total uses each starred supplier's quote if one is in, else their card's "from" price. Then it is marked
 *    estimate. A total or budget that fails to read says "Couldn't read", never ₱0."
 *
 * It replaces `the-money-tiles-say-what-they-do-not-know.test.ts`, whose three tiles left with the Build tab. The
 * lesson it carried still holds — a correct value one scope away from the screen changes no pixel — so this holds
 * both the rule (pure) and its wiring (the page hands the ONE price map to every figure that sums a set).
 *
 * Sabotage (3 Dec 2026, each red once, then restored): the tally ignores its price map (1 red); "No prices yet"
 * → `formatPhp(0)` (2 red); a failed budget read handed in as null (3 red); the live tally handed an empty price map
 * (4 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildTally } from './suppliers-shell';
import { setStripTotalOf, LIST_WORDS } from './my-list';
import { formatPhp } from './php';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const PAGE = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/vendors/page.tsx'), 'utf8'));

const child = (vendorId: string, status: string, rolled: number | null, starred = true) => ({
  picks: [{ vendor_id: vendorId, raw_status: status, rolled_cost_php: rolled }],
  buildPickVendorIds: starred ? [vendorId] : [],
  coveredBy: null,
});

test('1 · a ★ not booked yet counts at its quote, else its "from" — a booked one at what was agreed', () => {
  const kids = [child('v-booked', 'deposit_paid', 50000), child('v-quote', 'considering', null), child('v-from', 'considering', 1000)];
  const plain = buildTally(kids, 5_000_000);
  assert.equal(plain.knownPhp, 50000 + 1000, 'without the map, the row’s own recorded price');
  assert.equal(plain.unpriced, 1);
  const priced = buildTally(kids, 5_000_000, { 'v-quote': 30000, 'v-from': 20000 });
  assert.equal(priced.knownPhp, 50000 + 30000 + 20000);
  assert.equal(priced.unpriced, 0);
});

test('2 · nothing priced is said — never ₱0', () => {
  const t = setStripTotalOf({ knownPhp: 0, unpriced: 2, budgetPhp: 200000, hasCandidates: true });
  assert.equal(t.words, `${LIST_WORDS.noPrices} · your budget ${formatPhp(200000)}`);
  assert.ok(!t.words.includes(formatPhp(0)));
  assert.equal(t.estimate, false, 'no figure, nothing to call an estimate');
});

test('3 · the total against the budget, marked estimate; a failed budget read says "Couldn’t read"', () => {
  assert.deepEqual(setStripTotalOf({ knownPhp: 150000, unpriced: 0, budgetPhp: 200000, hasCandidates: true }), {
    words: `${formatPhp(150000)} of your ${formatPhp(200000)} budget`,
    estimate: true,
  });
  assert.equal(setStripTotalOf({ knownPhp: 150000, unpriced: 0, budgetPhp: 200000, hasCandidates: false }).estimate, false);
  assert.equal(setStripTotalOf({ knownPhp: 150000, unpriced: 1, budgetPhp: 200000, hasCandidates: false }).estimate, true);
  assert.equal(setStripTotalOf({ knownPhp: 150000, unpriced: 0, budgetPhp: null, hasCandidates: false }).words, `${formatPhp(150000)} · no budget set`);
  const unread = setStripTotalOf({ knownPhp: 150000, unpriced: 0, budgetPhp: 'unread', hasCandidates: false });
  assert.equal(unread.words, `${formatPhp(150000)} · budget: ${LIST_WORDS.unread}`);
  assert.doesNotMatch(unread.words, /no budget/);
  // The page hands a failed event read in as 'unread', to the strip and to Compare sets alike.
  assert.match(PAGE, /const setBudgetPhp: SetBudget = eventCtx\.error \? 'unread' : budgetHidden \? 'hidden' : buildBudgetPhp;/);
  assert.match(PAGE, /budgetPhp: setBudgetPhp,\s*estimate:/);
  assert.match(PAGE, /<SetsControl[\s\S]{0,200}budgetPhp=\{setBudgetPhp\}/);
});

test('a seat without Budget & payments reads no word about the budget, and a host still does', () => {
  const at = (budgetPhp: 'hidden' | null, knownPhp: number, unpriced = 0) =>
    setStripTotalOf({ knownPhp, unpriced, budgetPhp, hasCandidates: true });
  assert.deepEqual(at('hidden', 150000), { words: formatPhp(150000), estimate: true });
  // A hidden price reads as none: never "No prices yet", and never left out of a sum that looks whole.
  assert.deepEqual(at('hidden', 0, 1), { words: '', estimate: false });
  assert.deepEqual(at('hidden', 20000, 1), { words: '', estimate: false });
  assert.ok(at(null, 0, 1).words.startsWith(LIST_WORDS.noPrices), 'a host with no prices is still told so');
  assert.match(at(null, 150000).words, /no budget set/);
  // The page asks the seat, and hands the answer to every place that would say "no budget set".
  assert.match(PAGE, /budgetHidden = isDelegateWithoutArea\(viewer, 'budget'\)/);
  assert.match(PAGE, /<QuoteFillRow[^>]*budgetHidden=\{budgetHidden\}/);
});

test('4 · ONE price rule for every figure that sums a set — the strip, the live tally and the set lines', () => {
  assert.match(PAGE, /const quote = quoteOf\(standingsByVendorId\[v\.vendor_id\]\);/);
  assert.match(PAGE, /const from = enrichmentByVendorId\.get\(v\.vendor_id\)\?\.starting_price_php \?\? null;/);
  assert.match(PAGE, /buildTally\(buildChildren, model\.chosenCentavos, setPhpOf\)/, 'the strip’s total ignores the rule');
  assert.match(PAGE, /candidatePhpOf: setPhpOf,/, 'the live tally (the cart peek) ignores the rule');
  assert.match(PAGE, /priceByVendorId\.set\(p\.vendor_id, agreed \? p\.rolled_cost_php : \(setPhpOf\[p\.vendor_id\] \?\? p\.rolled_cost_php\)\)/, 'the set lines (Sets, Compare sets) ignore the rule');
  assert.match(PAGE, /fromVendorIds=\{\[\.\.\.setFromIds\]\}/, 'Compare sets cannot say "from"');
});
