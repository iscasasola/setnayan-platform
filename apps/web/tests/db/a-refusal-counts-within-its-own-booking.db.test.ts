/**
 * A refusal counts within its own booking: a payment of a later booking with the same amount is not the old one sent
 * again, and the same amount sent again within one booking still is. Over the replayed schema with its real rules.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-refusal-counts-within-its-own-booking.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let n = 0;
let owner: string;
let shop: string;
type Row = Record<string, unknown>;

async function run<T = Row>(uid: string | null, sql: string, args: unknown[] = []): Promise<T[]> {
  const role = uid === null ? 'service_role' : 'authenticated';
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return (await db.query<T>(sql, args as never[])).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const set = async <T = Row>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args as never[])).rows;
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await set(sql, args))[0]!)[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);
/** A write that no rule sees: a row as an earlier version of the app left it. */
const asLeft = async (sql: string, args: unknown[]) => {
  await db.exec(`SET session_replication_role = replica`);
  try {
    await db.query(sql, args as never[]);
  } finally {
    await db.exec(`SET session_replication_role = origin`);
  }
};

before(async () => {
  db = (await createReplayedDb()).db;
  owner = await user('shop@own-booking.test');
  shop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name, services, verification_state, last_verified_at, public_visibility) VALUES ($1, 'Lab Table', ARRAY['catering']::text[], 'verified'::public.vendor_verification_state, now(), 'verified') RETURNING vendor_profile_id`, [owner]);
}, { timeout: 600_000 });
after(() => db?.close());

type World = { couple: string; event: string; v: string };
type Paid = 'not received' | 'waiting' | 'confirmed';

const askFor = (w: World) => run(w.couple, `UPDATE public.event_vendors SET lock_request_state = 'pending', lock_requested_at = now(), lock_requested_by_user_id = $2 WHERE vendor_id = $1`, [w.v, w.couple]);
const agree = async (w: World) => assert.equal((await run<{ r: { status: string } }>(owner, `SELECT public.vendor_agree_to_lock($1) AS r`, [w.v]))[0]!.r.status, 'ok');
/** "Record payment", as `recordDeposit` writes it the first time. */
const pay = async (w: World, php: number) => {
  await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = COALESCE(deposit_recorded_at, now()) WHERE vendor_id = $1`, [w.v]);
  await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, $3, 'Deposit (date held · awaiting vendor confirmation)')`, [w.event, w.v, php]);
};
const notReceived = (w: World) => run(owner, `SELECT public.reject_vendor_deposit($1, 'Nothing arrived')`, [w.v]);
const confirm = (w: World) => run(owner, `SELECT public.acknowledge_vendor_deposit($1)`, [w.v]);

async function booked(paid: Paid): Promise<World> {
  const tag = `old${++n}`;
  const couple = await user(`${tag}@own-booking.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', '2030-03-01'::date + $2::int, 'day') RETURNING event_id`, [tag, n * 3]);
  await set(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await set(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  const v = await id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, total_cost_php) VALUES ($1, 'Lab Table', 'catering', 'considering', $2, 80000) RETURNING vendor_id`, [event, shop]);
  const w = { couple, event, v };
  await askFor(w);
  await agree(w);
  await pay(w, 9_000);
  if (paid === 'not received') await notReceived(w);
  if (paid === 'confirmed') await confirm(w);
  return w;
}


const admin = async () => {
  const a = await user(`admin${++n}@own-booking.test`);
  await set(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [a]);
  return a;
};
const undo = (w: World) => run(w.couple, `UPDATE public.event_vendors SET status = 'considering', selection_match_rank = NULL, linked_vendor_profile_id = NULL, lock_request_state = 'cancelled', lock_request_cancelled_at = now(), updated_at = now() WHERE vendor_id = $1`, [w.v]);
const refusedOn = (v: string) => id(`SELECT payment_id FROM public.event_vendor_payments WHERE vendor_id = $1 AND payment_refused_at IS NOT NULL ORDER BY created_at LIMIT 1`, [v]);
const again = async (payment: string) => (await run(null, `SELECT payment_id FROM public.refused_payments_sent_again($1::uuid[])`, [[payment]])).length;
const stands = async (payment: string) => (await run<{ r: { status: string } }>(await admin(), `SELECT public.settle_vendor_payment_dispute($1, 'payment_stands', 'It arrived') AS r`, [payment]))[0]!.r.status;
/** A payment that is not the first one, and the shop's "Not received" on it. */
const logged = (event: string, v: string, php: number) => id(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, $3, 'Second payment') RETURNING payment_id`, [event, v, php]);
const refuse = async (payment: string) => {
  assert.equal((await run<{ r: { status: string } }>(owner, `SELECT public.refuse_vendor_payment($1, 'Nothing arrived') AS r`, [payment]))[0]!.r.status, 'ok');
};

