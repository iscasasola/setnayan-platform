/**
 * A payment the supplier confirmed keeps its booking — run against the replayed schema, as real sessions.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-confirmed-payment-keeps-its-booking.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let shop = '';
let owner = '';
let pool = '';
let n = 0;

type Row = Record<string, unknown>;
async function as(uid: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  if (uid) await db.exec('SET ROLE authenticated');
}
async function run(uid: string | null, sql: string, args: unknown[] = []): Promise<Row[]> {
  await as(uid);
  try {
    return (await db.query<Row>(sql, args as never[])).rows;
  } finally {
    await as(null);
  }
}
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await run(null, sql, args))[0] ?? { x: null })[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

type State = 'nothing paid' | 'payment logged' | 'first payment recorded' | 'payment confirmed' | 'finished';
type World = { couple: string; event: string; booking: string | null; main: string; second: string | null };

async function booked(kind: 'single' | 'package', state: State, { daysAhead = 200, payOn = 'main' as 'main' | 'second' } = {}): Promise<World> {
  const tag = `w${++n}`;
  const couple = await user(`${tag}@stays-booked.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + $2::int, 'day') RETURNING event_id`, [tag, daysAhead > 0 ? daysAhead + n : daysAhead]);
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await run(null, `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  let booking: string | null = null;
  if (kind === 'package') {
    const pkg = await id(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1, 'Garden table', 8000000, 'catering') RETURNING package_id`, [shop]);
    booking = await id(`INSERT INTO public.event_vendor_packages (event_id, package_id, status, locked_at, total_locked_centavos) VALUES ($1, $2, 'locked', now(), 8000000) RETURNING booking_id`, [event, pkg]);
  }
  const add = (category: string, role: string | null, total: number | null) =>
    id(
      `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, total_cost_php)
       VALUES ($1, 'Lab Table', $2::public.vendor_category, 'contracted', $3, $4, $5, $6) RETURNING vendor_id`,
      [event, category, shop, booking, role, total],
    );
  const main = await add('catering', booking ? 'anchor' : null, 80000);
  const second = booking ? await add('photobooth', 'covered', null) : null;
  if (booking) await run(null, `UPDATE public.event_vendor_packages SET primary_event_vendor_id = $1 WHERE booking_id = $2`, [main, booking]);

  if (state !== 'nothing paid') {
    await run(couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, is_deposit_record) VALUES ($1, $2, 20000, $3)`, [event, payOn === 'second' ? second : main, state !== 'payment logged']);
  }
  if (state === 'first payment recorded' || state === 'payment confirmed' || state === 'finished') {
    await run(couple, `UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [main]);
  }
  if (state === 'payment confirmed' || state === 'finished') {
    assert.match(String((await run(owner, `SELECT public.acknowledge_vendor_deposit($1)::text AS r`, [main]))[0]!.r), /"ok"/);
  }
  if (state === 'finished') {
    await db.exec(`SET session_replication_role = replica`);
    await run(null, `UPDATE public.event_vendors SET status = 'complete' WHERE event_id = $1`, [event]);
    await db.exec(`SET session_replication_role = origin`);
  }
  return { couple, event, booking, main, second };
}

before(async () => {
  db = (await createReplayedDb()).db;
  await as(null);
  owner = await user('shop@stays-booked.test');
  shop = await id(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Lab Table', 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id`,
    [owner],
  );
  pool = await id(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, daily_booking_capacity) VALUES ($1, 'Lab', 5) RETURNING pool_id`, [shop]);
  // The first five booking fees of a shop are free; the ones below are of the ones after.
  for (let i = 0; i < 5; i++) await id(`SELECT public.booking_fee_open_lock_charge($1)::text`, [(await booked('single', 'nothing paid')).main]);
});
after(async () => {
  await db?.close();
});


/** Everything a refused step must leave alone. */
const record = async (w: World) =>
  JSON.stringify({
    rows: await run(null, `SELECT vendor_id, status, archived_at, updated_at, deposit_recorded_at, deposit_acknowledged_at FROM public.event_vendors WHERE event_id = $1 ORDER BY vendor_id`, [w.event]),
    fee: await run(null, `SELECT * FROM public.booking_fee_charges WHERE event_vendor_id = $1`, [w.main]),
    payments: await run(null, `SELECT * FROM public.event_vendor_payments WHERE event_id = $1 ORDER BY payment_id`, [w.event]),
    changes: await run(null, `SELECT * FROM public.event_vendor_line_items WHERE event_id = $1 ORDER BY 1`, [w.event]),
    held: await run(null, `SELECT * FROM public.vendor_schedule_pool_bookings WHERE event_id = $1 ORDER BY 1`, [w.event]),
    days: await run(null, `SELECT b.* FROM public.vendor_calendar_blocks b JOIN public.events e ON (b.blocked_at AT TIME ZONE 'Asia/Manila')::date = e.event_date WHERE e.event_id = $1 ORDER BY 1`, [w.event]),
  });
