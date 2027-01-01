/**
 * A SHOP'S BOOKING FEE IS PAID ONCE, by its owner or by a Shop Manager. The real receipt and Maya actions run here, for two
 * people on one bill, one after the other and at the same moment. Only the tables, Maya and the senders are stand-ins.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';

import { feeInOtherHands, feeInOtherHandsWords, feeReceiptKey } from './shop-fee-pay';
import { RECEIPT_REFUSED_TO_OTHERS, asSeenByTheOtherPayer, paymentRefusedWords } from './payment-so-far';

type Ctor = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] } };
const Cjs = (createRequire(import.meta.url)('node:module') as { Module: Ctor }).Module;

type Row = Record<string, unknown>;
const ORDER = '0b6c1f3e-1111-4222-8333-444455556666';
const db: Record<string, Row[]> = {};
const told: { userId: string; title: string; inAppOnly?: boolean }[] = [];
const team: unknown[] = [];
const me = new AsyncLocalStorage<string>();
let tick = 0;
let paysForShop = true;
let unread = false;
let shopBill = false;
let onHold: boolean | 'unread' = false;
/** What Maya was asked to open. */
let mayaAsked = 0;
/** Runs once, while a Maya page is being opened. */
let meanwhile: (() => Promise<unknown>) | null = null;
const NAMES: Record<string, string> = { owner: 'Lia', manager: 'Ben' };

