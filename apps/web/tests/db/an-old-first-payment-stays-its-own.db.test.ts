/**
 * An old first payment stays its own: a supplier who did not receive it, was let go and is booked again. Every way a
 * single supplier's booking goes back to the shortlist is walked over the replayed schema with its real rules; the same
 * for a package is in a-package-is-written-in-one-step and a-package-is-booked-with-the-supplier-on-the-list.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/an-old-first-payment-stays-its-own.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  owner = await user('shop@old-first.test');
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
  const couple = await user(`${tag}@old-first.test`);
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

/** Each way a single supplier's booking goes back, as the app or the database writes it today. */
const roads: Array<[string, (w: World) => Promise<unknown>]> = [
  ['Undo', (w) => run(w.couple, `UPDATE public.event_vendors SET status = 'considering', selection_match_rank = NULL, linked_vendor_profile_id = NULL, lock_request_state = 'cancelled', lock_request_cancelled_at = now(), updated_at = now() WHERE vendor_id = $1`, [w.v])],
  ['Switch', (w) => run(w.couple, `UPDATE public.event_vendors SET status = 'considering', updated_at = now() WHERE vendor_id = $1`, [w.v])],
  ['a date change', async (w) => {
    const req = await id(`INSERT INTO public.event_date_change_requests (event_id, asked_by_user_id, from_date, proposed_date, proposed_precision, state) VALUES ($1, $2, '2030-03-01', '2031-01-01', 'day', 'open') RETURNING request_id`, [w.event, w.couple]);
    await set(`SELECT public.date_change_release_booking($1, $2, true)`, [req, w.v]);
  }],
];

const MARKS = `deposit_recorded_at, deposit_paid_php, deposit_proof_url, deposit_method_id, deposit_method_label, deposit_declined_at, deposit_decline_reason, deposit_declined_by_user_id, deposit_dispute_settled_at, deposit_dispute_outcome, deposit_dispute_note, deposit_dispute_settled_by_user_id`;
const marksLeft = async (w: World) => (await set<{ n: number }>(`SELECT num_nonnulls(${MARKS}) AS n FROM public.event_vendors WHERE vendor_id = $1`, [w.v]))[0]!.n;
const marks = (w: World) => set(`SELECT ${MARKS}, deposit_acknowledged_at FROM public.event_vendors WHERE vendor_id = $1`, [w.v]);
const payRows = (w: World) => set(`SELECT to_jsonb(p)::text AS r FROM public.event_vendor_payments p WHERE vendor_id = $1 ORDER BY created_at, payment_id`, [w.v]);
const pays = (w: World) => set<Row>(`SELECT amount_php::int AS php, is_deposit_record AS first, payment_refusal_reason AS why, payment_refused_at IS NOT NULL AS refused, vendor_confirmed_at IS NOT NULL AS confirmed FROM public.event_vendor_payments WHERE vendor_id = $1 ORDER BY amount_php`, [w.v]);
const chat = async (w: World) => (await set<{ b: string }>(`SELECT m.body AS b FROM public.chat_messages m JOIN public.chat_threads t USING (thread_id) WHERE t.event_id = $1 ORDER BY m.created_at, m.message_id`, [w.event])).map((x) => x.b);
const closedBy = async (w: World) => (await set<{ c: string; r: string }>(`SELECT closed_by AS c, reason AS r FROM public.event_vendor_deposit_refusals WHERE event_vendor_id = $1 ORDER BY closed_at`, [w.v])).map((x) => `${x.c}: ${x.r}`);
const status = async (w: World) => (await set<{ s: string }>(`SELECT status::text AS s FROM public.event_vendors WHERE vendor_id = $1`, [w.v]))[0]!.s;

const OLD = { php: 9_000, first: false, why: 'Nothing arrived', refused: true, confirmed: false };

/** The next booking of the same supplier: its own total, first payment and answer, and one fee on that total. */
async function nextBooking(w: World, say: string) {
  await run(w.couple, `UPDATE public.event_vendors SET total_cost_php = 45000 WHERE vendor_id = $1`, [w.v]);
  await askFor(w);
  await agree(w);
  assert.equal(await marksLeft(w), 0, `${say}: the new booking opens with an old answer on it`);
  await pay(w, 12_000);
  await confirm(w);
  assert.deepEqual(await pays(w), [OLD, { php: 12_000, first: true, why: null, refused: false, confirmed: true }], say);
  for (const _ of [1, 2]) await run(null, `SELECT public.booking_fee_open_lock_charge($1)`, [w.v]);
  assert.deepEqual(await set<Row>(`SELECT proposal_amount_centavos::int AS on_total, kind FROM public.booking_fee_charges WHERE event_vendor_id = $1`, [w.v]), [{ on_total: 4_500_000, kind: 'primary' }], say);
}

