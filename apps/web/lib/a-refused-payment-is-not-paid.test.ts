/**
 * 🚫 A PAYMENT THE SUPPLIER REFUSED IS NOT PAID (owner 3 Dec 2026, DECISION_LOG "THE SIMPLEST BUDGET", answer 2).
 *
 * `event_vendor_payments.payment_refused_at` is the supplier saying "it never reached us". Until this row the resolver
 * summed every logged row through `paidToVendorCentavos`, so a refused payment still read as Paid on Budget, Home and
 * the supplier's client view. Now:
 *   · a refused row counts ₱0 toward Paid, on the vendor total AND on the line it was attributed to;
 *   · a row still WAITING counts only for a supplier the host added (nobody to confirm). With a supplier on Setnayan it
 *     waits for their confirm (owner 6 Dec 2026, `a-logged-payment-waits-for-the-confirm.test.ts`);
 *   · a refused row still means "the log has rows", so the legacy `deposit_paid_php` does not stand in for it;
 *   · Owed = Agreed − Paid, and money paid past Agreed is `overpaid`, never hidden (the invariant).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMoneyInvariant, computeEventMoney, type MoneyInputs, type VendorMoneyRow } from './budget-truth';
import { paidToVendorCentavos } from './paid-to-vendor';
import type { VendorPricingLookup } from './budget';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const base = (over: Partial<MoneyInputs> = {}): MoneyInputs => ({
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
  vendor_name: `Vendor ${over.vendor_id}`,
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

test('the one reader: a refused row adds nothing; a waiting row counts', () => {
  assert.equal(
    paidToVendorCentavos(
      [
        { amount_php: 1000, payment_refused_at: '2026-01-02T00:00:00Z' },
        { amount_php: 250, payment_refused_at: null },
      ],
      null,
      false,
    ),
    250_00,
  );
});

test('a refused row still means the log has rows: the legacy deposit does not stand in', () => {
  assert.equal(paidToVendorCentavos([{ amount_php: 5000, payment_refused_at: '2026-01-02' }], 5000, false), 0);
});

test('the resolver: a refused payment is not Paid, and Owed grows back by it', () => {
  const m = computeEventMoney(
    base({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 100000 })],
      payments: [
        { payment_id: 'p1', vendor_id: 'a', line_item_id: null, amount_php: 30000, paid_at: '2026-01-01', payment_refused_at: '2026-01-03T00:00:00Z' },
        { payment_id: 'p2', vendor_id: 'a', line_item_id: null, amount_php: 20000, paid_at: '2026-01-02', payment_refused_at: null },
      ],
    }),
  );
  assert.equal(m.committed, 100000);
  assert.equal(m.paid, 20000, 'only the waiting payment counts');
  assert.equal(m.stillOwed, 80000);
  assert.equal(checkMoneyInvariant(m), null);
});

test('the resolver: a refused payment attributed to one line leaves that line owing', () => {
  const m = computeEventMoney(
    base({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 100000 })],
      lineItems: [
        { line_item_id: 'li1', vendor_id: 'a', label: 'Half', amount_php: 50000, due_date: '2026-02-01', is_change_delta: false },
        { line_item_id: 'li2', vendor_id: 'a', label: 'Balance', amount_php: 50000, due_date: '2026-03-01', is_change_delta: false },
      ],
      payments: [
        { payment_id: 'p1', vendor_id: 'a', line_item_id: 'li1', amount_php: 50000, paid_at: '2026-01-01', payment_refused_at: '2026-01-02' },
      ],
    }),
  );
  const half = m.lines.find((l) => l.sourceRef === 'li1');
  assert.ok(half);
  assert.equal(half!.paidPhp, 0);
  assert.equal(half!.stillOwedPhp, 50000);
  assert.equal(m.paid, 0);
});

test('Owed = Agreed − Paid while nobody is overpaid; past that the extra is `overpaid`, never hidden', () => {
  const fine = computeEventMoney(
    base({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 100000 })],
      payments: [{ payment_id: 'p1', vendor_id: 'a', line_item_id: null, amount_php: 40000, paid_at: '2026-01-01' }],
    }),
  );
  assert.equal(fine.stillOwed, fine.committed - fine.paid);
  assert.equal(fine.overpaid, 0);

  const over = computeEventMoney(
    base({
      vendors: [vendor({ vendor_id: 'a', total_cost_php: 100000 }), vendor({ vendor_id: 'b', total_cost_php: 50000 })],
      payments: [{ payment_id: 'p1', vendor_id: 'a', line_item_id: null, amount_php: 120000, paid_at: '2026-01-01' }],
    }),
  );
  assert.equal(over.overpaid, 20000);
  assert.equal(over.stillOwed, 50000);
  assert.equal(over.committed + over.overpaid, over.paid + over.stillOwed);
});
