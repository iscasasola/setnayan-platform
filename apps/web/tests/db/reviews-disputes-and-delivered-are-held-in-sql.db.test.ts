/**
 * REVIEWS, DISPUTES AND 'DELIVERED' ARE HELD IN SQL — migration 20271384371144 (security register 11 Dec 2026: H8, H9, H11).
 *
 * Every write runs as a REAL `authenticated` session (SET ROLE + JWT sub), never the replay's superuser, and every
 * refusal is checked by the stored value as well as by the error. Each rule also has its shipped path proven open.
 *
 *   H8  · a supplier writes only its reply to a review; the review's author cannot move it to another shop or event.
 *   H9  · a browser-inserted dispute lands open and uncounted, and must name the caller's own order with that shop.
 *   H11 · a couple marks a booking with a shop 'delivered' only once the supplier took part, and a host review needs
 *         the supplier's part before the event date alone completes the booking.
 *
 * Run: pnpm --filter @setnayan/web exec tsx --test tests/db/reviews-disputes-and-delivered-are-held-in-sql.db.test.ts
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
const uniq = () => `rd-${++seq}`;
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

// ── H8 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function reviewWorld() {
  const supplier = await newUser();
  const couple = await newUser();
  const shop = await newShop(supplier);
  const otherShop = await newShop(await newUser());
  const eventId = await newEvent(couple);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, linked_vendor_profile_id, marketplace_vendor_id)
     VALUES ($1, 'florist', 'Bloom', 'delivered', $2, $2)`,
    [eventId, shop],
  );
  const review = (await one<{ review_id: string }>(REVIEW.replace('$1, $2, $3, 5', '$1, $2, $3, 2'), [shop, eventId, couple])).review_id;
  return { supplier, couple, shop, otherShop, review };
}
const reviewRow = (id: string) =>
  one<{ rating_overall: number; body: string; voided_by_fraud: boolean; vendor_reply: string | null; vendor_profile_id: string }>(
    `SELECT rating_overall, body, voided_by_fraud, vendor_reply, vendor_profile_id FROM public.vendor_reviews WHERE review_id = $1`,
    [id],
  );

test('H8 · a supplier cannot change its review’s stars, words or fraud mark', async () => {
  const w = await reviewWorld();
  for (const set of [`rating_overall = 5`, `body = 'Best supplier ever.'`, `voided_by_fraud = TRUE`]) {
    const err = await attempt(w.supplier, () => db.query(`UPDATE public.vendor_reviews SET ${set} WHERE review_id = $1`, [w.review]));
    assert.match(String(err), /writes only its reply/, `the supplier's "${set}" was not refused`);
  }
  const r = await reviewRow(w.review);
  assert.equal(r.rating_overall, 2);
  assert.equal(r.body, 'Lovely.');
  assert.equal(r.voided_by_fraud, false);
});

test('H8 · the supplier still replies (submitVendorReply)', async () => {
  const w = await reviewWorld();
  const res = await as(w.supplier, () =>
    db.query(`UPDATE public.vendor_reviews SET vendor_reply = 'Thank you!' WHERE review_id = $1`, [w.review]),
  );
  assert.equal(res.affectedRows, 1, 'the supplier’s reply matched no row — the refusals above would prove nothing');
  assert.equal((await reviewRow(w.review)).vendor_reply, 'Thank you!');
});

test('H8 · the author edits the words, but cannot move the review to another shop', async () => {
  const w = await reviewWorld();
  const err = await attempt(w.couple, () =>
    db.query(`UPDATE public.vendor_reviews SET vendor_profile_id = $2 WHERE review_id = $1`, [w.review, w.otherShop]),
  );
  assert.match(String(err), /keeps its shop/);
  assert.equal((await reviewRow(w.review)).vendor_profile_id, w.shop);
  const ok = await as(w.couple, () => db.query(`UPDATE public.vendor_reviews SET body = 'Even better.' WHERE review_id = $1`, [w.review]));
  assert.equal(ok.affectedRows, 1);
  assert.equal((await reviewRow(w.review)).body, 'Even better.');
});

// ── H9 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function disputeWorld() {
  const couple = await newUser();
  const shop = await newShop(await newUser());
  const strangerShop = await newShop(await newUser());
  const eventId = await newEvent(couple);
  const orderId = (
    await one<{ o: string }>(
      `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, vendor_profile_id)
       VALUES ($1, $2, 'Flowers', 1000, $3, $4) RETURNING order_id AS o`,
      [couple, eventId, `REF${uniq().replace('-', '')}`, shop],
    )
  ).o;
  return { couple, shop, strangerShop, orderId };
}
const DISPUTE = `INSERT INTO public.vendor_disputes
   (vendor_profile_id, order_id, opened_by_user_id, category, description, status, counts_toward_demotion)
 VALUES ($1, $2, $3, 'no_show', 'They did not come.', 'resolved_for_couple', TRUE)`;
const disputesFor = async (shop: string) =>
  (
    await db.query<{ status: string; counts_toward_demotion: boolean }>(
      `SELECT status, counts_toward_demotion FROM public.vendor_disputes WHERE vendor_profile_id = $1`,
      [shop],
    )
  ).rows;

test('H9 · a dispute against a shop the caller has no order with is refused', async () => {
  const w = await disputeWorld();
  const err = await attempt(w.couple, () => db.query(DISPUTE, [w.strangerShop, w.orderId, w.couple]));
  assert.match(String(err), /your own orders with this supplier/);
  assert.equal((await disputesFor(w.strangerShop)).length, 0);
});

test('H9 · the caller’s own dispute lands open and uncounted, whatever it asked for', async () => {
  const w = await disputeWorld();
  await as(w.couple, () => db.query(DISPUTE, [w.shop, w.orderId, w.couple]));
  assert.deepEqual(await disputesFor(w.shop), [{ status: 'open', counts_toward_demotion: false }]);
});

test('H9 · the service role (every app writer) still files a counted dispute', async () => {
  const w = await disputeWorld();
  await db.exec(`SET ROLE service_role`);
  try {
    await db.query(DISPUTE.replace(`'resolved_for_couple', TRUE`, `'open', TRUE`), [w.shop, w.orderId, w.couple]);
  } finally {
    await reset();
  }
  assert.deepEqual(await disputesFor(w.shop), [{ status: 'open', counts_toward_demotion: true }]);
});

// ── H11 ────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function bookingWorld(opts: { contactEmail?: string } = {}) {
  const couple = await newUser();
  const supplier = await newUser();
  const shop = await newShop(supplier, opts.contactEmail ?? null);
  const eventId = await newEvent(couple); // the event date is long past: the 30-day branch is open
  const row = await as(couple, () =>
    db.query<{ vendor_id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, linked_vendor_profile_id)
       VALUES ($1, 'florist', 'Bloom', 'contracted', $2, $2) RETURNING vendor_id`,
      [eventId, shop],
    ),
  );
  return { couple, supplier, shop, eventId, vendorId: row.rows[0]!.vendor_id };
}
const statusOf = async (vendorId: string) =>
  (await one<{ s: string }>(`SELECT status::text AS s FROM public.event_vendors WHERE vendor_id = $1`, [vendorId])).s;

test('H11 · a couple cannot mark a shop’s booking delivered before the supplier took part', async () => {
  const b = await bookingWorld();
  const err = await attempt(b.couple, () =>
    db.query(`UPDATE public.event_vendors SET status = 'delivered' WHERE vendor_id = $1`, [b.vendorId]),
  );
  assert.match(String(err), /once the supplier has taken part/);
  assert.equal(await statusOf(b.vendorId), 'contracted');
});

test('H11 · the event date alone no longer lets a couple review a shop that never took part', async () => {
  const b = await bookingWorld();
  const err = await attempt(b.couple, () => db.query(REVIEW, [b.shop, b.eventId, b.couple]));
  assert.match(String(err), /row-level security/);
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.vendor_reviews WHERE vendor_profile_id = $1`, [b.shop])).n, 0);
});

test('H11 · once the supplier said yes, the couple marks it delivered and reviews it (booked through Setnayan)', async () => {
  const b = await bookingWorld();
  // The supplier's yes is written by vendor_agree_to_lock (definer) — set here as the owner, as that function does.
  await db.query(`UPDATE public.event_vendors SET lock_agreed_at = NOW() WHERE vendor_id = $1`, [b.vendorId]);
  const up = await as(b.couple, () => db.query(`UPDATE public.event_vendors SET status = 'delivered' WHERE vendor_id = $1`, [b.vendorId]));
  assert.equal(up.affectedRows, 1);
  const r = await as(b.couple, () => db.query<{ booked_through_setnayan: boolean }>(REVIEW, [b.shop, b.eventId, b.couple]));
  assert.equal(r.rows[0]!.booked_through_setnayan, true);
});

test('H11 · a handover from the shop lets the couple mark it delivered (acknowledgeHandover’s follow-up)', async () => {
  const b = await bookingWorld();
  await db.query(
    `INSERT INTO public.booking_handovers (event_vendor_id, event_id, vendor_profile_id, kind, payload) VALUES ($1, $2, $3, 'signoff', 'All done')`,
    [b.vendorId, b.eventId, b.shop],
  );
  const up = await as(b.couple, () => db.query(`UPDATE public.event_vendors SET status = 'delivered' WHERE vendor_id = $1`, [b.vendorId]));
  assert.equal(up.affectedRows, 1);
  assert.equal(await statusOf(b.vendorId), 'delivered');
});

test('H11 · a hand-typed row cannot lend its "delivered" to a shop row on the same event', async () => {
  const email = `${uniq()}@shop.test`;
  const b = await bookingWorld({ contactEmail: email });
  await as(b.couple, () =>
    db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, contact_email) VALUES ($1, 'florist', 'Bloom (typed)', 'delivered', $2)`,
      [b.eventId, email],
    ),
  );
  const err = await attempt(b.couple, () => db.query(REVIEW, [b.shop, b.eventId, b.couple]));
  assert.match(String(err), /row-level security/);
});

test('H11 · a booking typed by hand (no shop row) still reviews by email, and is not marked booked', async () => {
  const email = `${uniq()}@shop.test`;
  const couple = await newUser();
  const shop = await newShop(await newUser(), email);
  const eventId = await newEvent(couple);
  await as(couple, () =>
    db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, contact_email) VALUES ($1, 'florist', 'Bloom (typed)', 'delivered', $2)`,
      [eventId, email],
    ),
  );
  const r = await as(couple, () => db.query<{ booked_through_setnayan: boolean }>(REVIEW, [shop, eventId, couple]));
  assert.equal(r.rows[0]!.booked_through_setnayan, false);
});
