/**
 * AN ENDED BOOKING STAYS ENDED WHEN A PAYMENT IS LOGGED.
 *
 * A supplier the hosts added by hand and who joined since is booked by a logged payment (owner, 2026-10-20). Once that booking
 * ended (both sides agreed, Setnayan ended it, or a new date released it), its payments stay on record and one more books nothing.
 * Every ending here is the real one: the hosts, the shop and the admin press the functions the app calls.
 *
 * Run (from apps/web): tsx --test tests/db/an-ended-booking-stays-ended-when-a-payment-is-logged.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

const v = async <T = string>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v as T;
async function as<T>(uid: string, role: 'authenticated' | 'service_role', fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  if (role === 'authenticated') await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
let n = 0;
const person = () => v(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`stays-${++n}-${Date.now()}@t.local`]);

/** A venue the hosts typed, whose owner joined from the link, was approved by the hosts, and confirmed a first payment of ₱10,000. */
async function joined() {
  const host = await person();
  const owner = await person();
  const shop = await v(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Lake House','Manila',ARRAY['reception_venue']::text[],'verified',now(),'verified') RETURNING vendor_profile_id AS v`,
    [owner],
  );
  const event = await v(`INSERT INTO public.events (for_whom, display_name, event_type, event_date, event_date_precision) VALUES ('someone','A celebration','birthday','2030-06-01','day') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, host]);
  const card = await v(`INSERT INTO public.event_manual_vendors (event_id, business_name) VALUES ($1,'Lake House') RETURNING manual_vendor_id AS v`, [event]);
  const line = await v(`INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source) VALUES ($1,'venue','Lake House',$2,'considering','host_manual') RETURNING vendor_id AS v`, [event, card]);
  const token = `stays-${n}-${Date.now()}`;
  await db.query(
    `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, business_name, service_category, claim_token, status, source, expires_at, claimed_at, claimed_by_user_id, claimed_vendor_profile_id)
     VALUES ($1,$2,'Lake House','venue',$3,'claimed','auto_share_link',now() + interval '90 days',now(),$4,$5)`,
    [line, host, token, owner, shop],
  );
  const ask = await as(owner, 'service_role', () => v(`SELECT public.claim_ask_for_access($1,$2,$3) AS v`, [line, shop, owner]));
  const yes = await as(host, 'service_role', () => v<{ granted: boolean; booked: boolean }>(`SELECT public.answer_claim_access_request($1,$2,true,'{}'::jsonb) AS v`, [ask, host]));
  assert.deepEqual([yes.granted, yes.booked], [true, true], 'fixture: approved and booked');
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1,$2,10000,CURRENT_DATE,now())`, [event, line]);
  return { host, owner, shop, event, line };
}
type J = Awaited<ReturnType<typeof joined>>;
type R = { result?: string; ask_id?: string; ok?: boolean; request_id?: string };
const status = (b: J) => v(`SELECT status::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [b.line]);
const logs = (b: J) => as(b.host, 'authenticated', () => v(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1,$2,5000) RETURNING payment_id AS v`, [b.event, b.line]));
const asks = async (b: J) => (await as(b.host, 'authenticated', () => v<R>(`SELECT public.booking_end_ask($1,'We chose another place') AS v`, [b.line]))).ask_id!;
const newDate = (b: J) => as(b.host, 'authenticated', () => v<R>(`SELECT public.ask_event_date_change($1,'2030-07-06'::date,'day',ARRAY[$2]::uuid[]) AS v`, [b.event, b.line]));

const ENDS: Record<string, (b: J) => Promise<unknown>> = {
  'both sides agreed': async (b) => {
    const a = await asks(b);
    return as(b.owner, 'authenticated', () => v<R>(`SELECT public.booking_end_answer($1,true,null) AS v`, [a]));
  },
  'Setnayan ended it': async (b) => {
    const a = await asks(b);
    await as(b.owner, 'authenticated', () => v<R>(`SELECT public.booking_end_answer($1,false,'We kept the day for them') AS v`, [a]));
    const admin = await person();
    await db.query(`UPDATE public.users SET account_type = 'admin', is_internal = true WHERE user_id = $1`, [admin]);
    return as(admin, 'authenticated', () => v<R>(`SELECT public.booking_end_decide($1,true,'They will not use the place') AS v`, [a]));
  },
  'a new date, and the shop let go': async (b) => {
    await newDate(b);
    return as(b.owner, 'authenticated', () => v<R>(`SELECT public.answer_event_date_change($1,'unlocked') AS v`, [b.line]));
  },
  'a new date, and the hosts let go': async (b) => {
    await newDate(b);
    const request = await v(`UPDATE public.event_date_change_answers SET due_at = now() - interval '1 minute' WHERE event_vendor_id = $1 RETURNING request_id AS v`, [b.line]);
    return as(b.host, 'authenticated', () => v<R>(`SELECT public.settle_event_date_change($1,'drop',$2) AS v`, [request, b.line]));
  },
};

for (const [how, end] of Object.entries(ENDS))
  test(`${how}: a payment logged, edited or taken back after that leaves it ended; a real booking stands`, async () => {
    const b = await joined();
    assert.equal(await status(b), 'contracted');
    const said = await end(b);
    assert.equal(await status(b), 'considering', `fixture: it ended (${JSON.stringify(said)})`);

    const payment = await logs(b);
    assert.equal(await status(b), 'considering', 'one more payment booked it again');
    await as(b.host, 'authenticated', () => db.query(`UPDATE public.event_vendor_payments SET amount_php = 6000 WHERE payment_id = $1`, [payment]));
    await db.query(`UPDATE public.event_vendor_payments SET payment_refused_at = now() WHERE payment_id = $1`, [payment]);
    await db.query(`UPDATE public.event_vendor_payments SET payment_refused_at = NULL WHERE payment_id = $1`, [payment]);
    assert.equal(await status(b), 'considering', 'an edit, or a "Not received" that was taken back, booked it again');
    await as(b.host, 'authenticated', () => db.query(`DELETE FROM public.event_vendor_payments WHERE payment_id = $1`, [payment]));
    assert.equal(await status(b), 'considering');
    assert.equal(await v<number>(`SELECT count(*)::int AS v FROM public.event_vendor_payments WHERE vendor_id = $1 AND vendor_confirmed_at IS NOT NULL`, [b.line]), 1, 'what was paid stays on record');

    // Booked again, asked by the hosts and agreed by the shop: that stands, and a payment after it changes nothing.
    await as(b.host, 'authenticated', () => db.query(`UPDATE public.event_vendors SET lock_request_state = 'pending', lock_requested_at = now() WHERE vendor_id = $1`, [b.line]));
    await as(b.owner, 'authenticated', () => v(`SELECT public.vendor_agree_to_lock($1) AS v`, [b.line]));
    assert.equal(await status(b), 'contracted', 'a real yes books it again');
    await logs(b);
    assert.equal(await status(b), 'contracted');
  });

test('an ask that ended nothing leaves the rule as it was', async () => {
  const b = await joined();
  const a = await asks(b);
  await as(b.owner, 'authenticated', () => v<R>(`SELECT public.booking_end_answer($1,false,'We kept the day for them') AS v`, [a]));
  await db.query(`UPDATE public.booking_end_asks SET state = 'stands', decision_reason = 'It stands', closed_at = now() WHERE ask_id = $1`, [a]);
  await db.query(`UPDATE public.event_vendors SET status = 'shortlisted' WHERE vendor_id = $1`, [b.line]);
  await logs(b);
  assert.equal(await status(b), 'contracted');
});
