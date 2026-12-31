/**
 * 🧾 One sheet, one row (`lib/sent-once.ts`): the real server actions, run twice at once against a small stand-in for the
 * database that keeps a primary key the way Postgres does.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { resolve } from 'node:path';
import { isTheSameRow, repeatOf, sentRowId, type SentKind } from './sent-once';
import { SENT_FIELD, isRepeatWords, nextPressIsNew, onFreshSheet, repeatFlag, repeatFlagWords, repeatWords, savedAlreadyAs, sentHeard } from './sent-once-words';

type Row = Record<string, unknown>;
const KEYS: Record<string, string> = {
  event_vendor_payments: 'payment_id',
  event_vendor_line_items: 'line_item_id',
  event_vendors: 'vendor_id',
  event_costs: 'cost_id',
  event_manual_vendors: 'manual_vendor_id',
  vendor_payment_asks: 'ask_id',
  vendor_change_orders: 'change_order_id',
  setnayan_shop_gifts: 'gift_id',
  admin_audit_log: 'log_id',
  event_vendor_payment_plan: 'plan_id',
};
const turn = () => new Promise<void>((r) => setImmediate(r));

function database() {
  const t: Record<string, Row[]> = {};
  const rows = (name: string) => (t[name] ??= []);
  let n = 0;
  const db = { rows, refuse: null as string | null, blind: false, writes: 0 };
  const from = (name: string) => {
    const where: Row = {};
    let work: () => { data: unknown; error: unknown } = () => ({ data: db.blind ? [] : rows(name).filter((r) => Object.entries(where).every(([k, v]) => r[k] === v)), error: null });
    const q: Record<string, unknown> = {
      insert(row: Row) {
        work = () => {
          if (db.refuse === name) return { data: null, error: { code: 'XX000', message: 'connection lost' } };
          const key = KEYS[name]!;
          const made = { [key]: `made-${++n}`, ...row };
          if (rows(name).some((r) => r[key] === made[key])) return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${name}_pkey"` } };
          rows(name).push(made);
          db.writes++;
          return { data: [made], error: null };
        };
        return q;
      },
      delete() {
        work = () => {
          t[name] = rows(name).filter((r) => !Object.entries(where).every(([k, v]) => r[k] === v));
          return { data: null, error: null };
        };
        return q;
      },
      eq: (k: string, v: unknown) => ((where[k] = v), q),
      then(ok: (v: unknown) => unknown, no: (e: unknown) => unknown) {
        return turn().then(() => {
          const r = work();
          return { ...r, count: Array.isArray(r.data) ? r.data.length : null };
        }).then(ok, no);
      },
    };
    for (const pass of ['select', 'is', 'limit', 'order', 'not', 'in']) q[pass] = () => q;
    const first = () => turn().then(() => {
      const r = work();
      return { data: (r.data as Row[] | null)?.[0] ?? null, error: r.error };
    });
    q.single = first;
    q.maybeSingle = first;
    return q;
  };
  return Object.assign(db, { client: { from, auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) } } });
}

/** One server file with its own imports replaced: `given` by name, `real` as they are, anything else answers nothing. */
function load<T>(file: string, given: Record<string, unknown>, real: RegExp): T {
  const loader = Module as unknown as { _load: (request: string, parent: { filename?: string } | undefined, ...rest: unknown[]) => unknown };
  const was = loader._load;
  const path = resolve(process.cwd(), file);
  const nothing = new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : k === 'then' ? undefined : async () => null) });
  loader._load = function (this: unknown, request, parent, ...rest) {
    if (request === 'server-only') return {};
    if (parent?.filename !== path) return was.call(this, request, parent, ...rest);
    if (request in given) return given[request];
    return real.test(request) ? was.call(this, request, parent, ...rest) : nothing;
  };
  try {
    delete require.cache[path];
    return require(path) as T;
  } finally {
    loader._load = was;
  }
}
const SHEET = '0b7f2a52-5b1c-4c8e-9a53-6d1e6a3a7f10';
const NEXT_SHEET = 'c0a7c5a4-0f5e-4a7d-8f0e-2d5c1f2b9e11';
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const REAL = /sent-once|routes$|php$|event-costs$|event-board$|next\/|redirect-error/;
const cache = { revalidatePath: () => {} };