/** Enough of the client: filters, the one-row-per-bill-and-key rule, and an answer on a later tick, as a real one gives. */
function client() {
  return {
    rpc: () => ({ eq: () => ({ limit: async () => ({ data: [ORDER], error: null }) }) }),
    from(table: string) {
      const tests: ((r: Row) => boolean)[] = [];
      let act: 'read' | 'insert' | 'delete' = 'read';
      let given: Row = {};
      let single = false;
      const go = async () => {
        await new Promise((r) => setTimeout(r, 1));
        const rows = (db[table] ??= []);
        if (unread && table === 'payments' && act === 'read') return { data: null, error: { message: 'refused', code: '42501' } };
        if (act === 'insert') {
          if (table === 'payments' && rows.some((r) => r.order_id === given.order_id && r.client_idempotency_key === given.client_idempotency_key))
            return { data: null, error: { message: 'duplicate key', code: '23505' } };
          const row = { payment_id: `p${++tick}`, status: 'pending', created_at: new Date(Date.now() + tick).toISOString(), ...given };
          rows.push(row);
          return { data: single ? row : [row], error: null };
        }
        const hit = rows.filter((r) => tests.every((t) => t(r)));
        if (act === 'delete') db[table] = rows.filter((r) => !hit.includes(r));
        const newest = [...hit].reverse();
        return { data: single ? (newest[0] ?? null) : newest, error: null };
      };
      const q: Record<string, unknown> = {
        insert: (r: Row) => ((act = 'insert'), (given = r), q),
        delete: () => ((act = 'delete'), q),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
        neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q),
        is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q),
        maybeSingle: () => ((single = true), q),
        then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => go().then(ok, no),
      };
      for (const m of ['select', 'order', 'limit']) q[m] = () => q;
      return q;
    },
  };
}
class Gone extends Error {
  constructor(readonly to: string) {
    super(to);
  }
}
const STUBS: Record<string, unknown> = {
  'server-only': {},
  'next/navigation': { redirect: (to: string) => { throw new Gone(to); } },
  'next/cache': { revalidatePath: () => undefined },
  'next/server': { after: () => undefined },
  'next/headers': { cookies: async () => ({ set: () => undefined, get: () => undefined }) },
  '@/lib/supabase/server': { createClient: async () => ({ ...client(), auth: { getUser: async () => ({ data: { user: { id: me.getStore() } } }) } }) },
  '@/lib/supabase/admin': { createAdminClient: client, createMoneyWriterClient: client },
  '@/lib/payable-by-reference': {
    fetchPayableByReference: async (_c: unknown, reference: string, viewer: string) => ({
      orderId: ORDER, reference, eventId: shopBill ? null : 'event', ownerUserId: 'owner', isBookingFee: !shopBill, isShopBill: shopBill, title: shopBill ? 'Pro plan' : 'Booking fee', amountPhp: 1000, status: 'awaiting_payment', paysForShop: viewer !== 'owner' && paysForShop, onHold,
    }),
  },
  '@/lib/notification-emit': { emitNotification: async (n: (typeof told)[number]) => void told.push(n) },
  '@/lib/order-admin-notify': { notifyAdminsPaymentProofSubmitted: async (n: unknown) => void team.push(n) },
  '@/lib/coordinator-money-scope': { coordinatorMoneyScopeAllowed: async () => false, ONLY_A_HOST_PAYS: 'Only a host pays.' },
  '@/lib/platform-settings': { fetchPlatformSettings: async () => ({}) },
  '@/lib/max-payment.server': { getMaxPaymentPhp: async () => 100_000 },
  '@/lib/gcash-allowance.server': { getGcashGate: async () => ({}) },
  '@/lib/site-origin': { siteOrigin: () => 'https://sample.test' },
  '@/lib/maya-busy.server': { noteMayaBusy: async () => undefined },
  '@/app/admin/payments/maya': { settleMaya: async () => ({ outcome: 'none' }) },
  '@/lib/maya-checkout.server': {
    readMayaGate: async () => ({ state: { open: true }, config: { checkoutEndpoint: 'https://live.sample.test' }, enabled: true }),
    isInternalUser: async () => true,
    createMayaCheckout: async () => (mayaAsked++, { ok: true, checkoutId: `m${++tick}`, environment: 'production', redirectUrl: 'https://maya.sample.test' }),
    recordMayaCheckout: async (r: { checkoutId: string; orderId: string; userId: string }) => {
      (db.maya_checkouts ??= []).push({ checkout_id: r.checkoutId, order_id: r.orderId, user_id: r.userId, status: 'created' });
      const go = meanwhile;
      meanwhile = null;
      await go?.();
      return true;
    },
    dropMayaCheckout: async (id: string) => void (db.maya_checkouts = (db.maya_checkouts ?? []).filter((r) => r.checkout_id !== id)),
  },
  './pay-code': { applyPayCode: async () => undefined, confirmFreeCode: async () => undefined },
};
{
  const at = (name: string) => path.join(process.cwd(), `__stub_one_fee__${name.replace(/\W/g, '_')}.js`);
  for (const [name, exports] of Object.entries(STUBS)) {
    const m = new Cjs(at(name));
    Object.assign(m, { filename: at(name), loaded: true, exports, paths: [] });
    Cjs._cache[at(name)] = m;
  }
  const resolve = Cjs._resolveFilename;
  Cjs._resolveFilename = function (request: string, ...rest: unknown[]) {
    return request in STUBS ? at(request) : resolve.call(this, request, ...rest);
  };
}

let submit: (f: FormData) => Promise<unknown>;
before(async () => {
  submit = (await import('../app/pay/[reference]/actions')).submitPaymentProof;
});
beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  db.users = Object.entries(NAMES).map(([user_id, display_name]) => ({ user_id, display_name }));
  db.events = [{ event_id: 'event', display_name: 'Sample Event' }];
  db.payments = [];
  db.maya_checkouts = [];
  told.length = 0;
  team.length = 0;
  paysForShop = true;
  unread = false;
  shopBill = false;
  onHold = false;
  mayaAsked = 0;
  meanwhile = null;
});

