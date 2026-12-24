/**
 * A BOOKING A VERIFIED SHOP BRINGS IS FREE, EVERY TIME — specs DECISION_LOG 9 Dec 2026 "BOOKING FEE — ALL NINE
 * RECOMMENDATIONS APPROVED" (7), and 24 Dec 2026: an event made for someone else is free too when a verified shop
 * brings it. Migration 20271393170031. It replaces the 16 Nov limits (12 months for a new client; one free import an
 * event), whose test this file was.
 *
 * What still pays is held here as hard as what is free: an unverified shop · an import made before the shop was
 * verified · a couple Setnayan showed the shop to first · another shop's client · the couple's own invite on an event
 * for someone else. And nothing already decided moves: a frozen ledger row keeps its answer.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite, Transaction } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { BOOKING_FEE_SCHEDULE_VERSION } from '../../lib/booking-fee-gate';

type Q = PGlite | Transaction;
let db: PGlite;
let n = 0;

before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});
beforeEach(async () => {
  // Only the import rules decide: no launch offer, no promotion window, no window.
  await db.query(
    `UPDATE public.platform_settings
        SET launch_offer_enabled = NULL, launch_offer_started_at = NULL,
            launch_offer_closed_at = NULL, launch_offer_pro_ends_at = NULL,
            booking_fee_free_from = NULL, booking_fee_free_until = NULL
      WHERE id = 1`,
  );
});

async function newUser(q: Q, tag: string): Promise<string> {
  const r = await q.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${tag}-${++n}-${Date.now()}@window.test`],
  );
  return r.rows[0]!.id;
}

/** A verified shop, verified ~3 years ago, so every import in these fixtures lands after verification. */
async function newShop(q: Q = db, state: 'verified' | 'unverified' = 'verified', sinceDays = 1000): Promise<string> {
  const owner = await newUser(q, 'shop');
  const r = await q.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility, created_at)
     VALUES ($1, $2, 'Manila', ARRAY['catering']::text[], $3::public.vendor_verification_state,
             CASE WHEN $3::public.vendor_verification_state = 'verified' THEN NOW() - make_interval(days => $4::int) END, 'verified', NOW() - INTERVAL '1000 days')
     RETURNING vendor_profile_id`,
    [owner, `Kusina ${n}`, state, sinceDays],
  );
  return r.rows[0]!.vendor_profile_id;
}

/** An event the couple holds, created at `createdAtSql` (an SQL expression, so a transaction can pin it to NOW()). */
async function newEvent(q: Q, couple: string, createdAtSql: string, forWhom: string | null = 'self'): Promise<string> {
  const r = await q.query<{ event_id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date, created_at)
     VALUES ($2, $1, 'birthday', '2031-02-14', ${createdAtSql}) RETURNING event_id`,
    [`Brought ${++n}`, forWhom],
  );
  const eventId = r.rows[0]!.event_id;
  await q.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, couple]);
  return eventId;
}