const move = (uid: string | null, w: World, to: string, row = w.main) =>
  run(uid, `UPDATE public.event_vendors SET status = $2::public.vendor_status WHERE vendor_id = $1 RETURNING status`, [row, to]);
const status = (w: World, row = w.main) => id(`SELECT status FROM public.event_vendors WHERE vendor_id = $1`, [row]);
/** With the shop's calendar place and an open bill, as a booking in the app has them. */
async function full(kind: 'single' | 'package', state: State, opts = {}): Promise<World> {
  const w = await booked(kind, state, opts);
  await run(w.couple, `SELECT public.acquire_schedule_pools($1, $2, ARRAY[$3]::uuid[])`, [w.event, w.main, pool]);
  if (state === 'payment confirmed') await move(w.couple, w, 'deposit_paid');
  await run(null, `INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1, $2, 'Added', 500, TRUE)`, [w.event, w.main]);
  await id(`SELECT public.booking_fee_open_lock_charge($1)::text`, [w.main]);
  return w;
}
const KEPT = /a payment the supplier confirmed stays booked/;
const FINISHED = /a booking the supplier finished stays finished/;

test('a session cannot walk a booking with a confirmed payment back, and nothing moves when it tries', async () => {
  for (const kind of ['single', 'package'] as const)
    for (const state of ['payment confirmed', 'finished'] as const)
      for (const daysAhead of [200, 0]) {
        const w = await full(kind, state, { daysAhead });
        const before = await record(w);
        for (const to of ['considering', 'shortlisted']) await assert.rejects(move(w.couple, w, to), KEPT);
        await assert.rejects(run(w.couple, `UPDATE public.event_vendors SET archived_at = now() WHERE vendor_id = $1`, [w.main]), KEPT);
        if (w.booking) {
          await assert.rejects(move(w.couple, w, 'considering', w.second!), KEPT, 'another line of the package');
          await assert.rejects(run(w.couple, `UPDATE public.event_vendors SET status = 'considering' WHERE event_vendor_package_id = $1`, [w.booking]), KEPT);
        }
        assert.equal(await record(w), before, `${kind}, ${state}, ${daysAhead} days ahead`);
      }
});

test('a co-host who may not read the payments is answered the same', async () => {
  const w = await full('single', 'payment confirmed');
  const helper = await user(`helper${n}@stays-booked.test`);
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [w.event, helper]);
  await db.exec(`CREATE POLICY zz_hidden ON public.event_vendor_payments AS RESTRICTIVE FOR SELECT TO authenticated USING (false)`);
  try {
    await db.exec(`SET session_replication_role = replica`);
    await run(null, `UPDATE public.event_vendor_payments SET vendor_confirmed_at = now() WHERE vendor_id = $1`, [w.main]);
    await run(null, `UPDATE public.event_vendors SET deposit_acknowledged_at = NULL WHERE vendor_id = $1`, [w.main]);
    await db.exec(`SET session_replication_role = origin`);
    await assert.rejects(move(helper, w, 'considering'), KEPT);
  } finally {
    await db.exec(`DROP POLICY zz_hidden ON public.event_vendor_payments`);
  }
});

