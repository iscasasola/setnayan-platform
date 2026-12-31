/**
 * A BOOKING FEE ON HOLD IS NOT PAID (owner, 30 Dec 2026). The pay page's own read, the Maya press, both code presses and
 * the settle sheet run here for real, as the shop's owner and as its Shop Manager, against the replayed schema and its
 * rules. Only the sign-in, the redirects and Maya are stand-ins. What tells that a fee waits is not a session's to read.
 *
 * Run (from apps/web): tsx --test tests/db/a-fee-on-hold-is-not-paid.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createReplayedDb, setAuthUid } from './replay-migrations';
import { clientAs, SERVICE, type Actor } from './pglite-client';

type Ctor = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] } };
const Cjs = (createRequire(import.meta.url)('node:module') as { Module: Ctor }).Module;

let db: PGlite;
const F = { owner: '', manager: '', host: '', shop: '', line: '', fee: '', ref: '' };
const PEOPLE = ['owner', 'manager'] as const;
let me = '';
/** The server's read of the charges is refused. */
let refused = false;
let mayaAsked = 0;

class Gone extends Error {
  constructor(readonly to: string) {
    super(to);
  }
}

const q = <T>(sql: string, args: unknown[] = []) => db.query<T>(sql, args as never[]).then((r) => r.rows);
const v = async <T = string>(sql: string, args: unknown[] = []) => (await q<{ v: T }>(sql, args))[0]?.v as T;
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}

/** `clientAs`, with the one shape of a function call the fee's own read makes. */
function client(actor: Actor): SupabaseClient {
  const c = clientAs(db, actor) as unknown as { from: (t: string) => unknown };
  return {
    // Refused for real: the same read with a session, which may not ask those columns.
    from: (t: string) => (refused && actor === SERVICE && t === 'booking_fee_charges' ? clientAs(db, F.owner) : c).from(t),
    rpc: (fn: string) => ({
      eq: (_c: string, id: string) => ({
        limit: async () => ({ data: (await as(actor as string, () => q<{ v: string }>(`SELECT x AS v FROM public.${fn}() x WHERE x::text = $1`, [id]))).map((r) => r.v), error: null }),
      }),
    }),
    auth: { getUser: async () => ({ data: { user: { id: actor } } }) },
  } as unknown as SupabaseClient;
}

const admin = { createAdminClient: () => client(SERVICE), createMoneyWriterClient: () => client(SERVICE) };
const STUBS: Record<string, unknown> = {
  'server-only': {},
  'next/navigation': { redirect: (to: string) => { throw new Gone(to); } },
  'next/cache': { revalidatePath: () => undefined, unstable_cache: (f: unknown) => f },
  'next/headers': { cookies: async () => ({ set: () => undefined, get: () => undefined }) },
  '@/lib/supabase/server': { createClient: async () => client(me) },
  '@/lib/supabase/admin': admin,
  './supabase/admin': admin,
  '@/lib/platform-settings': { fetchPlatformSettings: async () => ({}), getEffectiveVatRatePct: async () => 0 },
  './platform-settings': { getEffectiveVatRatePct: async () => 0 },
  '@/lib/invited-event-reads.server': { readOwnedEventName: async () => 'A celebration' },
  '@/lib/order-admin-notify': { notifyAdminsPaymentProofSubmitted: async () => undefined },
  '@/lib/coordinator-money-scope': { coordinatorMoneyScopeAllowed: async () => false, ONLY_A_HOST_PAYS: 'Only a host pays.' },
  '@/lib/max-payment.server': { getMaxPaymentPhp: async () => 100_000 },
  '@/lib/site-origin': { siteOrigin: () => 'https://sample.test' },
  '@/lib/maya-busy.server': { noteMayaBusy: async () => undefined },
  '@/app/admin/payments/maya': { settleMaya: async () => ({ outcome: 'none' }) },
  '@/lib/vouchers/validate': { validateAndCalculateVoucher: async () => ({ applied: false, reason: null }) },
  '@/lib/ledger': { appendLedger: async () => undefined },
  '@/lib/telemetry/fault-log': { insertFaultLog: async () => undefined },
  '@/lib/qr-image.server': { mintedQrImage: async () => null },
  '@/lib/maya-checkout.server': {
    readMayaGate: async () => ({ state: { open: true }, config: { checkoutEndpoint: 'https://live.sample.test' }, enabled: true }),
    readOpenMayaCheckout: async () => 'none',
    isInternalUser: async () => true,
    createMayaCheckout: async () => (mayaAsked++, { ok: true, checkoutId: `m${mayaAsked}`, environment: 'production', redirectUrl: 'https://maya.sample.test' }),
    recordMayaCheckout: async () => true,
    dropMayaCheckout: async () => undefined,
  },
};
{
  const at = (name: string) => path.join(process.cwd(), `__stub_fee_on_hold__${name.replace(/\W/g, '_')}.js`);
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

let doors: {
  bill: typeof import('@/lib/payable-by-reference').fetchPayableByReference;
  sheet: typeof import('@/lib/booking-fee-settle-pay.server').readSettlePay;
  maya: (f: FormData) => Promise<never>;
  code: (f: FormData) => Promise<never>;
  free: (f: FormData) => Promise<never>;
};
const bill = (who: (typeof PEOPLE)[number]) => doors.bill(client(F[who]), F.ref, F[who]);
const sheet = (who: (typeof PEOPLE)[number]) => doors.sheet(client(F[who]), {} as never, F.ref, F[who]);
/** Where a press leaves this person. */
async function press(who: (typeof PEOPLE)[number], door: 'maya' | 'code' | 'free'): Promise<string> {
  me = F[who];
  const form = new FormData();
  form.set('reference', F.ref);
  form.set('code', 'ABCD1234');
  try {
    await doors[door](form);
  } catch (e) {
    if (e instanceof Gone) return decodeURIComponent(e.to);
    throw e;
  }
  return 'nowhere';
}

before(async () => {
  db = (await createReplayedDb()).db;
  const person = (name: string) => v(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id AS v`, [`${name}@hold.test`]);
  for (const who of ['owner', 'manager', 'host'] as const) F[who] = await person(who);
  F.shop = await v(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Hold Studio','Manila',ARRAY['photography']::text[],'verified',now(),'verified') RETURNING vendor_profile_id AS v`,
    [F.owner],
  );
  await q(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1,$2,'admin')`, [F.shop, F.manager]);
  const event = await v(`INSERT INTO public.events (for_whom, display_name, event_type, event_date) VALUES ('someone','A celebration','birthday','2030-05-15') RETURNING event_id AS v`);
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, F.host]);
  F.line = await v(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php) VALUES ($1,'photographer','Hold Studio','contracted',$2,50000) RETURNING vendor_id AS v`,
    [event, F.shop],
  );
  await q(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source, inquiry_status) VALUES ($1,$2,'explore','accepted')`, [event, F.shop]);
  F.fee = (await v<{ charge_id: string }>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [F.line])).charge_id;
  await q(`SELECT public.booking_fee_upsert_vendor_order($1)`, [F.fee]);
  await q(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1,$2,15000,CURRENT_DATE,now())`, [event, F.line]);
  F.ref = await v(`SELECT reference_code AS v FROM public.orders WHERE service_key = 'vendor_booking_fee__' || $1::text`, [F.fee]);
  const codes = await import('../../app/pay/[reference]/pay-code');
  doors = {
    bill: (await import('@/lib/payable-by-reference')).fetchPayableByReference,
    sheet: (await import('@/lib/booking-fee-settle-pay.server')).readSettlePay,
    maya: (await import('../../app/pay/[reference]/maya-start')).startMayaCheckout,
    code: codes.applyPayCode,
    free: codes.confirmFreeCode,
  };
});
after(async () => {
  await db?.close();
});