/** A booking row for `shop` on the event, by `source`, made at `atSql`. Contracted, so the lock can bill it. */
async function booking(q: Q, eventId: string, shop: string, source: string, atSql: string, totalPhp = 100_000): Promise<string> {
  const r = await q.query<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors
       (event_id, marketplace_vendor_id, category, vendor_name, status, source, total_cost_php, created_at)
     VALUES ($1, $2, 'catering', 'Kusina', 'contracted'::vendor_status, $3, $4, ${atSql}) RETURNING vendor_id`,
    [eventId, shop, source, totalPhp],
  );
  return r.rows[0]!.vendor_id;
}

async function fee(q: Q, shop: string, eventId: string): Promise<string> {
  const r = await q.query<{ a: string }>(`SELECT public.booking_fee_attribution_for($1, $2) AS a`, [shop, eventId]);
  return r.rows[0]!.a;
}

type Open = { status?: string; amount_charged_centavos?: number; attribution?: string; skipped?: string };
async function lock(evId: string): Promise<Open> {
  const r = await db.query<{ r: Open }>(`SELECT public.booking_fee_open_lock_charge($1, $2) AS r`, [
    evId,
    BOOKING_FEE_SCHEDULE_VERSION,
  ]);
  return r.rows[0]!.r;
}

/** The words' question (`lib/booking-fee-disclosure.server.ts`), asked of the same function the bill asks. */
async function wordsSayFree(shop: string, eventId: string): Promise<boolean> {
  const r = await db.query<{ f: boolean }>(`SELECT public.booking_fee_import_is_free($1, $2) AS f`, [shop, eventId]);
  return (await fee(db, shop, eventId)) === 'import' && r.rows[0]!.f;
}

async function expectFree(shop: string, eventId: string, booked: string, why: string) {
  assert.equal(await wordsSayFree(shop, eventId), true, `${why}: the notice does not say free`);
  const r = await lock(booked);
  assert.equal(r.status, 'waived_import', `${why}: billed — ${JSON.stringify(r)}`);
  assert.equal(Number(r.amount_charged_centavos ?? 0), 0, why);
}
async function expectBilled(shop: string, eventId: string, booked: string, why: string) {
  assert.equal(await wordsSayFree(shop, eventId), false, `${why}: the notice says free`);
  const r = await lock(booked);
  assert.equal(r.status, 'pending', `${why}: not billed — ${JSON.stringify(r)}`);
  assert.ok(Number(r.amount_charged_centavos) > 0, why);
}

test('1 · a client the shop brought onto Setnayan books that shop free years later, with no end date; another shop pays', async () => {
  const shop = await newShop();
  const other = await newShop();
  const couple = await newUser(db, 'new-client');
  const first = await newEvent(db, couple, `NOW() - INTERVAL '800 days' - INTERVAL '1 second'`);
  await booking(db, first, shop, 'vendor_invite', `NOW() - INTERVAL '800 days'`);
  const later = await newEvent(db, couple, `NOW() - INTERVAL '2 hours'`);
  const again = await booking(db, later, shop, 'host_marketplace_search', `NOW() - INTERVAL '1 hour'`);
  const notTheirs = await booking(db, later, other, 'host_marketplace_search', `NOW() - INTERVAL '30 minutes'`);
  await expectFree(shop, later, again, 'the shop that brought the client, 800 days on');
  await expectBilled(other, later, notTheirs, 'a shop that did not bring them');
});

test('2 · every verified shop that brings the same event is free — not only the first', async () => {
  const couple = await newUser(db, 'existing');
  await newEvent(db, couple, `NOW() - INTERVAL '300 days'`);
  const eventId = await newEvent(db, couple, `NOW() - INTERVAL '40 days'`);
  for (const [i, source] of ['vendor_invite', 'vendor_locked_qr', 'vendor_shortlist_qr', 'reuse_accept'].entries()) {
    const shop = await newShop();
    const b = await booking(db, eventId, shop, source, `NOW() - INTERVAL '${30 - i} days'`);
    await expectFree(shop, eventId, b, `shop ${i + 1}, by ${source}`);
  }
});

test('3 · whoever the event is for: someone else, a business, a memorial or no answer — free when a verified shop brings it', async () => {
  for (const w of ['self', 'someone', 'business', 'memorial', null]) {
    const shop = await newShop();
    const eventId = await newEvent(db, await newUser(db, 'planner'), `NOW() - INTERVAL '3 days'`, w);
    const b = await booking(db, eventId, shop, 'vendor_locked_qr', `NOW() - INTERVAL '2 days'`);
    await expectFree(shop, eventId, b, `for_whom=${w}`);
  }
});

test('4 · an unverified shop pays, and so does an import made before the shop was verified', async () => {
  const unverified = await newShop(db, 'unverified');
  const e1 = await newEvent(db, await newUser(db, 'a'), `NOW() - INTERVAL '20 days'`);
  await expectBilled(unverified, e1, await booking(db, e1, unverified, 'vendor_invite', `NOW() - INTERVAL '19 days'`), 'unverified');

  const late = await newShop(db, 'verified', 5);
  const couple = await newUser(db, 'b');
  const before5 = await newEvent(db, couple, `NOW() - INTERVAL '20 days'`);
  const b = await booking(db, before5, late, 'vendor_invite', `NOW() - INTERVAL '19 days'`);
  await expectBilled(late, before5, b, 'brought before the shop was verified');
  const next = await newEvent(db, await newUser(db, 'c'), `NOW() - INTERVAL '3 days'`, 'someone');
  await expectFree(late, next, await booking(db, next, late, 'vendor_invite', `NOW() - INTERVAL '2 days'`), 'brought after');
});

test('5 · Setnayan showed the couple the shop first → pays, on that event and when the shop invites them to the next', async () => {
  const shop = await newShop();
  const couple = await newUser(db, 'found-first');
  const eventId = await newEvent(db, couple, `NOW() - INTERVAL '40 days'`);
  await db.query(
    `INSERT INTO public.vendor_profile_views (vendor_profile_id, event_id, source, viewed_at) VALUES ($1, $2, 'search', NOW() - INTERVAL '39 days')`,
    [shop, eventId],
  );
  await expectBilled(shop, eventId, await booking(db, eventId, shop, 'vendor_invite', `NOW() - INTERVAL '38 days'`), 'found first');
  const next = await newEvent(db, couple, `NOW() - INTERVAL '10 days'`);
  await expectBilled(shop, next, await booking(db, next, shop, 'vendor_invite', `NOW() - INTERVAL '9 days'`), 'the repeat');
});

test('6 · the couple\'s own invite that CREATED the shop is not the shop bringing anyone: free on a For-you event only', async () => {
  for (const [w, free] of [['self', true], ['someone', false]] as const) {
    const couple = await newUser(db, 'inviter');
    await newEvent(db, couple, `NOW() - INTERVAL '300 days'`);
    const eventId = await newEvent(db, couple, `NOW() - INTERVAL '30 days'`, w);
    const shop = await newShop(db, 'verified', 5);
    await db.query(`UPDATE public.vendor_profiles SET created_at = NOW() - INTERVAL '10 days' WHERE vendor_profile_id = $1`, [shop]);
    const b = await booking(db, eventId, shop, 'host_manual', `NOW() - INTERVAL '20 days'`);
    await db.query(
      `INSERT INTO public.vendor_invites
         (vendor_id, invited_by_user_id, email, business_name, claim_token, status, sent_at, expires_at, claimed_vendor_profile_id, claimed_at)
       VALUES ($1, $2, $3, 'Tita Baby', $4, 'claimed', NOW() - INTERVAL '20 days', NOW() + INTERVAL '70 days', $5, NOW())`,
      [b, couple, `tita-${++n}@window.test`, `tok-${n}-xxxxxxxxxxxxxxxxxxxxxxxx`, shop],
    );
    assert.equal(await fee(db, shop, eventId), 'import');
    if (free) await expectFree(shop, eventId, b, 'For you');
    else await expectBilled(shop, eventId, b, 'for someone else');
  }
});

test('7 · nothing already decided moves: a booking frozen as sourced still bills, and an amended free booking stays free', async () => {
  const shop = await newShop();
  const eventId = await newEvent(db, await newUser(db, 'frozen'), `NOW() - INTERVAL '20 days'`);
  const b = await booking(db, eventId, shop, 'host_manual', `NOW() - INTERVAL '19 days'`);
  assert.equal((await lock(b)).status, 'pending', 'precondition: nobody brought it, so it bills');
  await db.query(`UPDATE public.event_vendors SET source = 'vendor_invite' WHERE vendor_id = $1`, [b]);
  assert.equal((await lock(b)).status, 'pending', 'the frozen answer was re-derived');

  const free = await newShop();
  const e2 = await newEvent(db, await newUser(db, 'amended'), `NOW() - INTERVAL '20 days'`, 'someone');
  const b2 = await booking(db, e2, free, 'vendor_invite', `NOW() - INTERVAL '19 days'`);
  await expectFree(free, e2, b2, 'before the amendment');
  await db.query(`UPDATE public.event_vendors SET total_cost_php = 150000 WHERE vendor_id = $1`, [b2]);
  const rd = await db.query<{ r: { action: string } }>(`SELECT public.booking_fee_rederive_lock_fee($1) AS r`, [b2]);
  assert.equal(rd.rows[0]!.r.action, 'import_noop', 'an amended free booking was billed');
});

test('8 · only the server can ask: the two new functions are closed to browsers', async () => {
  for (const f of ['booking_fee_import_is_free(uuid,uuid)', 'booking_fee_shop_brought_the_account(uuid,uuid)']) {
    for (const role of ['anon', 'authenticated']) {
      const r = await db.query<{ p: boolean }>(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS p`, [role, `public.${f}`]);
      assert.equal(r.rows[0]!.p, false, `${role} can run ${f}`);
    }
  }
});
