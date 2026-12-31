/**
 * ✍️ A supplier the hosts added has no shop on Setnayan: nobody there confirms a booking or a payment. So no line on
 * their page waits for one, and a payment the hosts logged is followed by the next one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Module from 'node:module';
import { stripComments } from './strip-comments';
import { withBookedByPayment } from './booked-by-payment';
import { nobodyWillAnswer } from './change-order-answer';
import { OWN_PAID_LINE, OWN_PAID_LINE_READ } from './deposit-pay-step';

const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  if (/supabase\/admin$/.test(id)) return { createAdminClient: () => db({}) };
  return id === 'server-only' ? {} : load.call(this, id, ...rest);
};

type Row = Record<string, unknown>;
const T = '2027-01-05T02:00:00.000Z';

function db(tables: Record<string, Row[]>) {
  return {
    from: (name: string) => {
      const answer = { data: tables[name] ?? [], error: null };
      const q: Record<string, unknown> = { then: (ok: (a: unknown) => unknown) => Promise.resolve(answer).then(ok) };
      for (const step of ['select', 'eq', 'in', 'is', 'order', 'limit', 'maybeSingle']) q[step] = () => q;
      q.not = () => ((answer.data = []), q);
      return q;
    },
  };
}

async function stepOf(booking: Row, payments: Row[]) {
  const { readBookedMoney } = await import('./booked-money-step.server');
  const row = {
    vendor_id: 'b1', status: 'contracted', marketplace_vendor_id: null, deposit_recorded_at: null, deposit_acknowledged_at: null,
    deposit_declined_at: null, deposit_decline_reason: null, deposit_proof_url: null, created_at: T, ...booking,
  };
  const pays = payments.map((p, i) => ({
    payment_id: `p${i}`, amount_php: 75000, is_deposit_record: false, vendor_confirmed_at: null, paid_at: '2027-01-02', method: null, payment_refused_at: null, ...p,
  }));
  return (await readBookedMoney(db({ event_vendors: [row], event_vendor_payments: pays }) as never, { eventId: 'e1', eventVendorId: 'b1', viewer: 'couple' })).step.kind;
}

test('a first payment logged to your own supplier is followed by the next one, whoever booked them', async () => {
  const first = { is_deposit_record: true };
  assert.equal(await stepOf({ deposit_recorded_at: T }, [first]), 'installment_due');
  assert.equal(await stepOf({ status: 'considering' }, [{}]), 'installment_due', 'the logged payment books them');
  assert.equal(await stepOf({ status: 'considering' }, []), 'not_booked');
  assert.equal(await stepOf({ status: 'considering' }, [{ payment_refused_at: T }]), 'not_booked');
});

test('a logged payment that is removed again takes the next one’s due with it', async () => {
  assert.equal(await stepOf({ status: 'considering' }, []), 'not_booked');
  assert.equal(await stepOf({}, []), 'first_payment_due');
  assert.equal(await stepOf({ deposit_recorded_at: T }, []), 'first_payment_due', 'a mark with no payment behind it is no payment');
  // What reads them as booked everywhere else (My list, Budget, Home, the Schedule) is worked out from the same rows.
  const own = { vendor_id: 'b1', status: 'considering', marketplace_vendor_id: null };
  assert.equal(withBookedByPayment([own], [{ vendor_id: 'b1' }])[0]!.status, 'contracted');
  assert.equal(withBookedByPayment([own], [])[0]!.status, 'considering');
});

test('a supplier on Setnayan is as it was: the first payment waits for the shop, and a payment alone books nobody', async () => {
  const shop = { marketplace_vendor_id: 's1' };
  assert.equal(await stepOf({ ...shop, deposit_recorded_at: T }, [{ is_deposit_record: true }]), 'first_payment_sent');
  assert.equal(await stepOf({ ...shop, status: 'considering' }, [{}]), 'not_booked');
});

test('the lines say what the hosts can do, and none waits for the supplier', () => {
  for (const line of [OWN_PAID_LINE, OWN_PAID_LINE_READ]) assert.doesNotMatch(line, /confirm|wait/i);
  const code = (f: string) => stripComments(readFileSync(join(__dirname, '..', f), 'utf8'));
  const work = 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/';
  const card = code(`${work}_components/deposit-reservation.tsx`);
  assert.match(card, /recorded && !noShop \? \(\s*<Badge tone="wait">/);
  assert.match(card, /noShop\s*\? `Logged \$\{fmtDate\(depositRecordedAt\)\}\.`\s*: `Logged \$\{fmtDate\(depositRecordedAt\)\} · waiting for/);
  assert.match(card, /\{noShop\s*\? readOnly\s*\? OWN_PAID_LINE_READ\s*: OWN_PAID_LINE\s*: `/);
  const page = code(`${work}page.tsx`);
  assert.match(page, /noShop=\{!ev\.marketplace_vendor_id\}/);
  assert.match(page, /\? !ev\.marketplace_vendor_id\s*\? planProgress\.isDefaultSeeded/);
  assert.match(code('app/dashboard/[eventId]/vendors/_components/pay-sheet.tsx'), /noShop=\{state\.data\.own\}/);
  const items = code('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx');
  assert.match(items, /answered \|\| standing === 'own'/);
  assert.match(items, /paymentDoor === 'log' && directPayMethods\.length === 0/);
});

test('nothing is asked of a supplier without a shop, by the link and not by a stored mark', () => {
  const code = (f: string) => stripComments(readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/vendors', f), 'utf8'));
  const save = code('actions.ts');
  const raise = save.slice(save.indexOf('function raiseChangeOrder('), save.indexOf('function respondChangeOrder('));
  const no = raise.indexOf("if (!ev.marketplace_vendor_id) return { status: 'error', message: NOBODY_ANSWERS_A_CHANGE }");
  assert.ok(no > 0 && no < raise.indexOf('.insert('), 'refused before anything is written');
  const trail = code('[vendorId]/workspace/_components/change-order-trail.tsx');
  assert.match(trail, /readOnly \? null : noShop \? \(\s*<ActionButton[^>]*label="Change the price" href="#costing-heading"/);
  assert.match(code('[vendorId]/workspace/page.tsx'), /chatHref=\{chatThread[^}]*\}\s*noShop=\{!ev\.marketplace_vendor_id\}/);
});

test('an old ask nobody can answer says so and can be taken back, also after the supplier joined', () => {
  const ask = { status: 'proposed', raised_by: 'couple', vendor_profile_id: null };
  assert.equal(nobodyWillAnswer(ask), true);
  assert.equal(nobodyWillAnswer({ ...ask, vendor_profile_id: 's1' }), false);
  assert.equal(nobodyWillAnswer({ ...ask, status: 'withdrawn' }), false);
  assert.equal(nobodyWillAnswer({ ...ask, raised_by: 'vendor' }), false);
});
