/**
 * A review's "Verified" mark needs a booking. Every review here is written by the hosts' own signed-in session.
 *
 * Run: pnpm --filter @setnayan/web exec tsx --test tests/db/a-verified-mark-needs-a-booking.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function setClaimRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await setClaimRole(null).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await setClaimRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
async function attempt(uid: string, fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await as(uid, fn);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;

let seq = 0;
const uniq = () => `vm-${++seq}`;
async function newUser(): Promise<string> {
  return (
    await one<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [`${uniq()}@test.local`],
    )
  ).id;
}
async function newShop(owner: string, contactEmail: string | null = null): Promise<string> {
  return (
    await one<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, contact_email, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['florist']::text[], 'verified', NOW(), $3, 'verified') RETURNING vendor_profile_id AS v`,
      [owner, `Shop ${uniq()}`, contactEmail],
    )
  ).v;
}
async function newEvent(couple: string, eventDate = '2020-01-15'): Promise<string> {
  const e = (
    await one<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('A party', 'birthday', $1::date) RETURNING event_id AS e`,
      [eventDate],
    )
  ).e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [e, couple]);
  return e;
}
const REVIEW = `INSERT INTO public.vendor_reviews
   (vendor_profile_id, event_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body)
 VALUES ($1, $2, $3, 5, 5, 5, 5, 5, 'Lovely.') RETURNING review_id, booked_through_setnayan`;


type Mark = { booked: boolean; via: boolean } | 'refused';
/** One event 40 days ago with one row for one shop; what the page is told, and what the hosts' review is stamped. */
async function review(status: string, { agreed = false, source = null as string | null, quote = false } = {}): Promise<{ told: boolean; mark: Mark; id?: string; event: string; shop: string }> {
  const day = (await one<{ d: string }>(`SELECT ((now() AT TIME ZONE 'Asia/Manila')::date - 40)::text AS d`)).d;
  const couple = await newUser();
  const shop = await newShop(await newUser());
  const event = await newEvent(couple, day);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, linked_vendor_profile_id, marketplace_vendor_id, lock_agreed_at, source)
     VALUES ($1, 'florist', 'Bloom', $2::public.vendor_status, $3, $3, CASE WHEN $4 THEN now() END, $5)`,
    [event, status, shop, agreed, source],
  );
  if (quote) {
    await db.query(
      `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, status, title, total_centavos, valid_until) VALUES ($1, $2, 'accepted', 'Quote', 1000, now() + interval '9 days')`,
      [event, shop],
    );
  }
  const told = await as(couple, async () => (await one<{ v: boolean }>(`SELECT public.review_is_booked_through_setnayan($1, $2) AS v`, [event, shop])).v);
  const err = await attempt(couple, () => db.query(REVIEW, [shop, event, couple]));
  if (err) {
    assert.match(err, /row-level security/);
    return { told, mark: 'refused', event, shop };
  }
  const r = await one<{ id: string; booked: boolean; via: boolean }>(`SELECT review_id AS id, booked_through_setnayan AS booked, via_vendor_import AS via FROM public.vendor_reviews WHERE event_id = $1`, [event]);
  return { told, mark: { booked: r.booked, via: r.via }, id: r.id, event, shop };
}

test('a shop that is only on the list cannot be reviewed at all', async () => {
  for (const s of ['considering', 'shortlisted']) assert.deepEqual((await review(s)).mark, 'refused', s);
});

test('a review without a booking carries neither mark: a booking taken back, an invite, an accepted quote', async () => {
  for (const s of ['considering', 'shortlisted'])
    for (const how of [{ agreed: true }, { source: 'vendor_invite' }, { quote: true }]) {
      const r = await review(s, how);
      assert.deepEqual(r.mark, { booked: false, via: false }, `${s} ${JSON.stringify(how)}`);
      assert.equal(r.told, false, 'the review page is told the same');
    }
});

test('a booking gives the mark, and the shop’s own invite gives its own', async () => {
  for (const s of ['contracted', 'deposit_paid', 'delivered', 'complete']) {
    const own = await review(s, { agreed: true });
    assert.deepEqual(own.mark, { booked: true, via: false }, s);
    assert.equal(own.told, true);
    assert.deepEqual((await review(s, { source: 'vendor_invite' })).mark, { booked: true, via: true }, s);
  }
});

test('a review keeps its mark when the event is deleted', async () => {
  const r = await review('complete');
  await db.query(`DELETE FROM public.event_vendors WHERE event_id = $1`, [r.event]);
  await db.query(`DELETE FROM public.events WHERE event_id = $1`, [r.event]);
  assert.equal((await one<{ b: boolean }>(`SELECT booked_through_setnayan AS b FROM public.vendor_reviews WHERE review_id = $1`, [r.id])).b, true);
});