test('before the booking ends it is paid as every fee is: the bill is open and Maya is asked', async () => {
  for (const who of PEOPLE) {
    const b = await bill(who);
    assert.deepEqual([b?.status, b?.onHold, b?.amountPhp], ['awaiting_payment', false, 2500]);
    assert.ok(await sheet(who), 'the settle sheet has its codes');
    assert.equal(await press(who, 'maya'), 'https://maya.sample.test');
  }
  assert.equal(mayaAsked, 2);
});

test('ON HOLD: the owner and a Shop Manager both read it on the pay page, and no door takes the payment', async () => {
  const ask = await as(F.host, () => v<{ ask_id: string }>(`SELECT public.booking_end_ask($1,'We called it off') AS v`, [F.line]));
  assert.equal((await as(F.owner, () => v<{ result: string }>(`SELECT public.booking_end_answer($1,true,null) AS v`, [ask.ask_id]))).result, 'ended');
  mayaAsked = 0;
  for (const who of PEOPLE) {
    const b = await bill(who);
    // The order keeps its own state, so a Maya payment already open when the booking ended can still settle.
    assert.deepEqual([b?.status, b?.onHold], ['awaiting_payment', true], who);
    assert.equal(await sheet(who), null);
    assert.match(await press(who, 'maya'), /\?error=Your booking fee of ₱2,500 is on hold/);
    assert.match(await press(who, 'code'), /\?code_error=on_hold$/);
    assert.match(await press(who, 'free'), /\?code_error=on_hold$/);
  }
  assert.equal(mayaAsked, 0);
});

test('a read that fails is not "not on hold": nothing is asked for', async () => {
  refused = true;
  try {
    for (const who of PEOPLE) {
      assert.equal((await bill(who))?.onHold, 'unread');
      assert.equal(await sheet(who), null);
      assert.match(await press(who, 'maya'), /\?error=We couldn’t check/);
      assert.match(await press(who, 'code'), /\?code_error=unchecked$/);
      assert.match(await press(who, 'free'), /\?code_error=unchecked$/);
    }
    assert.equal(mayaAsked, 0);
  } finally {
    refused = false;
  }
});

test('what tells it stays closed to a session, so the pay page asks the server', async () => {
  for (const who of PEOPLE) for (const col of ['off_check_at', 'off_check_answer', 'booking_ended_at'])
    await assert.rejects(as(F[who], () => q(`SELECT ${col} FROM public.booking_fee_charges`)), /permission denied/);
});

test('"It isn\'t off": the same bill is open again for both', async () => {
  assert.notEqual((await v<{ result: string }>(`SELECT public.booking_fee_confirm_not_off($1) AS v`, [F.fee])).result, 'nothing_to_answer');
  for (const who of PEOPLE) assert.equal((await bill(who))?.onHold, false);
  assert.equal(await press('manager', 'maya'), 'https://maya.sample.test');
});