test('a finished booking stays finished once the supplier said so, and only then', async () => {
  const agreed: [string, string][] = [
    ['marked complete by the supplier', `UPDATE public.event_vendors SET service_marked_complete_at = now(), completion_status = 'vendor_marked' WHERE vendor_id = $1`],
    ['signed off by the supplier', `INSERT INTO public.booking_handovers (event_vendor_id, event_id, vendor_profile_id, kind) SELECT vendor_id, event_id, marketplace_vendor_id, 'signoff' FROM public.event_vendors WHERE vendor_id = $1`],
  ];
  for (const [name, sql] of agreed) {
    const w = await booked('single', 'nothing paid');
    await db.exec(`SET session_replication_role = replica`);
    await run(null, `UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`, [w.main]);
    await db.exec(`SET session_replication_role = origin`);
    await run(null, sql, [w.main]);
    const before = await record(w);
    for (const to of ['deposit_paid', 'contracted', 'considering']) await assert.rejects(move(w.couple, w, to), FINISHED, name);
    assert.equal(await record(w), before, name);
  }
  const own = await booked('single', 'nothing paid');
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`, [own.main]);
  await db.exec(`SET session_replication_role = origin`);
  await move(own.couple, own, 'contracted');
  assert.equal(await status(own), 'contracted', 'a host who marked it finished themselves can correct it');
});

test('a host still corrects their own mistake, and still cancels before any payment', async () => {
  const marked = await booked('single', 'nothing paid');
  await move(marked.couple, marked, 'deposit_paid');
  const closed = () => id(`SELECT count(*) FROM public.vendor_calendar_blocks b JOIN public.events e ON (b.blocked_at AT TIME ZONE 'Asia/Manila')::date = e.event_date WHERE e.event_id = $1`, [marked.event]);
  assert.equal(await closed(), '1');
  await move(marked.couple, marked, 'considering');
  assert.deepEqual([await status(marked), await closed()], ['considering', '0'], 'a deposit nobody confirmed can be undone, and the date opens');

  const logged = await booked('single', 'payment logged');
  await run(logged.couple, `DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [logged.main]);
  await run(logged.couple, `DELETE FROM public.event_vendors WHERE vendor_id = $1`, [logged.main]);
  assert.equal(await id(`SELECT count(*) FROM public.event_vendors WHERE event_id = $1`, [logged.event]), '0');

  const refused = await booked('single', 'payment logged');
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.event_vendor_payments SET payment_refused_at = now() WHERE vendor_id = $1`, [refused.main]);
  await db.exec(`SET session_replication_role = origin`);
  await move(refused.couple, refused, 'considering');
  assert.equal(await status(refused), 'considering', 'a payment the supplier refused holds nothing');

  const pack = await booked('package', 'nothing paid');
  // A package goes back in its own step (`release_package`), with or without a payment.
  await assert.rejects(run(pack.couple, `UPDATE public.event_vendors SET status = 'considering' WHERE event_vendor_package_id = $1`, [pack.booking]), /booked as part of a package/);
  assert.equal((await run(null, `SELECT public.release_package($1, $2, $3) ->> 'status' AS s`, [pack.couple, pack.event, pack.booking]))[0]!.s, 'released');
  assert.equal(await status(pack), 'considering');

  const forward = await booked('single', 'payment confirmed');
  for (const to of ['deposit_paid', 'contracted', 'deposit_paid']) await move(forward.couple, forward, to);
  assert.equal(await status(forward), 'deposit_paid', 'a step that stays booked is not asked');
});

test('the server, a function the app calls, an admin and the supplier are not asked', async () => {
  const server = await full('single', 'payment confirmed');
  await move(null, server, 'considering');
  assert.equal(await status(server), 'considering');

  const service = await full('single', 'payment confirmed');
  await db.exec('SET ROLE service_role');
  await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [service.main]);
  await as(null);
  assert.equal(await status(service), 'considering');

  const byFunction = await full('single', 'payment confirmed');
  await db.exec(`CREATE FUNCTION public.zz_step(p uuid) RETURNS void LANGUAGE sql SECURITY DEFINER AS $f$ UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = p $f$; GRANT EXECUTE ON FUNCTION public.zz_step(uuid) TO authenticated`);
  await run(byFunction.couple, `SELECT public.zz_step($1)`, [byFunction.main]);
  await db.exec(`DROP FUNCTION public.zz_step(uuid)`);
  assert.equal(await status(byFunction), 'considering');

  // An admin and the supplier's team, each on an event they host themselves so that the row is theirs to write.
  const admin = await full('single', 'payment confirmed');
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin.couple]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal(String((await run(admin.couple, `SELECT public.is_admin() AS a`))[0]!.a), 'true');
  await move(admin.couple, admin, 'considering');
  assert.equal(await status(admin), 'considering');

  const theirs = await full('single', 'payment confirmed');
  await run(null, `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop, owner]);
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [theirs.event, owner]);
  await move(owner, theirs, 'considering');
  assert.equal(await status(theirs), 'considering');
});