// ── the key ──────────────────────────────────────────────────────────────────

test('the key: the same for the same sheet, another for another person, kind, place, sheet or part', () => {
  const at = { kind: 'payment' as SentKind, userId: 'u', place: 'b', form: SHEET };
  const key = sentRowId(at)!;
  assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(sentRowId(at), key);
  assert.equal(sentRowId({ ...at, form: form({ [SENT_FIELD]: SHEET.toUpperCase() }) }), key);
  const others = [{ ...at, userId: 'u2' }, { ...at, place: 'b2' }, { ...at, kind: 'payment_ask' as const }, { ...at, form: NEXT_SHEET }, { ...at, part: 1 }].map((x) => sentRowId(x));
  assert.equal(new Set([key, ...others]).size, 6);
});

test('no id, or something that is no id: the database makes the key, as before', () => {
  for (const f of [null, undefined, '', 'x', `${SHEET}0`, new FormData()]) assert.equal(sentRowId({ kind: 'payment', userId: 'u', place: 'b', form: f }), undefined);
});

test('only the table’s own key counts as the same row', () => {
  assert.equal(isTheSameRow({ code: '23505', message: 'duplicate key value violates unique constraint "event_vendor_payments_pkey"' }, 'event_vendor_payments'), true);
  assert.equal(isTheSameRow({ code: '23505', message: 'duplicate key value violates unique constraint "event_vendor_payments_one_deposit"' }, 'event_vendor_payments'), false);
  assert.equal(isTheSameRow({ code: '23503', message: '"event_vendor_payments_pkey"' }, 'event_vendor_payments'), false);
  assert.equal(isTheSameRow(null, 'event_vendor_payments'), false);
});

test('what stands is said with its amount, day and way; a note alone is said as left out; an unreadable row is never "saved"', () => {
  const found = { b: 1, amount: '15000.00', day: '2026-12-29', how: 'GCash', note: 'x' };
  const of = (main: object, rest: object, f: typeof found | null = found, here = 1) => repeatOf(f, (r) => r.b === here, main, rest, (r) => ({ amountPhp: Number(r.amount), day: r.day, how: r.how }));
  assert.equal(repeatWords(of({ amount: 15000, day: '2026-12-29' }, { note: 'x' })), null);
  const other = repeatWords(of({ amount: 20000 }, {}))!;
  assert.equal(other, 'This was saved already as ₱15,000 · Dec 29, 2026 · GCash. Check it, then record again.');
  assert.equal(nextPressIsNew(other), true);
  const partly = repeatWords(of({ amount: 15000 }, { note: '' }))!;
  assert.match(partly, /without what you changed/);
  for (const unread of [of({}, {}, null), of({}, {}, found, 2)]) assert.match(repeatWords(unread)!, /couldn’t check whether this was saved/);
  assert.equal(nextPressIsNew(partly), false);
  assert.ok(isRepeatWords(other) && isRepeatWords(partly) && !isRepeatWords('Try again.'));
  for (const r of [of({ amount: 1 }, {}), of({ amount: 15000 }, { note: '' }), of({}, {}, null)]) assert.ok(repeatFlagWords(repeatFlag(r)));
  assert.match(repeatFlagWords(repeatFlag({ state: 'other', amountPhp: -5000, day: '2027-01-02' }))!, /as ₱5,000 off · Jan 2, 2027\./);
  assert.equal(repeatFlagWords('error'), null);
});