/** Where the press left them: `sent`, `maya`, or the words of the refusal. */
const press = (who: string, how: 'receipt' | 'maya') =>
  me.run(who, async () => {
    const f = new FormData();
    f.set('reference', 'SN4K7P2M9Q');
    f.set('screenshot_ref', `r2://setnayan-thread-files/payments/${ORDER}/${who}.png`);
    f.set('channel', 'bank_transfer');
    f.set('client_idempotency_key', who);
    f.set('rechecked', '1');
    if (how === 'maya') f.set('intent', 'maya_checkout');
    try {
      await submit(f);
    } catch (e) {
      if (!(e instanceof Gone)) throw e;
      if (e.to.startsWith('https://maya.')) return 'maya';
      const q = new URL(e.to, 'https://x.test').searchParams;
      return q.get('sent') ? 'sent' : (q.get('error') ?? e.to);
    }
    return 'nothing';
  });
const receipts = () => db.payments!.map((p) => p.user_id);

test('the manager sends, then the owner: one receipt, and the owner reads who sent it', async () => {
  assert.equal(await press('manager', 'receipt'), 'sent');
  assert.match(String(await press('owner', 'receipt')), /^Ben already sent a payment for this on .+ It is being checked, so there is nothing to pay\.$/);
  assert.match(String(await press('owner', 'maya')), /^Ben already sent a payment/);
  assert.deepEqual(receipts(), ['manager']);
  assert.deepEqual(told.map((t) => [t.userId, t.title, t.inAppOnly]), [['owner', 'Ben sent the booking fee payment for Sample Event', true]]);
  assert.equal(team.length, 1);
});

test('the owner sends, then the manager: one receipt, and nobody is told of the manager', async () => {
  assert.equal(await press('owner', 'receipt'), 'sent');
  assert.match(String(await press('manager', 'receipt')), /^Lia already sent a payment/);
  assert.match(String(await press('manager', 'maya')), /^Lia already sent a payment/);
  assert.deepEqual(receipts(), ['owner']);
  assert.deepEqual(told, []);
});

test('both at the same moment: one receipt, and the other one reads it', async () => {
  const out = await Promise.all([press('owner', 'receipt'), press('manager', 'receipt')]);
  assert.equal(receipts().length, 1);
  assert.equal(out.filter((o) => o === 'sent').length, 1, out.join(' | '));
  assert.equal(out.filter((o) => /already sent a payment/.test(String(o))).length, 1);
  assert.equal(team.length, 1);
});

test('a fee on hold: Maya is never asked, for the owner or a Shop Manager; a bank receipt is still taken', async () => {
  onHold = true;
  for (const who of ['owner', 'manager']) assert.match(String(await press(who, 'maya')), /^Your booking fee of ₱1,000 is on hold\./);
  onHold = 'unread';
  for (const who of ['owner', 'manager']) assert.match(String(await press(who, 'maya')), /^We couldn’t check/);
  assert.deepEqual([mayaAsked, db.maya_checkouts], [0, []]);
  onHold = true;
  assert.equal(await press('manager', 'receipt'), 'sent');
  assert.deepEqual(receipts(), ['manager']);
});

test('two Maya pages, one after the other or at the same moment: never two open', async () => {
  assert.equal(await press('manager', 'maya'), 'maya');
  assert.match(String(await press('owner', 'maya')), /^Ben opened a Maya payment for this on .+ Please don’t pay it a second time\.$/);
  assert.equal(db.maya_checkouts!.length, 1);
  db.maya_checkouts = [];
  const out = await Promise.all([press('owner', 'maya'), press('manager', 'maya')]);
  assert.ok(out.filter((o) => o === 'maya').length <= 1, out.join(' | '));
  assert.ok(db.maya_checkouts!.length <= 1);
});

test('a receipt sent while the other one’s Maya page is open is taken, for their money has left the bank', async () => {
  for (const [a, b] of [['manager', 'owner'], ['owner', 'manager']] as const) {
    db.maya_checkouts = [];
    db.payments = [];
    assert.equal(await press(a, 'maya'), 'maya');
    assert.equal(await press(b, 'receipt'), 'sent');
    assert.deepEqual(receipts(), [b]);
    assert.match(String(await press(a, 'maya')), /already sent a payment/, 'and the Maya side is told of it');
  }
});

