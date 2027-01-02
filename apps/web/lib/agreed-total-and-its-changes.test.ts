/**
 * agreed-total-and-its-changes.test.ts — THE GUARD IS THE DELIVERABLE.
 *
 * Owner, 2026-09-09, asked whether a price change after a lock should REPLACE
 * the agreed total or sit BESIDE it: **"Both, shown separately."** He was told
 * plainly that this is the most work, and that TWO NUMBERS TO KEEP IN STEP IS
 * EXACTLY HOW THE CURRENT DEFECT HAPPENED — and chose it anyway.
 *
 * ⇒ So this file is not decoration around a feature. It is the other half of
 *   the ruling: the two numbers are pinned AGAINST EACH OTHER, not merely both
 *   computed.
 *
 * What it holds, in the order the money moves:
 *   1. `agreed` is the SUM OF THE PARTS THAT DRAW IT. Not a second total that
 *      happens to match — the same expression, so there is nothing to drift.
 *   2. A CHANGE never erases the agreed price. ₱100,000 with a −₱15,000 change
 *      is ₱85,000 — and the −₱15,000 is still on screen as its own line.
 *   3. A BREAKDOWN still replaces it. This is not symmetric and must not be
 *      "tidied" into symmetry: all 12 suppliers carrying line items in
 *      production sum to their headline EXACTLY, so riding those on top doubles
 *      every one of them.
 *   4. A change rides in EVERY branch — headline, breakdown, catalogue, package,
 *      listing — because a delta that only lands for some suppliers is the worst
 *      shape a money bug can have.
 *   5. The THREE readers agree on one fixture. `lib/budget-truth.ts` (centavos)
 *      and `lib/budget.ts` (pesos, twice) each used to carry a hand-copied
 *      cascade; two of the three had never inherited R12. They now share one
 *      function, and this file fails if a fourth cascade appears.
 *   6. Only the two SECURITY DEFINER functions may author a change delta, and the couple’s
 *      surface shows it separately with no delete control.
 *   7. ONE PRICE EVERYWHERE (owner 2026-09-11, "Show the total now"). Every file
 *      that reads `total_cost_php` is on a roster: it shows the agreed total NOW
 *      through `agreedTotalNow`, or it hands the row to one that does, or it is
 *      named as something other than a price shown to a person. A new reader
 *      fails here until someone decides which.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  agreedTotalNow,
  fetchChangeLinesByVendor,
  resolveAgreedTotal,
  splitVendorLines,
  sumAmountPhp,
  withAgreedTotalNow,
} from '@/lib/agreed-total-and-its-changes';
import {
  computeEventMoney,
  type LineItemMoneyRow,
  type MoneyInputs,
  type VendorMoneyRow,
} from '@/lib/budget-truth';
import type { VendorPricingLookup } from '@/lib/budget';
import { legacyCommittedVendorsPhp } from '@/lib/budget-page-money';
import { stripComments } from '@/lib/strip-comments';
import { lockFreezeLine } from '@/lib/lock-freeze-copy';

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATION = join(
  HERE,
  '../../../supabase/migrations/20271218458148_a_change_rides_on_the_agreed_total.sql',
);
const BUDGET_TS = join(HERE, 'budget.ts');
const BUDGET_TRUTH_TS = join(HERE, 'budget-truth.ts');
const BUDGET_PAGE = join(HERE, '../app/dashboard/[eventId]/budget/page.tsx');
const AMENDMENT_CARD = join(HERE, '../app/_components/chat-amendment-card.tsx');
const ITEMIZATION_CARD = join(
  HERE,
  '../app/dashboard/[eventId]/_components/vendor-itemization-card.tsx',
);

const NOW = new Date('2026-06-01T00:00:00Z');

const inputs = (over: Partial<MoneyInputs> = {}): MoneyInputs => ({
  now: NOW,
  targetCentavos: null,
  vendors: [],
  lineItems: [],
  payments: [],
  orders: [],
  costs: [],
  pricing: new Map() as VendorPricingLookup,
  packageLockedCentavos: new Map(),
  benchmarks: [],
  ...over,
});

const vendor = (over: Partial<VendorMoneyRow> & { vendor_id: string }): VendorMoneyRow => ({
  event_id: 'e1',
  category: 'photographer',
  vendor_name: 'Kasal Studios',
  status: 'contracted',
  total_cost_php: null,
  transport_php: null,
  food_allowance_php: null,
  deposit_paid_php: null,
  covers_plan_groups: [],
  archived_at: null,
  voided_by_fraud: false,
  package_role: null,
  event_vendor_package_id: null,
  marketplace_vendor_id: null,
  ...over,
});

const line = (
  id: string,
  amountPhp: number,
  isChange: boolean | null | undefined,
): LineItemMoneyRow => ({
  line_item_id: id,
  vendor_id: 'a',
  label: isChange ? 'Change order: extra hour' : 'Deposit',
  amount_php: amountPhp,
  due_date: null,
  ...(isChange === undefined ? {} : { is_change_delta: isChange }),
});

// ───────────────────────────────────────────────────────────────────────────
// 1 · THE PIN ITSELF
// ───────────────────────────────────────────────────────────────────────────

test('agreed IS the sum of the parts that draw it — across every branch', () => {
  // A matrix, not one happy case: a surface prints `agreed` while the rows
  // under it print the parts, so the only defensible guarantee is that they are
  // the same arithmetic in every combination, including the signs.
  const money = [0, 100_000, -15_000];
  let checked = 0;
  for (const headline of money) {
    for (const catalogue of [0, 60_000]) {
      for (const breakdown of money) {
        for (const changes of money) {
          for (const isPackageAnchor of [false, true]) {
            for (const listingEstimate of [false, true]) {
              const r = resolveAgreedTotal({
                headline,
                catalogue,
                breakdown,
                changes,
                isPackageAnchor,
                packageLocked: 250_000,
                listingEstimate,
              });
              assert.equal(
                r.agreed,
                r.pricePart + r.breakdownPart + r.changesPart,
                `agreed drifted from its parts at ${JSON.stringify({
                  headline,
                  catalogue,
                  breakdown,
                  changes,
                  isPackageAnchor,
                  listingEstimate,
                })}`,
              );
              assert.equal(r.basePart, r.pricePart + r.breakdownPart, 'basePart drifted');
              // COUNTED ⇔ DRAWN. `billBreakdown` is what tells a surface to
              // draw the breakdown rows; if the total counted them while the
              // surface did not draw them, the number on screen and the rows
              // under it would disagree — which is the entire defect, wearing
              // the other costume.
              assert.equal(
                r.breakdownPart,
                r.billBreakdown ? breakdown : 0,
                'the total counts breakdown lines the surface is told not to draw',
              );
              // 4 · THE CHANGE RIDES IN EVERY BRANCH. Never gated, never
              // dropped — not on a package, not on a listing estimate, not on a
              // catalogue-priced supplier.
              assert.equal(
                r.changesPart,
                changes,
                'a settled change was dropped by a branch — a delta that lands ' +
                  'for only some suppliers is the worst shape a money bug has',
              );
              checked += 1;
            }
          }
        }
      }
    }
  }
  assert.ok(checked >= 200, `the matrix collapsed to ${checked} cases — it proves nothing`);
});

// ───────────────────────────────────────────────────────────────────────────
// 2 · THE RULING, IN MONEY
// ───────────────────────────────────────────────────────────────────────────

test('a CHANGE adjusts the agreed price — it does not erase it', () => {
  const before = computeEventMoney(
    inputs({ vendors: [vendor({ vendor_id: 'a', total_cost_php: 100_000 })] }),
  );
  assert.equal(before.committed, 100_000);

  const after = computeEventMoney(
    inputs({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 100_000 })],
      lineItems: [line('chg-1', -15_000, true)],
    }),
  );

  // ⚠ THE NUMBER THE OWNER ASKED FOR. Before the ruling this was −15,000: the
  // ₱100,000 was deleted and the couple was billed the delta alone.
  assert.equal(
    after.committed,
    85_000,
    'A settled change must ADJUST the agreed total, not replace it (owner ' +
      '2026-09-09, "Both, shown separately").',
  );

  // …AND SHOWN SEPARATELY. The second half of the ruling: the change is still a
  // line of its own, traceable to its row, under its own source.
  const changeLines = after.lines.filter((l) => l.source === 'vendor_change_delta');
  assert.equal(changeLines.length, 1, 'the change vanished from the ledger');
  assert.equal(changeLines[0]!.amountPhp, -15_000);
  assert.equal(changeLines[0]!.sourceRef, 'chg-1');
  assert.ok(
    after.sources.some((s) => s.source === 'vendor_change_delta'),
    'the change has no source note, so no surface can name where it came from',
  );

  // And the two halves are the same arithmetic, not two computations that agree.
  const priceLines = after.lines.filter((l) => l.vendorId === 'a');
  assert.equal(
    priceLines.reduce((acc, l) => acc + l.amountPhp, 0),
    after.committed,
    'the lines on screen do not add up to the total on screen',
  );
});

test('a BREAKDOWN still replaces the headline — production forbids the symmetric fix', () => {
  // Hain Catering: ₱225,000 headline, 2 lines summing to ₱225,000. Riding those
  // on top reports ₱450,000. This asymmetry is deliberate; do not "tidy" it.
  const m = computeEventMoney(
    inputs({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 225_000 })],
      lineItems: [line('b1', 125_000, false), line('b2', 100_000, undefined)],
    }),
  );
  assert.equal(
    m.committed,
    225_000,
    'Breakdown lines began riding ON TOP of the headline. Every supplier in ' +
      'production that carries line items sums to their headline exactly — this ' +
      'change doubles all 12 of them.',
  );

  // Pinned at the BRANCH as well as at the total, because the total alone is
  // satisfied by two different wrong answers cancelling out.
  const r = resolveAgreedTotal({ headline: 225_000, catalogue: 0, breakdown: 225_000, changes: 0 });
  assert.equal(r.baseSource, 'breakdown');
  assert.equal(r.pricePart, 0, 'the headline is superseded by the breakdown, not added to it');
  assert.equal(r.billBreakdown, true);
});

test('an unflagged row means BREAKDOWN — the safe direction for every row that already exists', () => {
  const { breakdown, changes } = splitVendorLines([
    { is_change_delta: undefined },
    { is_change_delta: null },
    { is_change_delta: false },
    { is_change_delta: true },
  ]);
  assert.equal(breakdown.length, 3, 'absent/null must keep today’s meaning');
  assert.equal(changes.length, 1);
});

test('both meanings on one supplier: the breakdown prices them, the change adjusts it', () => {
  const m = computeEventMoney(
    inputs({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 999_999 })],
      lineItems: [
        line('b1', 60_000, false),
        line('b2', 40_000, false),
        line('c1', 12_500, true),
      ],
    }),
  );
  // Headline superseded by the breakdown (100,000), change rides on top.
  assert.equal(m.committed, 112_500);
  assert.equal(m.lines.filter((l) => l.source === 'vendor_line_item').length, 2);
  assert.equal(m.lines.filter((l) => l.source === 'vendor_change_delta').length, 1);
});

// ───────────────────────────────────────────────────────────────────────────
// 5 · THE THREE READERS CANNOT DRIFT
// ───────────────────────────────────────────────────────────────────────────

test('budget-truth (centavos) and the shared rule (pesos) report the same agreed total', () => {
  const cases = [
    { headline: 100_000, lines: [line('c', -15_000, true)] },
    { headline: 100_000, lines: [line('b', 40_000, false), line('c', 5_000, true)] },
    { headline: 0, lines: [line('b', 40_000, false)] },
    { headline: 80_000, lines: [] as LineItemMoneyRow[] },
    { headline: 80_000, lines: [line('c1', -90_000, true)] }, // net-negative: R12
  ];
  for (const c of cases) {
    const viaTruth = computeEventMoney(
      inputs({
        vendors: [vendor({ vendor_id: 'a', total_cost_php: c.headline })],
        lineItems: c.lines,
      }),
    ).committed;
    const split = splitVendorLines(c.lines);
    const viaRule = resolveAgreedTotal({
      headline: c.headline,
      catalogue: 0,
      breakdown: sumAmountPhp(split.breakdown),
      changes: sumAmountPhp(split.changes),
    }).agreed;
    assert.equal(
      viaTruth,
      viaRule,
      `the money resolver and the shared rule disagree at ${JSON.stringify(c)} — ` +
        'they are supposed to BE the same rule',
    );
  }
});

test('no reader keeps a fourth copy of the cascade', () => {
  // ANCHOR FIRST: if the shared rule were renamed, "nobody hand-rolls it" would
  // pass vacuously on files that no longer call anything.
  for (const [name, path] of [
    ['budget.ts', BUDGET_TS],
    ['budget-truth.ts', BUDGET_TRUTH_TS],
  ] as const) {
    const src = stripComments(readFileSync(path, 'utf8'));
    assert.ok(
      (src.match(/resolveAgreedTotal\s*\(/g) ?? []).length >= 1,
      `${name} no longer calls resolveAgreedTotal — it grew its own cascade back.`,
    );
    assert.ok(
      (src.match(/splitVendorLines\s*\(/g) ?? []).length >= 1,
      `${name} no longer splits change lines from breakdown lines.`,
    );
    // The shape of the old hand-rolled cascade. Its distinguishing feature was
    // a `> 0` test on a summed manual total — the exact form that discarded a
    // net credit (R12) and that `lib/budget.ts` never inherited the fix for.
    assert.equal(
      (src.match(/manualItemized\s*>\s*0/g) ?? []).length,
      0,
      `${name} has a hand-rolled itemised cascade again. There is one rule, in ` +
        'lib/agreed-total-and-its-changes.ts. Three copies is how these drifted.',
    );
  }
  // budget.ts has TWO readers; both ask the one function that holds the shared rule.
  const budgetSrc = stripComments(readFileSync(BUDGET_TS, 'utf8'));
  assert.equal((budgetSrc.match(/resolveAgreedTotal\s*\(/g) ?? []).length, 1, 'budget.ts grew a second copy of the rule');
  assert.equal(
    (budgetSrc.match(/\.\.\.bookingFigures\(vendor, pricing, myLineItems, paid\.paidTotal\)/g) ?? []).length,
    2,
    'fetchVendorBudgetSummary and fetchBudgetSnapshot must both go through bookingFigures — fixing one of a pair is how ' +
      'this defect survived its first repair.',
  );
});

test('the flag-OFF strip counts changes too — the two numbers on that screen match', () => {
  // THE SCREEN THE OWNER WILL ACTUALLY BE LOOKING AT. `NEXT_PUBLIC_BUDGET_TRUTH_ENABLED`
  // is read on the server only, so a session cannot know its value; with it OFF
  // the strip prints this legacy figure while each supplier's card prints
  // `itemizedTotal`. Before the ruling those two could not agree after a change
  // order, and the reassuring one was on top.
  const confirmed = (s: string) => s === 'contracted' || s === 'deposit_paid';
  const rows = [
    {
      vendor: { status: 'contracted', total_cost_php: 100_000 },
      lineItems: [
        { amount_php: -15_000, is_change_delta: true },
        { amount_php: 60_000, is_change_delta: false },
      ],
    },
    {
      // Not confirmed → contributes nothing, change or no change (BA2).
      vendor: { status: 'considering', total_cost_php: 80_000 },
      lineItems: [{ amount_php: 9_000, is_change_delta: true }],
    },
  ];
  assert.equal(
    legacyCommittedVendorsPhp(rows, confirmed),
    85_000,
    'The strip is back to summing headlines alone: a change the couple and the ' +
      'supplier agreed is missing from Committed while the supplier’s own card ' +
      'shows it. Two numbers, one screen, disagreeing.',
  );

  // And the BREAKDOWN line above must NOT be added — it itemises the ₱100,000,
  // it does not extend it. 100,000 + 60,000 = 160,000 is the doubling bug.
  assert.notEqual(legacyCommittedVendorsPhp(rows, confirmed), 145_000);
  assert.notEqual(legacyCommittedVendorsPhp(rows, confirmed), 160_000);
});

test('the budget page does not keep its own copy of that sum', () => {
  const src = stripComments(readFileSync(BUDGET_PAGE, 'utf8'));
  assert.equal(
    (src.match(/legacyCommittedVendorsPhp\s*\(/g) ?? []).length,
    1,
    'budget/page.tsx no longer calls legacyCommittedVendorsPhp — the committed ' +
      'figure went back to being six untestable lines inside a page.',
  );
  assert.equal(
    (src.match(/total_cost_php/g) ?? []).length,
    0,
    'budget/page.tsx reads total_cost_php directly again. That is the hand-rolled ' +
      'committed figure returning, and it cannot see change lines.',
  );
});

// ───────────────────────────────────────────────────────────────────────────
// 6 · WHO MAY AUTHOR A CHANGE, AND HOW IT IS SHOWN
// ───────────────────────────────────────────────────────────────────────────

test('only the two server functions stamp is_change_delta', () => {
  const sql = readFileSync(MIGRATION, 'utf8');
  // Each author's OWN body must write TRUE — a single regex over the whole file
  // would be satisfied by one of them alone.
  const bodyOf = (fn: string): string => {
    const at = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}`);
    assert.ok(at >= 0, `the migration no longer defines ${fn}`);
    const end = sql.indexOf('$function$;', at);
    assert.ok(end > at, `${fn} has no closing $function$ — re-anchor this guard`);
    return sql.slice(at, end);
  };
  for (const fn of ['accept_change_order', 'record_agreed_price_change']) {
    assert.ok(
      /is_change_delta\)\s*\n\s*VALUES[\s\S]*?TRUE\)/.test(bodyOf(fn)),
      `${fn} stopped stamping is_change_delta = TRUE. Without it a settled delta ` +
        'reads as an itemisation and DELETES the price it adjusts.',
    );
  }

  // No application code may set it. The fact is authored by the SECURITY
  // DEFINER functions that are the only legitimate authors of a settled delta
  // (and the database refuses a browser session that tries — see
  // tests/db/a-change-after-the-lock-keeps-both-numbers.db.test.ts); an insert
  // path that set it from the app would let a hand-typed line ride on top of a
  // price the supplier never agreed to move.
  const appWriters = [
    join(HERE, '../app/dashboard/[eventId]/budget/actions.ts'),
    join(HERE, '../app/dashboard/[eventId]/budget/cost-actions.ts'),
    join(HERE, 'chat-lock-booking.server.ts'),
    join(HERE, '../app/_components/negotiation-actions.ts'),
  ];
  for (const f of appWriters) {
    const src = stripComments(readFileSync(f, 'utf8'));
    assert.equal(
      (src.match(/is_change_delta/g) ?? []).length,
      0,
      `${f} writes is_change_delta. Only the server functions may.`,
    );
  }
});

test('the couple’s card shows a change separately, and cannot delete it', () => {
  const src = stripComments(readFileSync(ITEMIZATION_CARD, 'utf8'));
  assert.ok(
    src.includes('Changes since you booked'),
    'the change section lost its heading — a settled delta is back among the ' +
      'couple’s own additions with nothing saying what it is',
  );
  // A line the couple took out of a package stands here too, and that was theirs alone.
  assert.ok(!src.includes('you both agreed'), 'the heading says the supplier agreed to a line the couple took out');
  assert.ok(
    (src.match(/changeLines\.map/g) ?? []).length === 1,
    'the change lines are no longer rendered as their own list',
  );
  assert.ok(
    (src.match(/manualLines\.map/g) ?? []).length === 1,
    'the couple’s own additions list stopped iterating the BREAKDOWN lines — ' +
      'it is showing change deltas again, with a delete control on them',
  );
  // The delete control belongs to the couple's own lines only. Exactly one
  // deleteLineItem form may exist in this file.
  assert.equal(
    (src.match(/action=\{deleteLineItem\}/g) ?? []).length,
    1,
    'a second delete control appeared. If it is on the change list, one side ' +
      'can now erase something both sides agreed — and the change-order trail ' +
      'keeps saying "accepted", which is the drift this whole build removes.',
  );
});

test('the card prints BOTH numbers around the changes, from the same arithmetic', () => {
  // The owner's words were "Both, shown separately": the price they agreed, the
  // change, and what it is now. The two ends must be the resolver's own parts,
  // never a subtraction done in the page.
  const budgetSrc = stripComments(readFileSync(BUDGET_TS, 'utf8'));
  assert.equal(
    (budgetSrc.match(/agreedBeforeChanges:\s*agreed\.basePart/g) ?? []).length,
    1,
    'bookingFigures, which both summary builders use, must carry agreedBeforeChanges straight from basePart — ' +
      'a second computation of "the price before changes" is how two numbers drift',
  );
  const card = stripComments(readFileSync(ITEMIZATION_CARD, 'utf8'));
  const at = card.indexOf('Changes since you booked');
  assert.ok(at >= 0, 'the change section is gone — re-anchor');
  const end = card.indexOf("priceSource === 'manual'", at);
  assert.ok(end > at, 'the change section no longer sits above the manual-entry block — re-anchor');
  const section = card.slice(at, end);
  assert.ok(
    section.includes('Agreed price before changes') && section.includes('{formatPhp(agreedBeforeChangesPhp)}'),
    'the agreed price before the change is no longer printed beside the change',
  );
  assert.ok(
    section.includes('Agreed total now') && section.includes('{formatPhp(suggestTotalPhp)}'),
    'the agreed total after the change is no longer printed under it',
  );
  assert.ok(
    card.includes('agreedBeforeChangesPhp={agreedBeforeChanges}') &&
      card.includes('suggestTotalPhp={itemizedTotal}'),
    'the section is fed something other than the summary\'s own two parts',
  );
});

// ───────────────────────────────────────────────────────────────────────────
// 7 · AND THE SENTENCE THAT WENT WITH IT
//
// ⚖ WHICH SENTENCE IS TRUE — decided 2026-09-11, and the test now agrees with
// the code rather than being silenced. This branch once wrote its own inline
// notice ("You locked this price" / "The couple locked this price"). #5393 then
// landed `lockFreezeLine`, which READS THE BOOKING'S OWN `lock_request_state`
// and can reach the booked sentence ("Deal locked — price frozen.") only from a
// real booking; every other state says, in the viewer's own words, that the
// price is frozen and nobody is booked yet. That is the TRUE one: it claims a
// booking exactly when one exists, where the inline sentence could only ever
// claim the press. So the card delegates to it, and this section pins that —
// including the case this build adds (a new Deal on an already-booked
// supplier: state 'locked', and "Deal locked" is then simply true).
// ───────────────────────────────────────────────────────────────────────────

test('the lock notice comes from lockFreezeLine, and only a real booking says "Deal locked"', () => {
  const src = stripComments(readFileSync(AMENDMENT_CARD, 'utf8'));

  // ANCHOR: if the lock block were removed or renamed, "no false claim" would
  // pass vacuously on a file that no longer renders anything.
  assert.ok(
    src.includes('data.lockedAt'),
    'the amendment card no longer renders a locked state — re-anchor this guard',
  );
  assert.equal(
    (src.match(/lockFreezeLine\s*\(/g) ?? []).length,
    1,
    'the card no longer asks lockFreezeLine for its sentence — the one module that ' +
      'knows whether a booking exists',
  );
  assert.ok(
    src.includes('{freezeLine.text}'),
    'the card computes the sentence but no longer renders it',
  );

  // 🔴 NO INLINE COPY OF THE MONEY CLAIM. Two sentences for one claim is how a
  // screen ends up saying "locked" beside a request that has not been answered.
  assert.equal(
    (src.match(/Deal locked/g) ?? []).length,
    0,
    'The card carries its own "Deal locked" again. Only lockFreezeLine may say it, ' +
      'and only from a real booking.',
  );
  assert.equal((src.match(/price frozen/gi) ?? []).length, 0, 'an inline frozen sentence is back');

  // BEHAVIOUR, not source: every state that is NOT a booking, for both voices,
  // with and without a saved price, must not claim one.
  const notBooked = ['requested', 'declined', 'expired', 'cancelled', 'none', null, undefined] as const;
  for (const state of notBooked) {
    for (const viewerRole of ['couple', 'vendor'] as const) {
      for (const priceFrozen of [true, false]) {
        const line = lockFreezeLine({ state, viewerRole, priceFrozen });
        assert.ok(
          !line.text.includes('Deal locked'),
          `"Deal locked" was claimed with no booking (state=${String(state)}, ${viewerRole})`,
        );
      }
    }
  }
  // …and the one state that IS a booking says so — the post-lock Deal case.
  assert.equal(
    lockFreezeLine({ state: 'locked', viewerRole: 'couple', priceFrozen: true }).tone,
    'booked',
  );

  // ROLE. The supplier must not read an announcement about an act they did not
  // perform: an ASK reads differently to each side.
  const toCouple = lockFreezeLine({ state: 'requested', viewerRole: 'couple', priceFrozen: true });
  const toSupplier = lockFreezeLine({ state: 'requested', viewerRole: 'vendor', priceFrozen: true });
  assert.notEqual(toCouple.text, toSupplier.text, 'both people read the same sentence again');
});

// ───────────────────────────────────────────────────────────────────────────
// 7 · ONE PRICE EVERYWHERE — owner 2026-09-11, "Show the total now"
// ───────────────────────────────────────────────────────────────────────────
//
// Shown the budget reading "Agreed price before changes ₱100,000 · New deal
// agreed in chat (price lowered) −₱15,000 · Agreed total now ₱85,000", the
// owner ruled that every OTHER screen — the couple's supplier list, the event
// home's committed figure, the Decisions payments line, the supplier's own
// figures — shows ₱85,000. Only the budget and the per-supplier page draw the
// breakdown.

test('agreedTotalNow is the budget’s own number on the headline branch', () => {
  const lines = [
    { amount_php: -15_000, is_change_delta: true },
    // A BREAKDOWN line itemises the ₱100,000 — never added to it.
    { amount_php: 60_000, is_change_delta: false },
    { amount_php: '40000.00', is_change_delta: null },
  ];
  assert.equal(agreedTotalNow(100_000, lines), 85_000);
  assert.equal(agreedTotalNow('100000.00', lines), 85_000, 'PostgREST NUMERIC arrives as a string');
  assert.equal(
    agreedTotalNow(100_000, lines),
    resolveAgreedTotal({
      headline: 100_000,
      catalogue: 0,
      breakdown: 0,
      changes: sumAmountPhp(splitVendorLines(lines).changes),
    }).agreed,
    'agreedTotalNow grew its own arithmetic',
  );
  assert.equal(agreedTotalNow(100_000, null), 100_000, 'no lines loaded → the headline, as before');
  assert.equal(agreedTotalNow(null, []), null, '"no price yet" must stay null, not become ₱0');
  assert.equal(agreedTotalNow(null, [{ amount_php: 5_000, is_change_delta: true }]), 5_000);
});

test('withAgreedTotalNow folds only the rows that have a change, and never mutates', () => {
  const rows = [
    { vendor_id: 'a', total_cost_php: 100_000 as number | null, category: 'photo' },
    { vendor_id: 'b', total_cost_php: 50_000 as number | null, category: 'film' },
  ];
  const byVendor = new Map([['a', [{ amount_php: -15_000, is_change_delta: true }]]]);
  const out = withAgreedTotalNow(rows, byVendor);
  assert.equal(out[0]!.total_cost_php, 85_000);
  assert.equal(out[1]!.total_cost_php, 50_000);
  assert.equal(out[1], rows[1], 'an unchanged row should pass through as-is');
  assert.equal(rows[0]!.total_cost_php, 100_000, 'the loaded row was mutated');
});

test('fetchChangeLinesByVendor reads only change lines, groups them, and reports a refusal', async () => {
  const calls: Array<[string, unknown]> = [];
  const fake = (result: { data: unknown[] | null; error: { message: string } | null }) =>
    ({
      from: (t: string) => {
        calls.push(['from', t]);
        const b = {
          select: (c: string) => (calls.push(['select', c]), b),
          eq: (c: string, v: unknown) => (calls.push([`eq:${c}`, v]), b),
          then: (res: (r: typeof result) => unknown) => Promise.resolve(result).then(res),
        };
        return b;
      },
    }) as never;
  const ok = await fetchChangeLinesByVendor(
    fake({
      data: [
        { vendor_id: 'a', amount_php: -15_000, is_change_delta: true },
        { vendor_id: 'a', amount_php: 2_000, is_change_delta: true },
        { vendor_id: 'b', amount_php: 500, is_change_delta: true },
      ],
      error: null,
    }),
    'e1',
  );
  assert.equal(ok.error, null);
  assert.equal(ok.byVendor.get('a')!.length, 2);
  assert.deepEqual(calls.find(([k]) => k === 'eq:is_change_delta'), ['eq:is_change_delta', true]);
  assert.deepEqual(calls.find(([k]) => k === 'eq:event_id'), ['eq:event_id', 'e1']);
  const refused = await fetchChangeLinesByVendor(fake({ data: null, error: { message: 'nope' } }), 'e1');
  assert.equal(refused.error, 'nope', 'a refused read passed for "no changes"');
  assert.equal(refused.byVendor.size, 0);
});

// ── The roster ─────────────────────────────────────────────────────────────

const WEB = join(HERE, '..');
const rel = (abs: string) => relative(WEB, abs).split(sep).join('/');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Every non-test source under app/, lib/ and components/, comments stripped. */
const SOURCES: ReadonlyMap<string, string> = new Map(
  ['app', 'lib', 'components'].flatMap((d) =>
    sourceFiles(join(WEB, d)).map((f) => [rel(f), stripComments(readFileSync(f, 'utf8'))] as const),
  ),
);
const count = (src: string, re: RegExp) => (src.match(new RegExp(re.source, 'g')) ?? []).length;
/** THE SET — derived from the source, never typed: every file that reads the column. */
// #5936: a browser read of the price now arrives through lib/event-vendor-money.ts (the one session path; migration B 20271343340931 closed the columns),
// so a file that calls the reader reads total_cost_php as surely as one that names it — it stays on the roster.
const BOOKING_MONEY_READ = /\b(readBookingMoney|readOneBookingMoney|withBookingMoney)\s*\(/;
const READERS = new Set(
  [...SOURCES].filter(([, src]) => /total_cost_php/.test(src) || BOOKING_MONEY_READ.test(src)).map(([f]) => f),
);

const AGREED_NOW = /\bagreedTotalNow\s*\(/;
const EMBED = /\$\{CHANGE_LINES_EMBED\}/;
const PAGE_READ = /\bfetchChangeLinesByVendor\s*\(/;
const FOLD_ROWS = /\bwithAgreedTotalNow\s*\(/;

/**
 * SHOWS THE TOTAL NOW. Each needle is counted EXACTLY — dropping one call (or
 * the embed that feeds it) goes red — and so is `total_cost_php` itself, so a
 * NEW raw read added to one of these files must be looked at, not waved past.
 */
const SHOWS_TOTAL_NOW: Record<string, { needles: Array<[RegExp, number]>; column: number; what: string }> = {
  'lib/vendor-payday-read.ts': {
    what: 'what a booking with no plan still has to pay once some of its money was given back',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/agreedTotalNow\(b\.total_cost_php, b\.change_lines\)/, 1]],
    column: 3,
  },
  'lib/claimed-per-guest-shop.server.ts': {
    what: 'RW-08 — a claimed per-guest booking as its supplier reads it (Clients row · the client card)',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/const total = agreedTotalNow\(r\.total_cost_php, r\.change_lines\)/, 1]],
    column: 3,
  },
  'app/dashboard/[eventId]/vendors/[vendorId]/workspace/payment-plan-actions.ts': {
    what: 'the couple’s own instalment plan for a supplier they added',
    needles: [
      [AGREED_NOW, 1],
      [PAGE_READ, 1],
      [/agreedTotalNow\(bk\.total_cost_php, byVendor\.get\(/, 1],
    ],
    column: 2,
  },
  'lib/booked-money-step.server.ts': {
    what: 'the total, what is left and the next payment under a booked quote — the chat, the host’s page and the shop’s page',
    needles: [[/agreedTotalNow\(now\.pricePhp \?\? /, 1], [/\.eq\('is_change_delta', true\)/, 1]],
    column: 1,
  },
  'lib/vendor-card-from-couple.ts': {
    what: 'the seed for a claimed supplier’s first card — the price they publish',
    needles: [
      [AGREED_NOW, 1],
      [PAGE_READ, 1],
      [/agreedTotalNow\(row\.total_cost_php, byVendor\.get\(/, 1],
    ],
    column: 3,
  },
  'app/dashboard/[eventId]/_components/event-dashboard.tsx': {
    what: 'event home — the committed figure',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/const cost = agreedTotalNow\(row\.total_cost_php, row\.change_lines\)/, 1]],
    column: 2,
  },
  'app/dashboard/[eventId]/vendors/page.tsx': {
    what: 'the couple’s supplier list, plan budget, “remaining”, build guard',
    needles: [[AGREED_NOW, 1], [PAGE_READ, 1], [/total_cost_php: agreedTotalNow\(v\.total_cost_php, changeLines\.byVendor\.get\(/, 1]],
    column: 8,
  },
  'app/dashboard/[eventId]/date-selection/page.tsx': {
    what: 'date picker — the shortlist budget range',
    needles: [[FOLD_ROWS, 1], [PAGE_READ, 1], [/shortlistBudgetRange\(\s*withAgreedTotalNow\(vendors, changeLines\.byVendor\)/, 1]],
    column: 4,
  },
  'app/dashboard/[eventId]/vendors/packages/[bookingId]/page.tsx': {
    what: 'the package booking — agreed before, each change, agreed now',
    needles: [
      [/resolveAgreedTotal\(\{ headline, [^}]*changes: sumAmountPhp\(changes\), isPackageAnchor: true \}\)/, 1],
      [/formatPhp\(agreed\?\.total\.basePart\)/, 1],
      [/const totalPhp = agreed\?\.total\.agreed \?\?/, 1],
    ],
    column: 1,
  },
  'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx': {
    what: 'per-supplier page — hero price and the Costing total (draws the change too)',
    needles: [
      [AGREED_NOW, 1],
      [/const rolledTotalNum = serviceNowNum \+/, 1],
      [/packageHeader\.priceCentavos \+ Math\.round\(changesSinceLockNum \* 100\)/, 1],
      [/\{changesSinceLockNum !== 0 \?/, 1],
    ],
    // 7th: a package's price is drawn as words instead of a box — the price as booked, with the changes on their own line below it.
    // 8th: "No price set yet" asks whether a price is stored at all (₱0 is one); no amount leaves it.
    column: 8,
  },
  // ⚖ 13 → 21 on 2026-09-21, and none of the eight is a display of the agreed
  // total. Seven WRITE the price (the price-only branch of updateVendorCosts,
  // and the add/details sheets posting it). The eighth — loadSelfAddedSupplier
  // — PRE-FILLS the editable Price field with the stored HEADLINE, deliberately
  // not agreedTotalNow: that field is written back AS the headline, so
  // pre-filling headline + accepted changes would fold the changes in and
  // count them twice on save. Same call the workspace Costing editor makes. A
  // self-added supplier has no account to raise a change order, so the two are
  // equal today; the distinction is what keeps it right if that changes.
  // 📦 2026-10-10: the payment-plan half moved, whole, into
  // lib/booking-payment-plan.server.ts (next entry) so the supplier's yes can
  // run the same code. One of each needle went with it; this file keeps the
  // downpayment read.
  'app/dashboard/[eventId]/vendors/actions.ts': {
    what: 'lock — the downpayment amount',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/const totalCostPhp = agreedTotalNow\(/, 1]],
    // 17 since 2026-10-12: `updateSelfAddedSupplier` reads the record sheet's typed
    // `total_cost_php` FORM FIELD for the fee-leak price check — a price the couple
    // just typed, never a stored agreed total, so it is not one to route through
    // agreedTotalNow.
    // 11 since #5936 (PR #7560, Fix A): the three reads inside updateVendorCosts' payload — the hidden-total
    // compare and the two `total_cost_php: newTotal` writes — moved to lib/booking-cost-write.ts.
    // 12: `updateVendorCosts` asks whether the FORM posted a total at all, for a price that stands (lib/agreed-price.ts).
    // 14 since 2026-12-30: `whatTheAddLeft` reads the price the SAME add sheet wrote a moment before (null test + value),
    // to compare it with what that sheet sends again — what was typed, so not one for agreedTotalNow either.
    // 18 since 2026-12-31: `updateVendorCosts` asks whether the form CHANGED its price, and `updateSelfAddedSupplier`
    // carries the sheet's typed price to its own plan save (three reads of that one FORM FIELD) — none is a stored total.
    column: 18,
  },
  'lib/booking-payment-plan.server.ts': {
    what: 'the payment plan amounts — frozen at the direct lock and at the supplier’s yes',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/const totalCostPhp = agreedTotalNow\(planRow\?\.total_cost_php \?\? null, planRow\?\.change_lines\)/, 1]],
    column: 3,
  },
  'app/dashboard/[eventId]/vendors/build-3state-actions.ts': {
    what: 'build-from-quotes — the price each quote is ranked at',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/const rolled = \(r: VRow\) =>\s*\(agreedTotalNow\(/, 1]],
    column: 3,
  },
  'lib/booking-end.server.ts': {
    what: 'Admin › Force majeure, "Is this booking over?" — what the two sides agreed, beside what was paid',
    needles: [[AGREED_NOW, 1], [/agreedTotalNow\(\(main\.data as/, 1]],
    column: 3,
  },
  'lib/claim-door.server.ts': {
    what: 'the claim door — the price the couple recorded, shown to the supplier they invited',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/peso\(agreedTotalNow\(r\.total_cost_php, r\.change_lines\)\)/, 1]],
    column: 4,
  },
  'lib/thread-decision-sources.server.ts': {
    what: 'Decisions — "₱50,000 of ₱X", both sides of the thread',
    needles: [[AGREED_NOW, 1], [EMBED, 1], [/\[b\.vendor_id, agreedTotalNow\(b\.total_cost_php, b\.change_lines\)\]/, 1]],
    column: 3,
  },
  'lib/booking-fee-disclosure.server.ts': {
    what: 'the booking-fee forecast the supplier reads before they agree',
    needles: [
      [AGREED_NOW, 1],
      [/agreedTotalNow\(r\.total_cost_php \?\? null, \(lines \?\? \[\]\) as ChangeLineRow\[\]\)/, 1],
    ],
    // 4: the booked price alone also leaves it, as the figure the yes is compared with (`price_seen`); it is not printed.
    column: 4,
  },
  'lib/supplier-offline/engine.server.ts': {
    what: 'the supplier offline engine — the live agreed total a booking action made offline is re-checked against (R6: a moved amount is never applied)',
    needles: [[AGREED_NOW, 1], [PAGE_READ, 1], [/agreedTotalNow\(m\.total_cost_php, lines\.byVendor\.get\(vendorId\) \?\? \[\]\)/, 1]],
    column: 1,
  },
  'lib/checklist-budget.ts': {
    what: 'checklist budget — committed per plan group (folded in checklist-budget-attribution)',
    needles: [[EMBED, 1]],
    column: 0,
  },
  'lib/checklist-budget-attribution.ts': {
    what: 'checklist budget — the per-supplier cost',
    needles: [[AGREED_NOW, 1], [/Number\(agreedTotalNow\(v\.total_cost_php, v\.change_lines\) \?\? 0\)/, 1]],
    column: 2,
  },
  'lib/budget-page-money.ts': {
    what: 'budget page — the flag-OFF Committed strip',
    needles: [[AGREED_NOW, 1], [/const cost = agreedTotalNow\(s\.vendor\.total_cost_php, s\.lineItems\)/, 1]],
    column: 2,
  },
  'lib/budget.ts': {
    what: 'budget card (draws the breakdown) — bookingFigures, twice',
    needles: [[/\bresolveAgreedTotal\s*\(/, 1], [/\.\.\.bookingFigures\(/, 2]],
    column: 3,
  },
  'lib/budget-truth.ts': {
    what: 'budget resolver (draws the breakdown) — resolveAgreedTotal',
    needles: [[/\bresolveAgreedTotal\s*\(/, 1]],
    // 6th: is a price stored at all? A supplier paid before one was typed has "no agreed total yet" (₱0 is one).
    column: 6,
  },
  'lib/agreed-total-and-its-changes.ts': {
    what: 'THE RULE ITSELF',
    needles: [[/export function agreedTotalNow\s*\(/, 1]],
    column: 3,
  },
};

/**
 * HANDS THE ROW ON. These read `total_cost_php` off a row somebody else loaded.
 * Each is safe ONLY because every caller of its entry function either folds the
 * change lines first or reads no price at all — checked below, by caller.
 */
const PASSES_THROUGH: Record<string, string> = {
  'lib/wedding-plan-groups.ts': 'bucketVendorsByGroup copies the row’s price onto each pick',
  'lib/shortlist-taxonomy.ts': 'buildShortlistFolders prices the shortlist from vendorRows',
  'lib/vendors-plan-budget.ts': 'buildPlanBudgetModel rolls up each pick’s price',
  'lib/vendors.ts': 'fetchEventVendors returns the raw row (HONEST SHOP’s file)',
  'lib/event-vendor-money.ts':
    'THE READER (#5936) — hands the raw column from event_vendor_money_read back onto the row the caller already reads; every caller is on its own roster here and folds (or not) exactly as it did when it selected the column itself',
};
/** entry function → its callers: the ones that FOLD first, and the ones that read no price. */
const ENTRY_CALLERS: Record<string, { folds: string[]; readsNoPrice: string[] }> = {
  fetchEventVendors: {
    folds: ['app/dashboard/[eventId]/date-selection/page.tsx'],
    // `lib/event-vendors-read.ts` reads no price itself: it only wraps the read
    // so a refusal is MEASURED (2026-10-01, the phone Your Team). The rows it
    // hands on are checked through its own entry below, `readEventVendorsMeasured`.
    // `lib/date-clash.server.ts` reads only each supplier's status and calendar (is a BOOKED
    // supplier free that day) — never a price: availability only, owner 2026-10-01.
    // `vendors/_actions/fact-sheet.ts` (PR5's date sheet) reads names, statuses and categories for Help me choose and
    // the booked-supplier names — never a price.
    readsNoPrice: ['app/dashboard/[eventId]/find-date/page.tsx', 'app/dashboard/[eventId]/vendors/_actions/fact-sheet.ts', 'app/dashboard/[eventId]/launch/_components/details-your-event-load.tsx', 'lib/date-clash.server.ts', 'lib/event-preload.ts', 'lib/event-vendors-read.ts'],
  },
  readEventVendorsMeasured: { folds: ['app/dashboard/[eventId]/vendors/page.tsx'], readsNoPrice: [] },
  // Find a supplier (P3) calls it with `vendorRows: []` — only to learn which
  // categories this event type books. No pick, so no agreed total to print.
  buildShortlistFolders: {
    folds: ['app/dashboard/[eventId]/vendors/page.tsx'],
    // `/dev/suppliers-lab` draws the real Find body on FIXTURE rows — no event,
    // no database, 404 in production. No couple's agreed total is on it.
    // `lib/cover-catalog.server.ts` (2026-10-20) keeps only the folders' row NAMES for the card's
    // "Also covers" dropdown — it selects no price column and returns no vendor; `/dev/add-your-own-lab`
    // builds the same list from no rows at all (no event, no database, 404 in production).
    // `lib/supplier-find-read.ts` (2026-10-21) is the Find page's list read, moved so the Suppliers page's
    // bottom search draws the same list: categories, booked-or-not and a supplier COUNT — never a price.
    // `lib/add-own-categories.server.ts` (2026-10-24) is "What they do" for the add walk opened from Discover's
    // empty search: built from NO vendor rows, it returns category rows only — no vendor, no price.
    readsNoPrice: [
      'app/dev/add-your-own-lab/page.lab.tsx',
      'app/dev/suppliers-lab/page.lab.tsx',
      'lib/add-own-categories.server.ts',
      'lib/cover-catalog.server.ts',
      'lib/supplier-find-read.ts',
    ],
  },
  buildPlanBudgetModel: {
    folds: ['app/dashboard/[eventId]/vendors/page.tsx'],
    // (`/dev/swipe-rows-lab/suppliers`'s Your team part left with the Build tab, 3 Dec 2026 — it no longer calls this.)
    readsNoPrice: [],
  },
  bucketVendorsByGroup: {
    folds: ['app/dashboard/[eventId]/vendors/page.tsx', 'lib/vendors-plan-budget.ts'],
    readsNoPrice: ['lib/setnayan-ai-cockpit.ts', 'lib/todays-one-thing.ts'],
  },
};

/** NOT A PRICE SHOWN TO A PERSON — each with the reason that makes it so. */
const NOT_A_PRICE_SHOWN: Record<string, string> = {
  'app/dashboard/[eventId]/_components/vendor-itemization-card.tsx':
    'asks whether a price is stored at all, to say "No price set yet" (₱0 is a price) — the amounts it draws come from the budget’s own total',
  'lib/supplier-card-before-booking.ts':
    'an ESTIMATE, before any booking: the hosts’ own figure for a supplier who isn’t booked, drawn as “estimate” and never as a total. Nothing is agreed yet, so no agreed change exists; a booked or ended supplier leaves this function first',
  'lib/agreed-price.server.ts': 'asks whether a booking has a price at all, to say if it stands — no amount leaves it',
  'lib/booking-cancel-refusal.ts':
    'asks whether money moved before a booking is taken back; the money read brings the headline along and nothing here looks at it',
  'lib/cancelled-quote.server.ts':
    'CLEARS the price a cancelled booking’s accepted quote had written (owner 25 Dec 2026) — it compares the stored headline to that quote’s total and shows nothing',
  'lib/costs-from-base.ts':
    'names the HEADLINE field of the costing form: what it read when it was opened, what is typed, and the other host’s figure it replaced — the figure in that same box, never the agreed total; no table is queried here',
  'lib/record-save.ts':
    'names the PRICE field of the record sheet (the headline a couple types for a supplier they added): what the sheet read when it was opened beside what is typed now, to write only what changed; no table is queried here',
  'lib/booking-cost-write.ts':
    'WRITES the headline the costing form posted (updateVendorCosts’ payload rule, #5936) and compares the stored headline to it only to decide whether the pax surcharge re-baselines — shows nothing, and writes no amount at all when the reader hid them',
  'app/dev/suppliers-lab/fixtures.ts':
    'FIXTURE rows for /dev/suppliers-lab (no event, no database, 404 in production) — typed in the lab, never read from event_vendors',
  'app/dev/suppliers-lab/booked-fixtures.ts':
    'FIXTURE rows for the Booked body of /dev/suppliers-lab, handed to computeEventMoney (which applies the agreed-total cascade itself); no table is queried and the lab 404s in production',
  'app/dev/add-your-own-lab/lab-client.tsx':
    'NOT A READ — the lab’s stand-in save reads the price the sheet POSTED (its own form field), to check the plan against it the way the real save does; no table is queried and the lab 404s in production',
  'app/dev/budget-lab/fixture.ts':
    'NOT A READ — the dev lab’s hand-written rows, handed to computeEventMoney (which applies the agreed-total cascade itself); no table is queried and the lab 404s in production',
  'app/dashboard/[eventId]/_components/price-basis-rows.tsx':
    'WRITES the typed total (One price’s Price, or Per guest / Per hour’s Total agreed) into the shipped `total_cost_php` field of the add sheet / record card (moved here with "How the price works ▾", 2026-11-13, v2); the "works out to" in its ⓘ is that typed total ÷ the typed count, and no table is queried here',
  'app/dashboard/[eventId]/_components/record-card-folds.tsx':
    'WRITES the HEADLINE price of a supplier the couple added (the record card, 2026-10-29) — its field starts from `loadSelfAddedSupplier`’s headline on purpose (pre-filling the agreed total would fold change lines into the headline on save), and the closed fold only echoes what is typed in that field; no table is queried here',
  'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/quote-bridge.tsx':
    'WRITES a chat quote into the Service price field — the headline the couple edits',
  'app/dashboard/[eventId]/budget/actions.ts':
    'suggest-a-split runs only when the supplier has NO line item at all, so there is no change line to add',
  'app/vendor-dashboard/messages/[threadId]/pax-actions.ts':
    'reads the total it HOLDS, for the audit row of a held price; it writes no amount',
  'lib/chat-lock-booking.server.ts':
    'WRITES the lock price; a post-lock Deal goes through record_agreed_price_change, never over it',
  'lib/reusable-bookings.server.ts': 'WRITES a reused quote as a new booking’s headline',
  'lib/pax.ts': 'a NULL check only — "is there a committed price at all"; the figure shown is the surcharge',
  'lib/plausibility-scanner.ts': 'admin fraud screen — declared prices as market samples, not a booking total',
  'lib/verified-median-read.ts': 'a market median over many couples’ declared prices, not any one booking',
  'lib/setnayan-ai-activity.ts':
    'selected for the cockpit’s lock counts; nothing it feeds reads the price (setnayan-ai-cockpit, todays-one-thing)',
  'lib/setnayan-ai-snapshot.ts': 'selected, never read — the AI’s money comes from resolveEventMoney',
  'lib/ugat/fields.ts':
    'the Root map’s CALCULATIONS list NAMES the column as an input of “Still owing” — a description of resolveEventMoney, read by no screen',
  'lib/prove-the-flow-watch-format.ts':
    'the T1 watcher’s report to the orchestrator — a test instrument that computes independently on purpose',
};

test('the roster is derived from the code, and every reader of total_cost_php is on it exactly once', () => {
  // ANCHOR: a walker that found nothing would pass everything below vacuously.
  assert.ok(SOURCES.size > 500, `only ${SOURCES.size} source files found — the walker is broken`);
  assert.ok(READERS.size >= 25, `only ${READERS.size} readers found — the match is broken`);

  const rosters = [SHOWS_TOTAL_NOW, PASSES_THROUGH, NOT_A_PRICE_SHOWN].map((r) => new Set(Object.keys(r)));
  for (const f of READERS) {
    const on = rosters.filter((r) => r.has(f)).length;
    assert.equal(
      on,
      1,
      on === 0
        ? `${f} reads event_vendors.total_cost_php and is on no roster. If a person sees that ` +
            'number, it must be the agreed total NOW (owner 2026-09-11, "Show the total now"): ' +
            'load the change lines (CHANGE_LINES_EMBED, or fetchChangeLinesByVendor once per page) ' +
            'and print agreedTotalNow(…). If it is not a price anyone sees, add it to ' +
            'NOT_A_PRICE_SHOWN with the reason.'
        : `${f} is on ${on} rosters — pick one.`,
    );
  }
  for (const r of rosters) {
    for (const f of r) {
      assert.ok(
        READERS.has(f),
        `${f} is on a roster but no longer reads total_cost_php (or moved) — take it off, ` +
          'so the roster cannot rot into a list of permissions nobody checks.',
      );
    }
  }
});

test('every screen on the roster shows the agreed total NOW — needles counted exactly', () => {
  for (const [f, { needles, column, what }] of Object.entries(SHOWS_TOTAL_NOW)) {
    const src = SOURCES.get(f);
    assert.ok(src, `${f} (${what}) is missing`);
    for (const [re, n] of needles) {
      assert.equal(
        count(src!, re),
        n,
        `${f} (${what}): expected ${n}× ${re.source}. Without it this screen prints the price ` +
          'the lock wrote, not the agreed total now.',
      );
    }
    assert.equal(
      count(src!, /total_cost_php/),
      column,
      `${f} (${what}) now reads total_cost_php ${count(src!, /total_cost_php/)}× (was ${column}). ` +
        'If the new read shows a price, route it through agreedTotalNow; then update the count.',
    );
  }
});

test('a row handed on is folded first — every caller of a pass-through entry is accounted for', () => {
  const call = (fn: string) => new RegExp(`\\b${fn}\\s*\\(`);
  for (const [fn, { folds, readsNoPrice }] of Object.entries(ENTRY_CALLERS)) {
    const callers = [...SOURCES]
      .filter(([, src]) => call(fn).test(src.replace(new RegExp(`function\\s+${fn}\\s*[(<]`, 'g'), '')))
      .map(([f]) => f)
      .sort();
    assert.deepEqual(
      callers,
      [...folds, ...readsNoPrice].sort(),
      `${fn}'s callers changed. A new caller that shows a price must fold the change lines ` +
        '(fetchChangeLinesByVendor + agreedTotalNow) before it prints; one that shows none goes ' +
        'in readsNoPrice.',
    );
    for (const f of folds) {
      const src = SOURCES.get(f)!;
      assert.ok(
        AGREED_NOW.test(src) || FOLD_ROWS.test(src) || PASSES_THROUGH[f],
        `${f} calls ${fn} but never folds the change lines`,
      );
    }
    for (const f of readsNoPrice) {
      assert.ok(!READERS.has(f), `${f} was listed as reading no price, but it reads total_cost_php`);
    }
  }
  for (const f of Object.keys(PASSES_THROUGH)) assert.ok(READERS.has(f));
});

// ── The supplier's own figures (SQL) ───────────────────────────────────────

const MIGRATIONS_DIR = join(HERE, '../../../supabase/migrations');
/**
 * The change-line subquery, whitespace-normalised: the ONE form, in every SQL
 * body. The booking is named `ev.vendor_id` in a row scan and
 * `p_event_vendor_id` where the fee re-derive already holds the id — the only
 * permitted difference.
 */
const CHANGE_SUBQUERY =
  /COALESCE\(\(SELECT SUM\(li\.amount_php\) FROM public\.event_vendor_line_items li WHERE li\.vendor_id = (?:ev\.vendor_id|p_event_vendor_id) AND li\.is_change_delta\), 0\)/g;
const norm = (sql: string) => sql.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');

function latestBodyOf(fn: string): { file: string; body: string } {
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  let last: { file: string; body: string } | null = null;
  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const re = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\s*\\(`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(sql))) {
      const open = sql.indexOf('$function$', m.index);
      const close = sql.indexOf('$function$', open + 10);
      if (open < 0 || close < 0) continue;
      last = { file, body: sql.slice(open + 10, close) };
    }
  }
  assert.ok(last, `no migration defines public.${fn}`);
  return last!;
}

test('the supplier’s My Performance figures and the booking fee read ONE change-line form', () => {
  // The number each LATEST body must carry: every summed/averaged price.
  const expected: Record<string, number> = {
    vendor_booking_monthly_series: 1,
    vendor_booking_daily_series: 1,
    vendor_source_attribution: 1,
    vendor_deal_size: 2,
    booking_fee_open_lock_charge: 1,
    booking_fee_rederive_lock_fee: 1,
  };
  for (const [fn, n] of Object.entries(expected)) {
    const { file, body } = latestBodyOf(fn);
    assert.equal(
      (norm(body).match(CHANGE_SUBQUERY) ?? []).length,
      n,
      `public.${fn} (latest: ${file}) no longer adds the change lines to total_cost_php ` +
        `${n}× in the one shared form. The supplier would see the lock-time price.`,
    );
  }
});