test('a sheet takes a new id after a save or "check it, then record again", and keeps it after any other refusal', async () => {
  const sheet = new EventTarget();
  let renewed = 0;
  const stop = onFreshSheet(sheet, () => renewed++);
  const reset = async () => {
    sheet.dispatchEvent(new Event('reset', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 5));
  };
  await reset();
  assert.equal(renewed, 1);
  sheet.addEventListener('reset', (e) => e.preventDefault(), { once: true });
  await reset();
  assert.equal(renewed, 1, 'a refused form that keeps its fields keeps its id');
  sentHeard(sheet, 'That did not save. Please try again.');
  assert.equal(renewed, 1);
  sentHeard(sheet, savedAlreadyAs('₱15,000'));
  sentHeard(sheet, null);
  assert.equal(renewed, 3);
  stop();
  sentHeard(sheet, null);
  assert.equal(renewed, 3);
});

// ── the writers, twice at once ───────────────────────────────────────────────

function payments() {
  const db = database();
  const told: string[] = [];
  db.rows('event_vendors').push({ vendor_id: 'b1', event_id: 'e1', vendor_name: 'Shop', marketplace_vendor_id: 'p1' });
  db.rows('vendor_profiles').push({ vendor_profile_id: 'p1', user_id: 'owner' });
  const mod = load<{ logScheduledPayment: (fd: FormData) => Promise<{ status: string; message?: string }> }>('app/dashboard/[eventId]/budget/actions.ts', {
    '@/lib/supabase/server': { createClient: () => db.client },
    '@/lib/supabase/admin': { createAdminClient: () => db.client },
    '@/lib/accepted-quote-terms': { decideLogPayment: () => ({ ok: true }) },
    '@/lib/lock-handshake-flag': { isLockHandshakeEnabled: () => true },
    '@/lib/shop-notice.server': { emitShopNotice: async (n: { body: string }) => void told.push(n.body) },
    '@/lib/r2-client-ref': { parseClientRef: () => true, budgetPaymentProofPolicy: () => null },
    'next/cache': cache,
  }, REAL);
  const send = (o: Record<string, string> = {}) => mod.logScheduledPayment(form({ event_id: 'e1', vendor_id: 'b1', amount_php: '15000', paid_at: '2026-12-29', method: 'GCash', [SENT_FIELD]: SHEET, ...o }));
  return { db, told, send, rows: db.rows('event_vendor_payments') };
}

test('a payment sent twice at once: one row, one notice, both read saved', async () => {
  const p = payments();
  assert.deepEqual(await Promise.all([p.send(), p.send()]), [{ status: 'ok' }, { status: 'ok' }]);
  assert.equal(p.rows.length, 1);
  assert.equal(p.told.length, 1);
});

test('a payment sent twice with two amounts: the first stands and is named', async () => {
  const p = payments();
  const both = await Promise.all([p.send(), p.send({ amount_php: '20000' })]);
  assert.equal(p.rows.length, 1);
  assert.equal(p.told.length, 1);
  assert.match(both.find((r) => r.status === 'error')!.message!, /^This was saved already as ₱(15|20),000 · Dec 29, 2026 · GCash\./);
});

test('two real payments of one amount stay two; so does a page without an id', async () => {
  const p = payments();
  await p.send();
  await p.send({ [SENT_FIELD]: NEXT_SHEET });
  await p.send({ [SENT_FIELD]: '' });
  await p.send({ [SENT_FIELD]: '' });
  assert.equal(p.rows.length, 4);
  assert.equal(p.told.length, 4);
});

test('a payment repeated with another way, another picture, or that cannot be read says so and writes nothing', async () => {
  const p = payments();
  await p.send();
  assert.match((await p.send({ method: 'Cash' })).message!, /saved already as/);
  assert.match((await p.send({ proof_r2_key: 'r2://x/y' })).message!, /without what you changed/);
  p.db.rows('event_vendor_payments')[0]!.vendor_id = 'another';
  assert.match((await p.send()).message!, /couldn’t check whether this was saved/);
  assert.equal(p.rows.length, 1);
  assert.equal(p.told.length, 1);
});