test('a receipt and a Maya page at the same moment: the receipt stays, the Maya page gives way', async () => {
  for (const [sender, opener] of [['owner', 'manager'], ['manager', 'owner']] as const) {
    db.maya_checkouts = [];
    db.payments = [];
    let sent: unknown;
    meanwhile = async () => void (sent = await press(sender, 'receipt'));
    assert.match(String(await press(opener, 'maya')), /already sent a payment/);
    assert.equal(sent, 'sent');
    assert.deepEqual([receipts(), db.maya_checkouts], [[sender], []]);
  }
  // However the two fall, the receipt is kept.
  for (const [a, b] of [['maya', 'receipt'], ['receipt', 'maya']] as const) {
    db.maya_checkouts = [];
    db.payments = [];
    const out = await Promise.all([press('owner', a), press('manager', b)]);
    assert.deepEqual(receipts(), [a === 'receipt' ? 'owner' : 'manager'], out.join(' | '));
    assert.equal(out[a === 'receipt' ? 0 : 1], 'sent');
  }
});

test('whoever has sent a receipt is not told to wait for a Maya page', () => {
  const mine = { payment_id: 'p', user_id: 'owner', status: 'pending', created_at: '2028-03-01T00:00:00Z', reference_number: null, screenshot_url: 'x' };
  const maya = [{ checkout_id: 'm', user_id: 'manager', created_at: '2028-03-01T00:00:00Z', status: 'created' }];
  const now = Date.parse('2028-03-01T00:05:00Z');
  assert.equal(feeInOtherHands({ viewerId: 'owner', payments: [mine], maya, now }), null);
  assert.equal(feeInOtherHands({ viewerId: 'owner', payments: [], maya, now })!.kind, 'maya');
  const page = readFileSync(path.join(process.cwd(), 'app/pay/[reference]/page.tsx'), 'utf8');
  assert.match(page, /other\?\.hand\.kind === 'maya' \? \([\s\S]{0,120}Already paid by bank\?/);
});

test('a Maya page that was given up frees the bill, also with an older one behind it', () => {
  const at = (iso: string, status: string, user = 'manager') => ({ checkout_id: iso, user_id: user, created_at: `2028-03-01T${iso}:00Z`, status });
  const sees = (maya: ReturnType<typeof at>[], now: string) => feeInOtherHands({ viewerId: 'owner', payments: [], maya, now: Date.parse(`2028-03-01T${now}:00Z`) })?.at ?? null;
  // Open, and still payable.
  assert.equal(sees([at('10:00', 'created')], '10:30'), '2028-03-01T10:00:00Z');
  // Its hour is over: the visit asked Maya, and closed it.
  assert.equal(sees([at('10:00', 'expired')], '11:30'), null);
  // The visit could not ask Maya: it may have been paid, so it still stands.
  assert.equal(sees([at('10:00', 'created')], '11:30'), '2028-03-01T10:00:00Z');
  // Two were opened. The newer is closed; the older is never asked about again, and stands only as long as it can be paid.
  assert.equal(sees([at('10:20', 'cancelled'), at('10:00', 'created')], '10:30'), '2028-03-01T10:00:00Z');
  assert.equal(sees([at('10:20', 'expired'), at('10:00', 'created')], '11:40'), null);
  // The owner's own newer page does not keep the manager's old one alive.
  assert.equal(sees([at('10:20', 'created', 'owner'), at('10:00', 'created')], '11:15'), null);
});

test('past an open Maya page there is only the receipt form', () => {
  const page = readFileSync(path.join(process.cwd(), 'app/pay/[reference]/page.tsx'), 'utf8');
  const panel = readFileSync(path.join(process.cwd(), 'app/pay/[reference]/_components/pay-panel.tsx'), 'utf8');
  assert.match(page, /receiptOnly=\{pastMaya \|\| payable\.onHold === true\}/);
  // Whatever the address says, and with no way to a step that shows how to pay.
  assert.match(panel, /useState<PayStage>\(receiptOnly \? PROOF_STAGE :/);
  assert.match(panel, /if \(receiptOnly\) return;\n\s*const onPop/);
  for (const part of ['<StageRail ', '(\n      <div hidden={stage !== 1}>', '(\n      <div hidden={stage !== 2 || mayaMode}>']) assert.ok(panel.includes(`{!receiptOnly && ${part}`), part);
  assert.match(panel, /\{!receiptOnly && \(\s*<div className="mt-4">\s*<StageLink\s+stage=\{2\}[\s\S]{0,300}Back to the code/);
});

test('not known whether it was paid: nothing is sent', async () => {
  unread = true;
  for (const how of ['receipt', 'maya'] as const) assert.match(String(await press('manager', how)), /^We couldn’t check whether this was already paid\. Nothing was sent\./);
  assert.deepEqual([receipts(), db.maya_checkouts], [[], []]);
});

test('somebody who may not pay for the shop is refused, whatever the form says', async () => {
  paysForShop = false;
  for (const how of ['receipt', 'maya'] as const) assert.equal(await press('accountManager', how), 'Only a host pays.');
  assert.deepEqual([receipts(), db.maya_checkouts], [[], []]);
});

test('a receipt we did not accept frees the bill for either of them', async () => {
  await press('manager', 'receipt');
  db.payments![0]!.status = 'rejected';
  assert.equal(await press('owner', 'receipt'), 'sent');
  assert.deepEqual(receipts(), ['manager', 'owner']);
  assert.equal(feeReceiptKey(db.payments as never), feeReceiptKey([{ status: 'rejected', client_idempotency_key: 'fee-receipt:1' }]));
});

test('what one sent is no reference, picture or note to the other', () => {
  const row = { user_id: 'manager', status: 'rejected', reference_number: '123456', screenshot_url: 'r2://x', admin_notes: 'Wrong account', created_at: '2028-03-01T00:00:00Z' };
  const seen = asSeenByTheOtherPayer([row], 'owner');
  assert.deepEqual([seen[0]!.reference_number, seen[0]!.screenshot_url, seen[0]!.admin_notes], [null, 'sent', null]);
  assert.equal(paymentRefusedWords(seen), RECEIPT_REFUSED_TO_OTHERS);
  assert.doesNotMatch(RECEIPT_REFUSED_TO_OTHERS, /Wrong account/);
  assert.match(String(paymentRefusedWords(asSeenByTheOtherPayer([row], 'manager'))), /Wrong account/);
});

test('a bill of the shop itself: a second person pays it, never twice, and whoever started it hears once', async () => {
  shopBill = true;
  assert.equal(await press('manager', 'receipt'), 'sent');
  assert.match(String(await press('owner', 'receipt')), /^Ben already sent a payment for this on /);
  assert.match(String(await press('owner', 'maya')), /^Ben already sent a payment/);
  assert.deepEqual(receipts(), ['manager']);
  assert.deepEqual(told.map((t) => [t.userId, t.title, t.inAppOnly]), [['owner', 'Ben sent the payment for Pro plan', true]]);
  db.payments = [];
  const out = await Promise.all([press('owner', 'receipt'), press('manager', 'receipt')]);
  assert.equal(receipts().length, 1, out.join(' | '));
  db.payments = [];
  assert.equal(await press('manager', 'maya'), 'maya');
  assert.match(String(await press('owner', 'maya')), /^Ben opened a Maya payment for this on /);
  unread = true;
  assert.match(String(await press('owner', 'receipt')), /^We couldn’t check whether this was already paid/);
});

test('no name on the account still says that it was sent', () => {
  const hand = feeInOtherHands({ viewerId: 'owner', payments: [{ payment_id: 'p', user_id: null, status: 'pending', created_at: '2028-03-01T00:00:00Z', reference_number: null, screenshot_url: 'x' }], maya: [], now: 0 });
  assert.match(feeInOtherHandsWords(hand!, null), /^Someone in your shop already sent/);
});
