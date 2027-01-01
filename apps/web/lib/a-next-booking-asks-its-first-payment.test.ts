/**
 * After "Not received" and a new booking of the same supplier, the first payment is asked for again: the earlier payment
 * stays in the list and is not money already logged. Within one booking, money that is logged still counts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Module from 'node:module';

const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  // Nothing was given back on these bookings.
  if (/supabase\/admin$/.test(id)) return { createAdminClient: () => db({}) };
  return id === 'server-only' ? {} : load.call(this, id, ...rest);
};

type Row = Record<string, unknown>;
const EVENT = '11111111-1111-4111-8111-111111111111';
const BOOKING = '22222222-2222-4222-8222-222222222222';
const T = '2027-01-05T02:00:00.000Z';

function db(tables: Record<string, Row[]>) {
  return {
    from: (name: string) => {
      const answer = { data: tables[name] ?? [], error: null };
      const q: Record<string, unknown> = { then: (ok: (a: unknown) => unknown) => Promise.resolve(answer).then(ok) };
      for (const step of ['select', 'eq', 'in', 'is', 'order', 'limit']) q[step] = () => q;
      // The one `not` on this road asks for the bookings registered after the event: none here.
      q.not = () => ((answer.data = []), q);
      return q;
    },
  };
}

const booking = (more: Row = {}): Row => ({
  vendor_id: BOOKING, status: 'contracted', marketplace_vendor_id: null, deposit_recorded_at: null, deposit_acknowledged_at: null,
  deposit_declined_at: null, deposit_decline_reason: null, deposit_proof_url: null, created_at: T, ...more,
});
const payment = (more: Row = {}): Row => ({
  payment_id: 'p1', amount_php: 5000, is_deposit_record: false, vendor_confirmed_at: null, paid_at: '2027-01-02', method: null,
  payment_refused_at: null, ...more,
});

async function read(event_vendors: Row[], event_vendor_payments: Row[], viewer: 'couple' | 'vendor' = 'couple') {
  const { readBookedMoney } = await import('./booked-money-step.server');
  return readBookedMoney(db({ event_vendors, event_vendor_payments }) as never, { eventId: EVENT, eventVendorId: BOOKING, viewer });
}

test('the next booking asks for a first payment, for the couple and for the shop, and keeps the earlier one in the list', async () => {
  for (const viewer of ['couple', 'vendor'] as const) {
    const money = await read([booking()], [payment({ payment_refused_at: T })], viewer);
    assert.equal(money.step.kind, 'first_payment_due', viewer);
    assert.equal(money.step.kind === 'first_payment_due' && money.step.resend, false, viewer);
    assert.match(JSON.stringify(money.history), /5,?000/, viewer);
  }
});

test('money already logged and not refused still counts, and so does a payment that was confirmed', async () => {
  assert.equal((await read([booking()], [payment()])).step.kind, 'installment_due');
  assert.equal((await read([booking()], [payment({ payment_refused_at: T }), payment({ payment_id: 'p2' })])).step.kind, 'installment_due');
  assert.equal((await read([booking()], [payment({ vendor_confirmed_at: T })])).step.kind, 'installment_due');
});

test('within one booking "Not received" still asks to send the same payment again', async () => {
  const money = await read([booking({ deposit_recorded_at: T, deposit_declined_at: T })], [payment({ is_deposit_record: true })]);
  assert.equal(money.step.kind === 'first_payment_due' && money.step.resend, true);
});

test('the reads that ask "has money been logged?" leave a refused payment out', () => {
  const file = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
  const asks = (src: string, from: string) => {
    const at = src.indexOf(".from('event_vendor_payments')", src.indexOf(from));
    assert.ok(at > 0, from);
    return src.slice(at, at + 420);
  };
  for (const [f, from] of [
    ['app/dashboard/[eventId]/delete-actions.ts', 'let unsettledPaidSuppliers'],
    ['app/dashboard/[eventId]/budget/actions.ts', '{ count: ledgerCount'],
  ] as const) {
    assert.match(asks(file(f), from), /\.is\('payment_refused_at', null\)/, f);
  }
  // This one reads every row (a refused first payment is still its row) and counts without the refused ones.
  const all = asks(file('app/dashboard/[eventId]/vendors/actions.ts'), 'let ledgerCount');
  assert.match(all, /select\(PLAN_PAYMENT_COLUMNS\)/);
  const src = file('app/dashboard/[eventId]/vendors/actions.ts');
  assert.match(src, /const rows = all\.filter\(\(r\) => !r\.payment_refused_at\);\s*ledgerCount = rows\.length;/);
});