type Cost = { ok: boolean; error?: string };
function costs() {
  const db = database();
  const mod = load<{ recordEventCost: (fd: FormData) => Promise<Cost> }>('app/dashboard/[eventId]/budget/cost-actions.ts', {
    '@/lib/supabase/server': { createClient: () => db.client },
    'next/cache': cache,
  }, REAL);
  const send = (o: Record<string, string> = {}) => mod.recordEventCost(form({ event_id: 'e1', plan_group_id: 'other', label: 'Rings', amount_php: '20000', paid_php: '5000', [SENT_FIELD]: SHEET, ...o }));
  return { db, send };
}

test('an expense sent twice at once is one expense; another price names what stands', async () => {
  const c = costs();
  const both = await Promise.all([c.send(), c.send()]);
  assert.ok(both.every((r) => r.ok), JSON.stringify(both));
  assert.equal(c.db.rows('event_costs').length, 1);
  assert.match((await c.send({ amount_php: '25000' })).error!, /as ₱20,000 · Rings · ₱5,000 paid\./);
  assert.match((await c.send({ note: 'white gold' })).error!, /without what you changed/);
  assert.equal(c.db.rows('event_costs').length, 1);
});

test('an expense with its supplier, sent twice at once: one supplier, one price, one payment', async () => {
  const c = costs();
  const both = await Promise.all([c.send({ supplier_name: 'Ana' }), c.send({ supplier_name: 'Ana' })]);
  assert.ok(both.every((r) => r.ok), JSON.stringify(both));
  for (const t of ['event_vendors', 'event_vendor_line_items', 'event_vendor_payments']) assert.equal(c.db.rows(t).length, 1, t);
});

test('the supplier went in and the money failed: the next press writes the money, to the same supplier', async () => {
  const c = costs();
  c.db.refuse = 'event_vendor_payments';
  assert.equal((await c.send({ supplier_name: 'Ana' })).ok, false);
  assert.equal(c.db.rows('event_vendors').length, 1);
  c.db.refuse = null;
  assert.equal((await c.send({ supplier_name: 'Ana' })).ok, true);
  assert.equal(c.db.rows('event_vendors').length, 1);
  assert.equal(c.db.rows('event_vendor_line_items').length, 1);
  assert.deepEqual(c.db.rows('event_vendor_payments').map((r) => [r.vendor_id, r.amount_php]), [[c.db.rows('event_vendors')[0]!.vendor_id, 5000]]);
});

test('a repeat whose price is refused never takes away the supplier that was there', async () => {
  const c = costs();
  await c.send({ supplier_name: 'Ana' });
  c.db.rows('event_vendor_line_items').length = 0;
  c.db.refuse = 'event_vendor_line_items';
  assert.equal((await c.send({ supplier_name: 'Ana' })).ok, false);
  assert.equal(c.db.rows('event_vendors').length, 1);
});

function shopChange() {
  const db = database();
  const told: string[] = [];
  const mod = load<typeof import('./shop-change-order.server')>('lib/shop-change-order.server.ts', {
    '@/lib/supabase/admin': { createAdminClient: () => db.client },
    '@/lib/chat-system-line.server': { postThreadSystemLine: async () => void told.push('line') },
    '@/lib/change-order-notice': { changeOrderLine: () => '', changeOrderProposedNotice: () => ({ title: '', body: '' }) },
  }, REAL);
  const send = (o: { deltaPhp?: number; title?: string; sent?: string } = {}) =>
    mod.raiseShopChangeOrder(db.client as never, { eventId: 'e1', eventVendorId: 'b1', shop: { id: 'p1', name: 'Shop' }, userId: 'user-1', title: o.title ?? 'Extra hour', description: null, deltaPhp: o.deltaPhp ?? 5000, sent: form({ [SENT_FIELD]: o.sent ?? SHEET }) });
  return { db, told, send };
}