test('asked, let go and asked again: the same amount in the new booking is its own payment, and the old question can be settled', async () => {
  const w = await booked('not received');
  await undo(w);
  await askFor(w);
  await agree(w);
  await pay(w, 9_000);
  await confirm(w);
  const old = await refusedOn(w.v);
  assert.equal(await again(old), 0);
  assert.equal(await stands(old), 'ok');
});

test('a second payment that was refused in the booking before is not sent again by one of this booking', async () => {
  const w = await booked('waiting');
  const old = await logged(w.event, w.v, 5_000);
  await refuse(old);
  await undo(w);
  await askFor(w);
  await agree(w);
  await logged(w.event, w.v, 5_000);
  assert.equal(await again(old), 0);
});

test('booked again without an ask: the moment the old first payment was set aside is where the new booking begins', async () => {
  const w = await booked('not received');
  await undo(w);
  // From today the hosts ask again (an old yes books nothing); this is a booking as it was left before that.
  await assert.rejects(run(w.couple, `UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [w.v]), /ASK_AGAIN/);
  await asLeft(`UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [w.v]);
  await pay(w, 9_000);
  assert.equal(await again(await refusedOn(w.v)), 0);
});

test('booked without an ask and nothing kept that says when: as before', async () => {
  const w = await booked('confirmed');
  await asLeft(`UPDATE public.event_vendors SET lock_request_state = NULL, lock_requested_at = NULL, lock_requested_by_user_id = NULL, lock_request_expires_at = NULL, lock_agreed_at = NULL, lock_answered_by_user_id = NULL WHERE vendor_id = $1`, [w.v]);
  const old = await logged(w.event, w.v, 5_000);
  await refuse(old);
  await logged(w.event, w.v, 5_000);
  assert.equal(await again(old), 1);
});

test('within one booking the same amount sent again is still found, and is not counted twice', async () => {
  const w = await booked('confirmed');
  const old = await logged(w.event, w.v, 5_000);
  await refuse(old);
  await logged(w.event, w.v, 5_000);
  assert.equal(await again(old), 1);
  assert.equal(await stands(old), 'paid_again');
});

/** Every way a "Not received" on the first payment ends while the booking goes on, with the word the history keeps for it. */
const endings: Array<[string, (w: World) => Promise<unknown>]> = [
  ['couple_resent', (w) => run(null, `SELECT public.resend_vendor_deposit($1, $2)`, [w.v, w.couple])],
  ['supplier_confirmed', confirm],
  ['setnayan_ruled_it_stands', async (w) => run(await admin(), `SELECT public.settle_vendor_deposit_dispute($1, 'payment_stands', 'It arrived')`, [w.v])],
  ['later_payment_counts', async (w) => {
    const later = await logged(w.event, w.v, 9_000);
    await asLeft(`UPDATE public.event_vendor_payments SET vendor_confirmed_at = now() WHERE payment_id = $1`, [later]);
    await run(await admin(), `SELECT public.settle_vendor_deposit_dispute($1, 'payment_stands', 'The later one counts')`, [w.v]);
  }],
  // No function of the app writes this one: the server clearing the mark by hand.
  ['cleared_by_service', (w) => run(null, `UPDATE public.event_vendors SET deposit_declined_at = NULL, deposit_decline_reason = NULL, deposit_declined_by_user_id = NULL WHERE vendor_id = $1`, [w.v])],
];
for (const [word, end] of endings) {
  test(`the first payment's refusal ends (${word}) while the booking goes on: another payment sent again is still found`, async () => {
    const w = await booked('not received');
    const second = await logged(w.event, w.v, 5_000);
    await refuse(second);
    await end(w);
    assert.deepEqual((await set<{ c: string }>(`SELECT closed_by AS c FROM public.event_vendor_deposit_refusals WHERE event_vendor_id = $1`, [w.v])).map((x) => x.c), [word]);
    await logged(w.event, w.v, 5_000);
    assert.equal(await again(second), 1);
    assert.equal(await stands(second), 'paid_again');
  });
}

test('only the step that sets a payment aside writes the word the new booking is told by', async () => {
  const writers = (await set<{ f: string }>(`SELECT proname AS f FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosrc LIKE '%set_aside''%' ORDER BY 1`)).map((x) => x.f);
  // The first two only read it: which answers are this booking's.
  assert.deepEqual(writers, ['booking_fee_due_at', 'refused_payments_sent_again', 'set_aside_first_payment_not_received']);
});

for (const ask of [true, false]) {
  test(`a package ${ask ? 'that was asked for' : 'booked without an ask'}: every line begins with the package`, async () => {
    const w = await booked('not received');
    await undo(w);
    const pkg = await id(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, primary_canonical_service, total_price_centavos, is_active) VALUES ($1, 'Garden table', 'catering', 8000000, true) RETURNING package_id`, [shop]);
    const items: string[] = [];
    for (const [i, l] of ['Buffet', 'Dessert'].entries()) items.push(await id(`INSERT INTO public.vendor_package_items (package_id, canonical_service, service_description, replacement_value_centavos, display_order) VALUES ($1, 'catering', $2, 100000, $3) RETURNING item_id`, [pkg, l, i]));
    const said = (await run<{ r: { status: string; booking_id: string } }>(null, `SELECT public.book_package($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7) AS r`, [
      w.couple, w.event, pkg,
      JSON.stringify({ customizations_json: { removed_item_ids: [] }, remaining_consumable_centavos: 0, total_locked_centavos: 8_000_000 }),
      JSON.stringify({ vendor_name: 'Lab Table', contact_email: null, contact_phone: null }),
      JSON.stringify([{ role: 'anchor', category: 'catering', item_id: items[0], notes: 'Package: Garden table' }, { role: 'covered', category: 'catering', item_id: items[1], notes: 'From package: Garden table' }]), ask,
    ]))[0]!.r;
    if (ask) await agree(w);
    // The main line is the supplier who was on the list: the old payment is theirs.
    const old = await refusedOn(w.v);
    await pay(w, 9_000);
    assert.equal(await again(old), 0);
    assert.equal(await stands(old), 'ok');

    // Another line: refused before this package and paid after it, then refused and sent again within it.
    const line = await id(`SELECT vendor_id FROM public.event_vendors WHERE event_vendor_package_id = $1 AND package_role = 'covered'`, [said.booking_id]);
    const before = await logged(w.event, line, 4_000);
    await refuse(before);
    await asLeft(`UPDATE public.event_vendor_payments SET created_at = created_at - interval '2 days', payment_refused_at = payment_refused_at - interval '1 day' WHERE payment_id = $1`, [before]);
    const now = await logged(w.event, line, 4_000);
    assert.equal(await again(before), 0);
    await refuse(now);
    await logged(w.event, line, 4_000);
    assert.equal(await again(now), 1);
  });
}
