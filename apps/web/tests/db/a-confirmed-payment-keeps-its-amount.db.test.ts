/**
 * A CONFIRMED PAYMENT KEEPS ITS AMOUNT (walk, 24 Dec 2026). As the couple, straight through the API, a payment the
 * supplier had confirmed at 7,000 became a confirmed 30,000, and could be deleted. The app refuses both; now the
 * database does too, and everything the app does with a payment still passes.
 *
 * Every write runs through a real session under RLS. Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const MIGRATION_FILE = '20271394105517_a_confirmed_payment_keeps_its_amount.sql';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

let seq = 0;
const uniq = () => `keep-${++seq}`;

async function newUser(): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@test.local`],
  );
  return r.rows[0]!.id;
}

type Booking = { eventId: string; eventVendorId: string; supplier: string; couple: string };

/** A booked supplier and a couple. The deposit is NOT recorded yet. */
async function newBooking(): Promise<Booking> {
  const supplier = await newUser();
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Ledger Studio', 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified')
     RETURNING vendor_profile_id`,
    [supplier],
  );
  const couple = await newUser();
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date)
     VALUES ('A celebration', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60) RETURNING event_id`,
  );
  const eventId = e.rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`,
    [eventId, couple],
  );
  const ev = await db.query<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1,'photographer','Ledger Studio','contracted',$2) RETURNING vendor_id`,
    [eventId, v.rows[0]!.vendor_profile_id],
  );
  return { eventId, eventVendorId: ev.rows[0]!.vendor_id, supplier, couple };
}

/**
 * Run `fn` as a signed-in user under the real `authenticated` role — RLS and
 * the guards both apply. Commits on success; returns the error text on failure.
 */
async function as<T>(uid: string, fn: () => Promise<T>): Promise<{ value?: T; error?: string }> {
  await setAuthUid(db, uid);
  await db.exec(`BEGIN`);
  try {
    await db.exec(`SET LOCAL ROLE authenticated`);
    const value = await fn();
    await db.exec(`COMMIT`);
    return { value };
  } catch (e) {
    await db.exec(`ROLLBACK`);
    return { error: (e as Error).message };
  } finally {
    await setAuthUid(db, null);
  }
}

async function logPayment(b: Booking, amount = 7000): Promise<string> {
  const r = await as(b.couple, async () =>
    (await db.query<{ payment_id: string }>(
      `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1,$2,$3) RETURNING payment_id`,
      [b.eventId, b.eventVendorId, amount],
    )).rows[0]!.payment_id,
  );
  assert.equal(r.error, undefined);
  return r.value!;
}
const confirm = (b: Booking, id: string) =>
  as(b.supplier, () => db.query(`SELECT public.confirm_vendor_payment($1)`, [id]));
const amountOf = async (id: string) =>
  (await db.query<{ amount_php: string }>(`SELECT amount_php FROM public.event_vendor_payments WHERE payment_id = $1`, [id])).rows.map((r) => Number(r.amount_php));

test('the migration applied on top of the full corpus (not skipped)', () => {
  assert.ok(!replay.skipped.some((s) => s.file === MIGRATION_FILE), JSON.stringify(replay.skipped));
});

test('once the supplier confirms it, the couple can neither change what was paid nor remove it', async () => {
  const b = await newBooking();
  const other = await newBooking();
  const id = await logPayment(b);
  assert.equal((await confirm(b, id)).error, undefined);
  for (const set of ['amount_php = 30000', "paid_at = DATE '2020-01-01'", `vendor_id = '${other.eventVendorId}'`]) {
    const r = await as(b.couple, () => db.query(`UPDATE public.event_vendor_payments SET ${set} WHERE payment_id = $1`, [id]));
    assert.match(r.error ?? '', /supplier confirmed cannot be changed/, set);
  }
  const gone = await as(b.couple, () => db.query(`DELETE FROM public.event_vendor_payments WHERE payment_id = $1`, [id]));
  assert.match(gone.error ?? '', /supplier confirmed cannot be deleted/);
  assert.deepEqual(await amountOf(id), [7000]);
});

test('before that, a wrong payment is still corrected and removed by the couple', async () => {
  const b = await newBooking();
  const id = await logPayment(b);
  const fix = await as(b.couple, () => db.query(`UPDATE public.event_vendor_payments SET amount_php = 5000 WHERE payment_id = $1`, [id]));
  assert.equal(fix.error, undefined);
  assert.deepEqual(await amountOf(id), [5000]);
  const gone = await as(b.couple, () => db.query(`DELETE FROM public.event_vendor_payments WHERE payment_id = $1`, [id]));
  assert.equal(gone.error, undefined);
  assert.deepEqual(await amountOf(id), []);
});

test('its receipt, reference and instalment may still be filled in, and an event removed takes it along', async () => {
  const b = await newBooking();
  const id = await logPayment(b);
  assert.equal((await confirm(b, id)).error, undefined);
  const more = await as(b.couple, () =>
    db.query(`UPDATE public.event_vendor_payments SET reference = 'REF 1', schedule_instance_seq = 0 WHERE payment_id = $1`, [id]),
  );
  assert.equal(more.error, undefined);
  // The table's owner (a cascade, the server) is not a session: it is not stopped.
  await db.query(`DELETE FROM public.event_vendor_payments WHERE payment_id = $1`, [id]);
  assert.deepEqual(await amountOf(id), []);
});