test('a change sent twice at once: one row, one line in the chat', async () => {
  const c = shopChange();
  const both = await Promise.all([c.send(), c.send()]);
  assert.ok(both.every((r) => r.error === null && (!r.repeat || r.repeat.state === 'same')));
  assert.equal(c.db.rows('vendor_change_orders').length, 1);
  assert.equal(c.told.length, 1);
  assert.equal((await c.send({ deltaPhp: -5000 })).repeat!.state, 'other', 'taking off is not adding');
  assert.equal((await c.send({ title: 'Extra crew' })).repeat!.state, 'partly');
  await c.send({ sent: NEXT_SHEET });
  assert.equal(c.db.rows('vendor_change_orders').length, 2);
  assert.equal(c.told.length, 2);
});

test('a gift sent twice at once is one gift, and only its first press is new', async () => {
  const db = database();
  const { sendSetnayanShopGift } = load<typeof import('./setnayan-shop-gift.server')>('lib/setnayan-shop-gift.server.ts', { '@/lib/supabase/admin': { createAdminClient: () => db.client } }, /sent-once|vendor-tier-caps$|setnayan-shop-gift$/);
  const send = (tier = 'solo') => sendSetnayanShopGift(db.client as never, { vendorProfileId: 'p1', adminUserId: 'a1', type: 'plan', tier, note: null, sent: form({ [SENT_FIELD]: SHEET }) });
  const both = await Promise.all([send(), send()]);
  assert.deepEqual(both.map((r) => r.ok && Boolean(r.again)).sort(), [false, true]);
  assert.equal(db.rows('setnayan_shop_gifts').length, 1);
  const other = await send('pro');
  assert.match(other.ok ? '' : other.error, /saved already as 28 days of/);
  assert.equal(db.rows('setnayan_shop_gifts').length, 1);
});

test('a shop’s payment ask sent twice at once: one ask, the couple is told once', async () => {
  const db = database();
  const told: string[] = [];
  db.rows('event_members').push({ event_id: 'e1', member_type: 'couple', user_id: 'host' });
  db.rows('event_vendors').push({ vendor_id: 'b1', event_id: 'e1', marketplace_vendor_id: 'p1' });
  const mod = load<typeof import('@/app/vendor-dashboard/clients/[eventId]/actions')>('app/vendor-dashboard/clients/[eventId]/actions.ts', {
    '@/lib/supabase/server': { createClient: () => db.client },
    '@/lib/supabase/admin': { createAdminClient: () => db.client },
    '@/lib/vendor-profile': { fetchOwnVendorProfile: async () => ({ vendor_profile_id: 'p1', business_name: 'Shop' }) },
    './own-booking.server': { resolveOwnBookingId: async () => 'b1' },
    '@/lib/shop-plus-gate.server': { shopPlusGate: async () => 'open' },
    '@/lib/registered-after': { readRegisteredAfter: async () => new Set() },
    '@/lib/notification-emit': { emitNotification: async () => void told.push('notice') },
    '@/lib/chat-system-line.server': { postThreadSystemLine: async () => void told.push('line') },
    'next/cache': cache,
  }, REAL);
  const send = async (o: Record<string, string> = {}) => (await mod.vendorAskForPayment(form({ event_id: 'e1', amount_php: '15000', inline: '1', [SENT_FIELD]: SHEET, ...o }))) as unknown as { ok: boolean; code?: string };
  assert.deepEqual(await Promise.all([send(), send()]), [{ ok: true }, { ok: true }]);
  assert.equal(db.rows('vendor_payment_asks').length, 1);
  assert.deepEqual(told.sort(), ['line', 'notice']);
  assert.match(repeatFlagWords((await send({ amount_php: '20000' })).code)!, /as ₱15,000\./);
  assert.match(repeatFlagWords((await send({ note: 'please' })).code)!, /without what you changed/);
  assert.equal(db.rows('vendor_payment_asks').length, 1);
});