test('a line does not leave a package that holds a confirmed payment; the server still takes one out', async () => {
  const w = await full('package', 'payment confirmed');
  const unlink = (uid: string | null, x: World) => run(uid, `UPDATE public.event_vendors SET event_vendor_package_id = NULL WHERE vendor_id = $1 RETURNING vendor_id`, [x.second]);
  const before = await record(w);
  await assert.rejects(unlink(w.couple, w), KEPT);
  await assert.rejects(run(w.couple, `UPDATE public.event_vendors SET event_vendor_package_id = NULL, status = 'considering' WHERE vendor_id = $1`, [w.second]), KEPT);
  assert.equal(await record(w), before);
  // Taking a line out: the server deletes the line's own row.
  await db.exec('SET ROLE service_role');
  const gone = await db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1 AND package_role = 'covered' RETURNING vendor_id`, [w.second]);
  await as(null);
  assert.equal(gone.rows.length, 1);
  assert.equal(await status(w), 'deposit_paid');

  const unpaid = await booked('package', 'nothing paid');
  await assert.rejects(unlink(unpaid.couple, unpaid), /booked as part of a package/, 'before a payment too, a line leaves in the one step');
  assert.equal((await unlink(null, unpaid)).length, 1, 'the server is not asked');
});

test('Switch, and the step that sets the other picks of a category aside, still work on what is not paid', async () => {
  const aside = (w: World, row: string) => run(w.couple, `UPDATE public.event_vendors SET archived_at = now(), archived_by_lock_of = $2 WHERE vendor_id = $1 RETURNING vendor_id`, [row, w.main]);
  const w = await full('single', 'nothing paid');
  // Switch walks the booked one back (finalizeVendor, overrideExisting).
  await run(w.couple, `UPDATE public.event_vendors SET status = 'considering', updated_at = now() WHERE vendor_id = $1 AND event_id = $2`, [w.main, w.event]);
  assert.equal(await status(w), 'considering');
  const paid = await full('single', 'payment confirmed');
  const pick = async (state: string) => id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status) VALUES ($1, 'Another table', 'catering', $2::public.vendor_status) RETURNING vendor_id`, [paid.event, state]);
  for (const state of ['considering', 'shortlisted']) assert.equal((await aside(paid, await pick(state))).length, 1, state);
  // One set aside in the past comes back, and an unpaid booked one may be set aside.
  assert.equal((await run(paid.couple, `UPDATE public.event_vendors SET archived_at = NULL, archived_by_lock_of = NULL WHERE archived_by_lock_of = $1 RETURNING vendor_id`, [paid.main])).length, 2);
  const unpaid = await full('single', 'nothing paid');
  assert.equal((await run(unpaid.couple, `UPDATE public.event_vendors SET archived_at = now() WHERE vendor_id = $1 RETURNING vendor_id`, [unpaid.main])).length, 1);
});

test('a dispute is still settled by Setnayan, both ways, and the booking follows the answer', async () => {
  const admin = await user('admin@stays-booked.test');
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  await db.exec(`SET session_replication_role = origin`);
  for (const [outcome, stays] of [['payment_stands', true], ['not_received', false]] as const) {
    const w = await full('single', 'first payment recorded');
    assert.match(String((await run(owner, `SELECT public.reject_vendor_deposit($1)::text AS r`, [w.main]))[0]!.r), /"ok"/);
    assert.match(String((await run(admin, `SELECT public.settle_vendor_deposit_dispute($1, $2, 'checked')::text AS r`, [w.main, outcome]))[0]!.r), /"ok"/);
    assert.equal(await id(`SELECT deposit_dispute_outcome FROM public.event_vendors WHERE vendor_id = $1`, [w.main]), outcome);
    if (stays) await assert.rejects(move(w.couple, w, 'considering'), KEPT);
    else await move(w.couple, w, 'considering');
    // The team's own step on the booking, through the server.
    await db.exec('SET ROLE service_role');
    await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [w.main]);
    await as(null);
    assert.equal(await status(w), 'considering', outcome);
  }
});

test('deleting the event still takes its bookings with it', async () => {
  const w = await full('package', 'payment confirmed');
  await run(null, `DELETE FROM public.events WHERE event_id = $1`, [w.event]);
  assert.equal(await id(`SELECT count(*) FROM public.event_vendors WHERE event_id = $1`, [w.event]), '0');
});