for (const [how, letGo] of roads) {
  test(`${how}: a payment that was not received stays in the list, and the next booking has its own, with one fee on its own total`, async () => {
    const w = await booked('not received');
    const said = await chat(w);
    await letGo(w);
    assert.equal(await status(w), 'considering');
    assert.equal(await marksLeft(w), 0);
    assert.deepEqual(await pays(w), [OLD]);
    assert.deepEqual(await closedBy(w), ['cleared_by_service: Nothing arrived']);
    assert.doesNotMatch((await chat(w)).slice(said.length).join('\n'), /payment|received/i, 'the bookkeeping is said in the chat');
    await nextBooking(w, how);
  });

  test(`${how}: a payment that waits for its answer, and one that was confirmed, stay exactly as they are`, async () => {
    for (const paid of ['waiting', 'confirmed'] as const) {
      const w = await booked(paid);
      const was = [await marks(w), await payRows(w)];
      // A confirmed payment keeps its booking, so a road may be refused here; what is held is the payment and its marks.
      await letGo(w).catch(() => undefined);
      assert.deepEqual([await marks(w), await payRows(w)], was, paid);
      if (paid === 'waiting') assert.equal(await status(w), 'considering');
      await askFor(w).catch(() => undefined);
      assert.deepEqual([await marks(w), await payRows(w)], was, `${paid}, asked again`);
    }
  });

  test(`${how}: an open question about it is found where it is settled, and both answers work`, async () => {
    const admin = await user(`admin${++n}@old-first.test`);
    await set(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
    for (const outcome of ['not_received', 'payment_stands']) {
      const w = await booked('not received');
      await letGo(w);
      const open = await set<{ p: string }>(`SELECT payment_id AS p FROM public.event_vendor_payments WHERE vendor_id = $1 AND payment_refused_at IS NOT NULL AND payment_dispute_settled_at IS NULL`, [w.v]);
      assert.equal(open.length, 1);
      const r = (await run<{ r: { status: string } }>(admin, `SELECT public.settle_vendor_payment_dispute($1, $2, 'Checked') AS r`, [open[0]!.p, outcome]))[0]!.r;
      assert.equal(r.status, 'ok');
      assert.deepEqual(await set(`SELECT payment_dispute_outcome AS o, payment_dispute_note AS n FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.v]), [{ o: outcome, n: 'Checked' }]);
      assert.equal(await status(w), 'considering', `${outcome}: a ruling on an old payment books the supplier`);
    }
  });
}

test('a ruling that was given already goes with the payment', async () => {
  const admin = await user(`admin${++n}@old-first.test`);
  await set(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  const w = await booked('not received');
  await run(admin, `SELECT public.settle_vendor_deposit_dispute($1, 'not_received', 'No trace of it')`, [w.v]);
  await roads[0]![1](w);
  assert.deepEqual(await set(`SELECT payment_dispute_outcome AS o, payment_dispute_note AS n FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.v]), [{ o: 'not_received', n: 'No trace of it' }]);
});

test('within one booking nothing changes: "Not received", then "Record payment" again', async () => {
  const w = await booked('not received');
  // As `recordDeposit` sends it again: the mark stays, the one row takes the new amount, and the answer is lifted.
  await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = COALESCE(deposit_recorded_at, now()), updated_at = now() WHERE vendor_id = $1`, [w.v]);
  await run(w.couple, `UPDATE public.event_vendor_payments SET amount_php = 17500 WHERE vendor_id = $1 AND is_deposit_record AND vendor_confirmed_at IS NULL`, [w.v]);
  assert.equal((await run<{ r: { status: string } }>(null, `SELECT public.resend_vendor_deposit($1, $2) AS r`, [w.v, w.couple]))[0]!.r.status, 'ok');
  assert.deepEqual(await pays(w), [{ php: 17_500, first: true, why: null, refused: false, confirmed: false }]);
  assert.deepEqual(await closedBy(w), ['couple_resent: Nothing arrived']);
  await confirm(w);
  assert.deepEqual(await pays(w), [{ php: 17_500, first: true, why: null, refused: false, confirmed: true }]);
});

test('a supplier who was never booked: "Record payment" again is the same payment sent again, also where a payment books', async () => {
  const w = await booked('waiting');
  // Never asked and never booked, a first payment marked; the couple's own card, approved for the shop (a payment books it).
  await asLeft(`UPDATE public.event_vendors SET status = 'considering', lock_request_state = NULL, lock_requested_at = NULL, lock_requested_by_user_id = NULL, lock_request_expires_at = NULL, lock_agreed_at = NULL, lock_answered_by_user_id = NULL, manual_vendor_id = gen_random_uuid() WHERE vendor_id = $1`, [w.v]);
  await asLeft(`INSERT INTO public.event_access_requests (event_id, vendor_profile_id, event_vendor_id, requester_user_id, requested_areas, kind, status, decisions) VALUES ($1, $2, $3, $4, '{}', 'claim', 'answered', '{"access":"granted"}')`, [w.event, shop, w.v, owner]);
  await notReceived(w);
  assert.equal(await status(w), 'considering');
  await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = COALESCE(deposit_recorded_at, now()), updated_at = now() WHERE vendor_id = $1`, [w.v]);
  await run(w.couple, `UPDATE public.event_vendor_payments SET amount_php = 17500 WHERE vendor_id = $1 AND is_deposit_record AND vendor_confirmed_at IS NULL`, [w.v]);
  assert.equal((await run<{ r: { status: string } }>(null, `SELECT public.resend_vendor_deposit($1, $2) AS r`, [w.v, w.couple]))[0]!.r.status, 'ok');
  assert.deepEqual(await pays(w), [{ php: 17_500, first: true, why: null, refused: false, confirmed: false }], 'sent again, it became two');
  assert.deepEqual(await closedBy(w), ['couple_resent: Nothing arrived']);
  assert.equal(await status(w), 'considering', 'the row that was sent again is updated, not added, so it books nobody');
  // Booked after that: the payment that now waits for its answer stays the first one.
  await run(null, `UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [w.v]);
  assert.deepEqual(await pays(w), [{ php: 17_500, first: true, why: null, refused: false, confirmed: false }]);
});

test('booked without an ask, with a first payment in the same form: a new booking, so the typed payment is its own and is kept', async () => {
  const w = await booked('waiting');
  // Considered and never asked, with a first payment that was not received.
  await asLeft(`UPDATE public.event_vendors SET status = 'considering', lock_request_state = NULL, lock_requested_at = NULL, lock_requested_by_user_id = NULL, lock_request_expires_at = NULL, lock_agreed_at = NULL, lock_answered_by_user_id = NULL WHERE vendor_id = $1`, [w.v]);
  await notReceived(w);
  // As `finalizeVendor` writes it: the booking, then the mark only where there is none, then the payment only if the mark was written.
  await run(w.couple, `UPDATE public.event_vendors SET status = 'contracted', selection_match_rank = 1, linked_vendor_profile_id = marketplace_vendor_id, updated_at = now() WHERE vendor_id = $1`, [w.v]);
  const won = await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1 AND deposit_recorded_at IS NULL RETURNING vendor_id`, [w.v]);
  assert.equal(won.length, 1, 'the old mark stands in the way, so the typed payment is not kept');
  await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, 12000, 'Downpayment (lock · awaiting vendor confirmation)')`, [w.event, w.v]);
  assert.deepEqual(await pays(w), [OLD, { php: 12_000, first: true, why: null, refused: false, confirmed: false }]);
  await confirm(w);
  assert.deepEqual((await pays(w)).map((p) => p.confirmed), [false, true]);
});

test('a supplier let go before this: set aside when a new ask or a new booking begins, and on no other write', async () => {
  const before = async () => {
    const w = await booked('not received');
    await asLeft(`UPDATE public.event_vendors SET status = 'considering', lock_request_state = 'cancelled', lock_request_cancelled_at = now() WHERE vendor_id = $1`, [w.v]);
    return w;
  };
  const w = await before();
  const was = [await marks(w), await payRows(w)];
  await run(w.couple, `UPDATE public.event_vendors SET notes = 'Ask about the tasting', total_cost_php = 45000 WHERE vendor_id = $1`, [w.v]);
  await run(w.couple, `UPDATE public.event_vendors SET status = 'shortlisted' WHERE vendor_id = $1`, [w.v]);
  await run(w.couple, `UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [w.v]);
  assert.deepEqual([await marks(w), await payRows(w)], was, 'an ordinary write moved it');
  await nextBooking(w, 'let go before');

  const outright = await before();
  await run(null, `UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [outright.v]);
  assert.deepEqual([await status(outright), await marksLeft(outright), await pays(outright)], ['contracted', 0, [OLD]]);
});

test('a step that fails takes the change with it: the booking stands as it was', async () => {
  const w = await booked('not received');
  const all = () => Promise.all([payRows(w), set(`SELECT to_jsonb(v)::text AS r FROM public.event_vendors v WHERE vendor_id = $1`, [w.v]), closedBy(w)]);
  const was = await all();
  await db.exec(`CREATE FUNCTION public.t_breaks() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'broken on purpose'; END $$; CREATE TRIGGER t_breaks BEFORE UPDATE ON public.event_vendor_payments FOR EACH ROW EXECUTE FUNCTION public.t_breaks()`);
  try {
    for (const [how, letGo] of roads) {
      await assert.rejects(letGo(w), /broken on purpose/, how);
      assert.deepEqual(await all(), was, how);
    }
  } finally {
    await db.exec(`DROP TRIGGER t_breaks ON public.event_vendor_payments; DROP FUNCTION public.t_breaks()`);
  }
  // The app says so in plain words, and touches nothing else before the booking is taken back.
  const src = readFileSync('app/dashboard/[eventId]/vendors/actions.ts', 'utf8');
  const undo = src.slice(src.indexOf('export async function revertVendorToConsidering('));
  const failed = undo.indexOf('We couldn’t undo this booking, so it stands. Try again.');
  assert.ok(failed > 0 && undo.indexOf('.delete()') > failed, 'something is deleted before the booking is taken back');
});

test('nobody calls the step themselves', async () => {
  const w = await booked('not received');
  for (const who of [w.couple, owner]) await assert.rejects(run(who, `SELECT public.set_aside_first_payment_not_received($1)`, [w.v]), /permission denied/);
});