function hostSuppliers() {
  const db = database();
  const told: string[] = [];
  const mod = load<typeof import('@/app/dashboard/[eventId]/vendors/actions')>('app/dashboard/[eventId]/vendors/actions.ts', {
    '@/lib/supabase/server': { createClient: () => db.client },
    '@/lib/supabase/admin': { createAdminClient: () => db.client },
    '@/lib/lock-handshake-flag': { isLockHandshakeEnabled: () => true },
    '@/lib/shop-notice.server': { emitShopNotice: async () => void told.push('notice') },
    '@/lib/chat-system-line.server': { postThreadSystemLine: async () => void told.push('line') },
    '@/lib/change-order-notice': { changeOrderLine: () => '', changeOrderProposedNotice: () => ({ title: '', body: '' }) },
    '@/lib/event-vendor-money': {
      readOneBookingMoney: async (_: unknown, __: string, id: string) => ({ money_shown: true, total_cost_php: db.rows('event_vendors').find((r) => r.vendor_id === id)?.total_cost_php ?? null }),
    },
    'next/cache': cache,
  }, /sent-once|php$|next\/|redirect-error|manual-venue-address$|vendors$|coordinator-trade$|answer-in-place$|self-added[a-z-]*$|add-your-own$|safe-form$|shop-change-order.server$|pay-ways(\.server)?$|r2-client-ref$/);
  return { db, told, mod };
}

test('a couple’s change sent twice at once: one row, the shop is told once', async () => {
  const { db, told, mod } = hostSuppliers();
  db.rows('event_vendors').push({ vendor_id: 'b1', event_id: 'e1', vendor_name: 'Shop', marketplace_vendor_id: 'p1' });
  db.rows('vendor_profiles').push({ vendor_profile_id: 'p1', user_id: 'owner' });
  const send = (o: Record<string, string> = {}) => mod.raiseChangeOrder(form({ event_id: 'e1', vendor_id: 'b1', title: 'Extra hour', amount_php: '5000', change_kind: 'add-on', [SENT_FIELD]: SHEET, ...o }));
  assert.deepEqual(await Promise.all([send(), send()]), [{ status: 'ok' }, { status: 'ok' }]);
  assert.equal(db.rows('vendor_change_orders').length, 1);
  assert.deepEqual(told.sort(), ['line', 'notice']);
  assert.match((await send({ amount_php: '7000' })).message!, /as ₱5,000\./);
  assert.equal(db.rows('vendor_change_orders').length, 1);
});

test('a supplier the couple adds, sent twice at once: one card, one supplier; another name writes nothing', async () => {
  const { db, mod } = hostSuppliers();
  const send = (o: Record<string, string> = {}) => mod.addManualSupplier(form({ event_id: 'e1', category: 'photographer', business_name: 'Ana', contact_person: 'Ana', contact_number: '09170000000', [SENT_FIELD]: SHEET, ...o }));
  const both = await Promise.all([send(), send()]);
  assert.ok(both.every((r) => r.status === 'ok'), JSON.stringify(both));
  assert.equal(db.rows('event_manual_vendors').length, 1);
  assert.equal(db.rows('event_vendors').length, 1);
  const other = await send({ business_name: 'Bea' });
  assert.match(other.status === 'error' ? other.message : '', /^This was saved already as Ana\./);
  db.rows('event_vendors')[0]!.total_cost_php = 40000;
  const dearer = await send({ total_cost_php: '50000' });
  assert.match(dearer.status === 'error' ? dearer.message : '', /as ₱40,000\./);
  assert.equal(db.rows('event_vendors').length, 1);
});

test('the supplier’s card went in and the rest failed: the next press finishes it, on the same card', async () => {
  const { db, mod } = hostSuppliers();
  const send = () => mod.addManualSupplier(form({ event_id: 'e1', category: 'photographer', business_name: 'Ana', contact_person: 'Ana', contact_number: '09170000000', [SENT_FIELD]: SHEET }));
  db.refuse = 'event_vendors';
  assert.equal((await send()).status, 'error');
  db.refuse = null;
  assert.equal((await send()).status, 'ok');
  assert.equal(db.rows('event_manual_vendors').length, 1);
  assert.deepEqual(db.rows('event_vendors').map((r) => r.manual_vendor_id), [db.rows('event_manual_vendors')[0]!.manual_vendor_id]);
});
