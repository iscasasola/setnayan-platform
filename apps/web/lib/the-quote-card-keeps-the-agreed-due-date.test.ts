/**
 * THE QUOTE CARD KEEPS THE DUE DATE BOTH SIDES AGREED TO (28 Dec 2026, found by the whole-event walk).
 *
 * A booked plan keeps its due dates when the event moves (`lib/plan-date-moved.ts`). The quote worked its own out again
 * from the event's new day, so one ₱21,750 balance read "Due Apr 13" on the plan and "due May 1" on the quote card.
 * Executed: the rule, and the one reader every screen uses, for the couple and for the shop.
 */
import Module from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptedQuoteTerms, withAgreedDueDates, type AcceptedQuoteRow } from './accepted-quote-terms';

type Row = Record<string, unknown>;
const EVENT = '11111111-1111-4111-8111-111111111111';
const quote: AcceptedQuoteRow & Row = {
  event_id: EVENT, vendor_profile_id: 'shop', public_id: 'q', title: 'Photos', status: 'accepted', total_centavos: 3_175_000, line_items: [],
  payment_schedule: {
    version: 1, balances: true, base_centavos: 3_175_000, total_centavos: 3_175_000, credit_centavos: 0, over_by_centavos: 0, credit_over_centavos: 0,
    installments: [
      { due: 'on_lock', seq: 0, kind: 'percent', label: 'First payment', offset_days: 0, percent_bps: 2000, raw_centavos: 635_000, is_downpayment: true, amount_centavos: 635_000, is_auto_balance: false, credit_applied_centavos: 0 },
      { due: 'before_event', seq: 1, kind: 'auto', label: 'Final balance', offset_days: 14, percent_bps: null, raw_centavos: 2_540_000, is_downpayment: false, amount_centavos: 2_540_000, is_auto_balance: true, credit_applied_centavos: 0 },
    ],
  },
};
// Booked for 27 Apr 2099 (balance due 13 Apr); the couple then moved to 15 May.
const MOVED = '2099-05-15';
const plan = [{ seq: 0, label: 'First payment', due_date: '2098-12-28' }, { seq: 1, label: 'Final balance', due_date: '2099-04-13' }];

let tables: Record<string, Row[]> = {};
let refuse: string | null = null;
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
  rpc: async () => ({ data: [{ vendor_id: 'v', total_cost_php: 31750, money_shown: true }], error: null }),
};
const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  if (id === 'server-only') return {};
  if (/supabase\/admin$/.test(id)) return { createAdminClient: () => db };
  return load.call(this, id, ...rest);
};
const read = async (viewer: 'couple' | 'vendor', planRow: Row | null) => {
  tables = {
    event_vendors: [{
      vendor_id: 'v', event_id: EVENT, marketplace_vendor_id: 'shop', status: 'contracted', package_role: null, event_vendor_package_id: null,
      archived_at: null, created_at: '2026-12-28T02:00:00Z', work_credit_id: null, deposit_recorded_at: '2026-12-28T03:00:00Z',
      deposit_acknowledged_at: '2026-12-28T04:00:00Z', deposit_declined_at: null, deposit_decline_reason: null, deposit_proof_url: null,
    }],
    vendor_proposals: [quote],
    event_vendor_payments: [{
      payment_id: 'a', event_id: EVENT, vendor_id: 'v', amount_php: 10000, is_deposit_record: true, vendor_confirmed_at: '2026-12-28T04:00:00Z',
      paid_at: '2026-12-28', method: null, payment_refused_at: null,
    }],
    event_vendor_payment_plan: planRow ? [{ event_id: EVENT, event_vendor_id: 'v', is_default_seeded: false, ...planRow }] : [],
  };
  return (await import('./booked-money-step.server')).readBookedMoney(db as never, { eventId: EVENT, eventVendorId: 'v', eventDate: MOVED, viewer });
};

test('after the event moves, both sides read the day the plan kept', async () => {
  refuse = null;
  for (const viewer of ['couple', 'vendor'] as const) {
    const m = await read(viewer, { instances_json: plan });
    assert.ok(m.step.kind === 'installment_not_due_yet', viewer);
    assert.deepEqual([m.step.dueOnISO, m.step.dueOn, m.step.amountCentavos], ['2099-04-13', 'Apr 13, 2099', 2_175_000], viewer);
    const row = m.terms!.schedule[1]!;
    assert.equal(row.dueText, 'Apr 13, 2099', 'no "14 days before the event" beside a day that is not');
  }
});

test('with no agreed plan, or only an estimate, the quote’s own day stands', async () => {
  refuse = null;
  for (const p of [null, { instances_json: plan, is_default_seeded: true }, { instances_json: [] }]) {
    const m = await read('couple', p);
    assert.ok(m.step.kind === 'installment_not_due_yet');
    assert.equal(m.step.dueOnISO, '2099-05-01');
  }
});

test('a plan that could not be read names no day and calls nothing due', async () => {
  refuse = 'event_vendor_payment_plan';
  const m = await read('couple', { instances_json: plan });
  assert.equal(m.step.kind, 'unknown');
  assert.deepEqual([m.terms!.schedule[1]!.dueOn, m.terms!.schedule[1]!.dueText], [null, '14 days before the event']);
  refuse = null;
});

test('the rule: names match in order, "on booking" keeps its words, an unmoved date keeps its words', () => {
  const terms = acceptedQuoteTerms([quote], '2099-04-27')!;
  assert.deepEqual(withAgreedDueDates(terms, plan).schedule, terms.schedule, 'nothing moved, nothing changes');
  assert.equal(withAgreedDueDates(terms, null), terms);
  const other = [{ label: 'Second half', due_date: '2099-01-01' }];
  assert.deepEqual(withAgreedDueDates(terms, other).schedule, terms.schedule, 'another plan’s payment is not this one');
  const twice = { ...terms, schedule: [terms.schedule[1]!, terms.schedule[1]!] };
  const days = withAgreedDueDates(twice, [{ label: 'Final balance', due_date: '2099-03-01' }, { label: 'Final balance', due_date: '2099-04-01' }]);
  assert.deepEqual(days.schedule.map((r) => r.dueOnISO), ['2099-03-01', '2099-04-01']);
});
