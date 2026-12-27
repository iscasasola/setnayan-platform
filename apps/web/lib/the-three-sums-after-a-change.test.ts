/**
 * After an accepted change the total, what is paid and what is left are the same three sums wherever they are read: the
 * chat and the host's page (`readBookedMoney`, asked by the couple), the shop's chat and page (asked by the vendor), the
 * payment plan both draw, and the Budget's own agreed total.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agreedTotalNow } from './agreed-total-and-its-changes';
import { agreedBesidePlan } from './chat-plan-fold';
import { clientPaymentView } from './client-payment-view';
import { planMoney } from './plan-payments';
import { replotInstances } from './plan-replot';
import { computeStepper } from './vendor-service-payment-schedules';
import { quoteTermsNow, type AcceptedQuoteTerms } from './accepted-quote-terms';

type Row = Record<string, unknown>;
const EVENT = '11111111-1111-4111-8111-111111111111';
let tables: Record<string, Row[]> = {};
let refuse: string | null = null;
let shown = true;
const db = {
  from(name: string) {
    const keep: ((r: Row) => boolean)[] = [];
    const error = refuse === name ? { message: 'refused' } : null;
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, limit: () => q,
      eq: (c: string, v: unknown) => (keep.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (keep.push((r) => v.includes(r[c])), q),
      is: (c: string, v: unknown) => (keep.push((r) => (r[c] ?? null) === v), q),
      not: (c: string, _is: string, v: unknown) => (keep.push((r) => (r[c] ?? null) !== v), q),
      then: (ok: (a: unknown) => unknown) =>
        Promise.resolve({ data: error ? null : (tables[name] ?? []).filter((r) => keep.every((k) => k(r))), error }).then(ok),
    };
    return q;
  },
  rpc: async (name: string) =>
    refuse === name
      ? { data: null, error: { message: 'refused' } }
      : { data: [{ vendor_id: 'v', total_cost_php: shown ? 36000 : null, money_shown: shown }], error: null },
};
const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  if (id === 'server-only') return {};
  if (/supabase\/admin$/.test(id)) return { createAdminClient: () => db };
  return load.call(this, id, ...rest);
};

const pay = (id: string, amount_php: number, more: Row = {}): Row => ({
  payment_id: id, event_id: EVENT, vendor_id: 'v', amount_php, is_deposit_record: false, vendor_confirmed_at: '2027-01-08T02:00:00Z',
  paid_at: '2027-01-08', method: null, payment_refused_at: null, ...more,
});
const book = (delta: number | null, payments: Row[] = [pay('a', 18000, { is_deposit_record: true })]) => {
  refuse = null;
  shown = true;
  tables = {
    event_vendors: [{
      vendor_id: 'v', event_id: EVENT, marketplace_vendor_id: 'shop', status: 'contracted', package_role: null, event_vendor_package_id: null,
      archived_at: null, created_at: '2027-01-05T02:00:00Z', work_credit_id: null, deposit_recorded_at: '2027-01-08T01:00:00Z',
      deposit_acknowledged_at: '2027-01-08T02:00:00Z', deposit_declined_at: null, deposit_decline_reason: null, deposit_proof_url: null,
    }],
    vendor_proposals: [{ event_id: EVENT, vendor_profile_id: 'shop', status: 'accepted', public_id: 'q', title: 'Buffet', total_centavos: 3_600_000, line_items: [], payment_schedule: null }],
    event_vendor_payments: payments,
    event_vendor_line_items: delta === null ? [] : [{ vendor_id: 'v', event_id: EVENT, amount_php: delta, is_change_delta: true }],
  };
};
const read = async (viewer: 'couple' | 'vendor') =>
  (await import('./booked-money-step.server')).readBookedMoney(db as never, { eventId: EVENT, eventVendorId: 'v', viewer });

const plan = (total: number, rows: Row[], agreedNowPhp: number | null = null) => {
  const payments = rows.map((r) => ({ schedule_instance_seq: null, vendor_confirmed: true, amount_php: r.amount_php as number }));
  const half = { due_date: null, amount_kind: 'percent' as const, percent_bps: 5000 };
  const was = [{ seq: 0, label: 'First payment', amount_php: 18000, ...half }, { seq: 1, label: 'Balance', amount_php: 18000, ...half }];
  const m = planMoney(was, payments);
  const steps = computeStepper(replotInstances(was, m.coveredSeqs, total, m.heldPhp).instances as never, payments);
  return clientPaymentView({ steps, clearedAt: null, agreedNowPhp, ledgerMoney: { rows: [] } as never, ledgerUnreadable: false });
};

for (const [delta, total, left] of [[12000, 48000, 30000], [-6000, 30000, 12000], [null, 36000, 18000]] as const) {
  test(`a change of ${delta ?? 0}: the couple, the shop, the plan and the Budget agree`, async () => {
    book(delta);
    assert.equal(agreedTotalNow(36000, tables.event_vendor_line_items as never), total);
    const v = plan(total, tables.event_vendor_payments!);
    assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp], [total, 18000, left]);
    for (const viewer of ['couple', 'vendor'] as const) {
      const { history: h } = await read(viewer);
      assert.ok(h?.state === 'rows');
      assert.deepEqual([h.totalCentavos, h.paidCentavos, h.remainingCentavos], [total * 100, 1_800_000, left * 100], viewer);
    }
  });
}

test('the old price paid is not the whole of a price that went up', () => {
  const row = { due: 'on_lock', offsetDays: 0, dueText: '', dueOn: null, dueOnISO: null } as const;
  const terms = {
    publicId: null, title: null, totalCentavos: 3_600_000, lines: [], firstPaymentCentavos: 1_800_000,
    schedule: [{ ...row, label: 'First', amountCentavos: 1_800_000, isFirstPayment: true }, { ...row, label: 'Final', amountCentavos: 1_800_000, isFirstPayment: false }],
  } as unknown as AcceptedQuoteTerms;
  const amounts = (now: number, paid: number | null) => quoteTermsNow(terms, now, paid).schedule.map((r) => [r.label, r.amountCentavos]);
  assert.deepEqual(amounts(4_800_000, 1_800_000), [['First', 1_800_000], ['Final', 3_000_000]]);
  assert.deepEqual(amounts(4_800_000, 3_600_000), [['First', 1_800_000], ['Final', 1_800_000], ['Balance', 1_200_000]]);
  assert.deepEqual(amounts(3_000_000, 0), [['First', 1_800_000], ['Final', 1_200_000]], 'the first payment they asked for stays');
  assert.equal(quoteTermsNow(terms, 3_600_000, 0), terms);
});

test('a total that could not be read is not said, and nothing is called due or paid in full', async () => {
  for (const table of ['event_vendor_line_items', 'event_vendor_money_read']) {
    book(12000);
    refuse = table;
    const m = await read('couple');
    assert.ok(m.history?.state === 'rows');
    assert.equal(m.history.totalCentavos, null, table);
    assert.equal(m.history.summary, '₱18,000 paid', table);
    assert.equal(m.step.kind, 'unknown', table);
  }
});

test('a viewer who is not shown the price keeps the quote’s', async () => {
  book(null);
  shown = false;
  const m = await read('couple');
  assert.ok(m.history?.state === 'rows');
  assert.equal(m.history.totalCentavos, 3_600_000);
});

test('a price lowered after it was paid is said on both sides, and nothing is asked for next', async () => {
  book(-6000, [pay('a', 18000, { is_deposit_record: true }), pay('b', 18000)]);
  const v = plan(36000, tables.event_vendor_payments!, 30000);
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp, v.next], [30000, 36000, 0, null]);
  assert.equal(agreedBesidePlan(48000, 9000, 40000), 48000, 'a plan with something left is the plan’s own');
  assert.equal(agreedBesidePlan(48000, 0, null), 48000);
  for (const viewer of ['couple', 'vendor'] as const) {
    const m = await read(viewer);
    assert.ok(m.history?.state === 'rows');
    assert.equal(m.history.summary, '₱36,000 paid of ₱30,000 · ₱6,000 over the price', viewer);
    assert.deepEqual(m.step, { kind: 'paid_in_full', paidCentavos: 3_000_000 }, 'a quote with no payment days: the price, not the sum over it');
  }
  const client = readFileSync(join(import.meta.dirname, '../app/vendor-dashboard/clients/[eventId]/page.tsx'), 'utf8');
  assert.equal(client.split('agreedNowPhp').length, 5);
});
