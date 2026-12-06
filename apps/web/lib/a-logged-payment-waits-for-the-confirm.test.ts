/**
 * ✅ A LOGGED PAYMENT IS NOT PAID UNTIL THE SUPPLIER CONFIRMS IT (owner 6 Dec 2026, in the controller session).
 *
 * The host logs a payment (GCash with a receipt, say). Until the supplier confirms it (`confirm_vendor_payment` sets
 * `vendor_confirmed_at`), the host reads "Logged · waiting for <supplier> to confirm", and both sides read Paid only
 * after the confirm. Before this, the money reader counted every row that was not refused, so the host's Budget and
 * Home said Paid while the supplier's Today still asked them to confirm it.
 *   · a supplier ON Setnayan (`marketplace_vendor_id`): only confirmed rows are Paid;
 *   · a supplier the host ADDED (no shop, nobody to confirm): the host's own log is the record;
 *   · a refused row is never Paid, confirmed or not.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkMoneyInvariant, computeEventMoney, type MoneyInputs, type VendorMoneyRow } from './budget-truth';
import { paidToVendorCentavos, paymentCounts, paymentWaitsForConfirm } from './paid-to-vendor';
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
  vendor_name: `Supplier ${over.vendor_id}`,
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

const waiting = { amount_php: 5000, payment_refused_at: null, vendor_confirmed_at: null };
const confirmed = { amount_php: 2000, payment_refused_at: null, vendor_confirmed_at: '2026-01-02T00:00:00Z' };
const refusedAfterConfirm = { amount_php: 900, payment_refused_at: '2026-01-03T00:00:00Z', vendor_confirmed_at: '2026-01-02T00:00:00Z' };

test('the one rule: a supplier on Setnayan → only confirmed rows are Paid', () => {
  assert.equal(paymentCounts(waiting, true), false);
  assert.equal(paymentCounts(confirmed, true), true);
  assert.equal(paymentCounts(refusedAfterConfirm, true), false);
  assert.equal(paidToVendorCentavos([waiting, confirmed, refusedAfterConfirm], null, true), 2000_00);
});

test('a supplier the host added has nobody to confirm: the host log counts (refused still never)', () => {
  assert.equal(paymentCounts(waiting, false), true);
  assert.equal(paidToVendorCentavos([waiting, confirmed, refusedAfterConfirm], null, false), 7000_00);
});

test('"Logged · waiting" is exactly the rows the rule holds back', () => {
  assert.equal(paymentWaitsForConfirm(waiting, true), true);
  assert.equal(paymentWaitsForConfirm(confirmed, true), false);
  assert.equal(paymentWaitsForConfirm(refusedAfterConfirm, true), false);
  assert.equal(paymentWaitsForConfirm(waiting, false), false);
});

test('the resolver: a waiting payment to a supplier on Setnayan is still owed, and turns Paid on the confirm', () => {
  const v = vendor({ vendor_id: 'a', total_cost_php: 100000, marketplace_vendor_id: 'shop-1' });
  const row = { payment_id: 'p1', vendor_id: 'a', line_item_id: null, amount_php: 30000, paid_at: '2026-01-01', payment_refused_at: null };
  const before = computeEventMoney(base({ vendors: [v], payments: [{ ...row, vendor_confirmed_at: null }] }));
  assert.equal(before.paid, 0, 'logged, not confirmed: not Paid');
  assert.equal(before.stillOwed, 100000, 'and still in "to pay"');
  assert.equal(checkMoneyInvariant(before), null);
  const after = computeEventMoney(base({ vendors: [v], payments: [{ ...row, vendor_confirmed_at: '2026-01-02T00:00:00Z' }] }));
  assert.equal(after.paid, 30000);
  assert.equal(after.stillOwed, 70000);
  assert.equal(checkMoneyInvariant(after), null);
});

test('the reader selects the confirm stamp, or every row would read as waiting', () => {
  const src = readFileSync(join(__dirname, 'budget-truth.ts'), 'utf8');
  assert.match(src, /\.from\('event_vendor_payments'\)\s*\.select\('[^']*vendor_confirmed_at[^']*'\)/);
  assert.match(src, /const supplierConfirms = Boolean\(v\.marketplace_vendor_id\);/);
});
