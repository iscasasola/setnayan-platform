/**
 * 🧭 THE COORDINATOR'S SEAT FOLLOWS THE CARD THE COUPLE BOOKED (owner 30 Nov 2026, "Yes, seat follows card").
 * Migration `the_seat_follows_the_booked_card`, measured against a replay of every migration.
 *
 * The prod case (walkthrough 4, 30 Nov): a LIGHTS shop (services = lights only) made a `day_of_coordinator` card, the
 * couple booked it, and no seat opened — every check asked only the shop's own list.
 *   1 · `booking_is_a_coordinators`: a lights-only shop's booked coordinator CARD is a coordinator's booking; the same
 *       shop's lights card is not; a shop that LISTS coordinator still is; another shop's card does not count; no shop
 *       = the row's own category;
 *   2 · the booked-coordinator checks follow it: `is_booked_coordinator_for` is TRUE for that shop's owner and their
 *       seat is not capped to "see and propose" (`supplier_proposes_only_for` FALSE); a lights-card booking is still a
 *       supplier who proposes;
 *   3 · the guarded backfill opens the seat (accepted, the ruled grant, stamped with the booking, a notice) for the
 *       coordinator-card booking and NOT for the lights-card booking; un-booking closes it (reason booking_cancelled);
 *       while `coordinator_consent_money` is active it opens a seat ONLY where the hosts recorded a live consent for
 *       that shop ("Consent when booking", owner 30 Nov 2026); it never touches a host, never re-opens a seat a host
 *       removed, and a second run writes nothing.
 * Every case asserts a VALUE, never only a row count.
 *
 * 🛡 SABOTAGE (each turns this file red; tried 30 Nov 2026): drop the `vs.category` line from booking_is_a_coordinators
 *    → 1, 2, 3, 3b red · drop the `vs.vendor_profile_id = ev.marketplace_vendor_id` guard → 1 red (another shop's card) ·
 *    put `services_make_a_coordinator(b.services)` back in supplier_proposes_only_for → 2 red · drop the consent
 *    gate's `NOT v_gated OR` consent clause from the backfill → 3b red. (Dropping only the `NOT EXISTS … event_moderators` guard stays green:
 *    UNIQUE (event_id, user_id) with ON CONFLICT DO NOTHING still keeps a removed seat removed — two locks, measured.)
 */
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let n = 0;

const MIGRATIONS = join(process.cwd(), '..', '..', 'supabase', 'migrations');
const FILE = readdirSync(MIGRATIONS).find((f) => f.endsWith('_the_seat_follows_the_booked_card.sql'));
/** Exactly the migration's backfill block — re-run here, so the test proves the shipped SQL, not a copy. */
const BACKFILL = (() => {
  assert.ok(FILE, 'the migration is gone');
  const src = readFileSync(join(MIGRATIONS, FILE!), 'utf8');
  const a = src.indexOf('-- ▼ BACKFILL');
  const b = src.indexOf('-- ▲ BACKFILL');
  assert.ok(a > 0 && b > a, 'the backfill markers are gone');
  return src.slice(a, b);
})();

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await setAuthUid(db, null);
  await db?.close();
});
beforeEach(async () => {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null);
  await gate('inactive');
});

async function gate(status: 'active' | 'inactive') {
  await db.query(`UPDATE public.data_privacy_controls SET status = $1 WHERE control_key = 'coordinator_consent_money'`, [status]);
}
async function newUser(tag: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer'::text)) RETURNING id`,
    [`${tag}-${++n}@seat-follows-card.test`],
  );
  return r.rows[0]!.id;
}
async function shop(owner: string, services: string[]): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', $3::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS id`,
    [owner, `Shop ${n}`, services],
  );
  return r.rows[0]!.id;
}
/** A saved card (a draft — the publish checks are not what this file tests; the booked link is the same). */
async function card(shopId: string, category: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key)
     VALUES ($1, $2, 1000, FALSE, 'vendor-media/seat-follows-card/cover.jpg') RETURNING vendor_service_id AS id`,
    [shopId, category],
  );
  return r.rows[0]!.id;
}
async function world() {
  const host = await newUser('host');
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
     VALUES ('Santos wedding', 'birthday', '2027-06-06'::date, 'day', 'NCR') RETURNING event_id`,
  );
  const eventId = e.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, host]);
  return { eventId, host };
}
async function booking(eventId: string, shopId: string | null, serviceId: string | null, category = 'planner_coordinator', status = 'contracted'): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id)
     VALUES ($1, $2, 'Liwanag', $3, $4, $5) RETURNING vendor_id AS id`,
    [eventId, category, status, shopId, serviceId],
  );
  return r.rows[0]!.id;
}
const isCoordinators = async (ev: string) =>
  (await db.query<{ v: boolean }>(`SELECT public.booking_is_a_coordinators($1) AS v`, [ev])).rows[0]!.v;
const seatOf = async (eventId: string, uid: string) =>
  (await db.query<{ accepted: boolean; removed: boolean; reason: string | null; opened_by: string | null; role: string; areas: Record<string, string | null> }>(
    `SELECT accepted_at IS NOT NULL AS accepted, removed_at IS NOT NULL AS removed, removal_reason AS reason,
            opened_by_event_vendor_id::text AS opened_by, role_subtype AS role, permissions_json -> 'areas' AS areas
       FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`,
    [eventId, uid],
  )).rows[0] ?? null;
const noticesFor = async (eventId: string, uid: string) =>
  (await db.query<{ title: string; url: string }>(
    `SELECT title, related_url AS url FROM public.notifications WHERE event_id = $1 AND user_id = $2 AND type = 'coordinator_invited'`,
    [eventId, uid],
  )).rows;

/** A lights-only shop with one coordinator card and one lights card — the prod case. */
async function lightsShop() {
  const owner = await newUser('liwanag');
  const s = await shop(owner, ['lights_and_sound', 'lights_sound']);
  const coordinatorCard = await card(s, 'day_of_coordinator');
  const lightsCard = await card(s, 'lights_and_sound');
  return { owner, shop: s, coordinatorCard, lightsCard };
}

test('1 · a booking is a coordinator’s by the shop’s list OR by the card booked — only a card of that shop', async () => {
  // One shop is picked once per event (event_vendors_unique_marketplace_pick_per_event), so each case has its own event.
  const on = async () => (await world()).eventId;
  const l = await lightsShop();
  assert.equal(await isCoordinators(await booking(await on(), l.shop, l.coordinatorCard)), true, 'the booked day_of_coordinator card');
  assert.equal(await isCoordinators(await booking(await on(), l.shop, l.lightsCard, 'lights_and_sound')), false, 'the same shop’s lights card');
  assert.equal(await isCoordinators(await booking(await on(), l.shop, null)), false, 'no card: the shop’s list decides, never the couple’s category');

  const planner = await shop(await newUser('planner'), ['wedding_coordination']);
  assert.equal(await isCoordinators(await booking(await on(), planner, null, 'misc')), true, 'a shop that lists coordinator still is one');

  const other = await lightsShop();
  assert.equal(await isCoordinators(await booking(await on(), l.shop, other.coordinatorCard)), false, 'another shop’s card does not make this shop the coordinator');

  const e = await on();
  assert.equal(await isCoordinators(await booking(e, null, null, 'planner_coordinator')), true, 'no shop: the row’s own category');
  assert.equal(await isCoordinators(await booking(e, null, null, 'photographer')), false);
  assert.equal(await isCoordinators('00000000-0000-0000-0000-000000000000'), false, 'no such booking');
});

test('2 · the booked-coordinator checks follow the card; a lights booking still only proposes', async () => {
  const { eventId } = await world();
  const l = await lightsShop();
  await booking(eventId, l.shop, l.coordinatorCard);
  const fact = async (event: string, uid: string) =>
    (await db.query<{ c: boolean; p: boolean }>(
      `SELECT public.is_booked_coordinator_for($1, $2) AS c, public.supplier_proposes_only_for($1, $2) AS p`,
      [event, uid],
    )).rows[0]!;
  assert.deepEqual(await fact(eventId, l.owner), { c: true, p: false }, 'the card-booked coordinator is THE coordinator, not a supplier who proposes');

  await setAuthUid(db, l.owner);
  const mine = await db.query<{ id: string }>(`SELECT public.current_coordinator_booked_event_ids() AS id`);
  await setAuthUid(db, null);
  assert.deepEqual(mine.rows.map((r) => r.id), [eventId], 'the day-of gates reach them');

  const { eventId: other } = await world();
  const lights = await lightsShop();
  await booking(other, lights.shop, lights.lightsCard, 'lights_and_sound');
  assert.deepEqual(await fact(other, lights.owner), { c: false, p: true }, 'a lights-card booking is a supplier who proposes');

  // Not booked yet: nobody is the coordinator.
  const { eventId: asked } = await world();
  const early = await lightsShop();
  await booking(asked, early.shop, early.coordinatorCard, 'planner_coordinator', 'considering');
  assert.deepEqual(await fact(asked, early.owner), { c: false, p: false });
});

test('3 · the backfill opens the card-booked coordinator’s seat (not the lights booking’s); un-booking closes it', async () => {
  const { eventId } = await world();
  const l = await lightsShop();
  const coordBooking = await booking(eventId, l.shop, l.coordinatorCard);
  const { eventId: lightsEvent } = await world();
  const lights = await lightsShop();
  await booking(lightsEvent, lights.shop, lights.lightsCard, 'lights_and_sound');

  await db.exec(BACKFILL);

  const seat = await seatOf(eventId, l.owner);
  assert.ok(seat, 'no seat opened for the booked coordinator card');
  assert.equal(seat.role, 'wedding_planner_external');
  assert.equal(seat.accepted, true, 'a booked shop’s seat is open at once');
  assert.equal(seat.opened_by, coordBooking, 'the seat carries the booking that opened it');
  assert.deepEqual(seat.areas, {
    guest_list: 'edit', seat_plan: 'edit', schedule: 'edit', vendors: 'edit', invitations: 'edit',
    mood_board: 'edit', budget: 'view', payments: 'view', photos: null,
  }, 'the ruled grant (COORDINATOR_AREAS)');
  const member = await db.query<{ t: string }>(
    `SELECT member_type::text AS t FROM public.event_members WHERE event_id = $1 AND user_id = $2`,
    [eventId, l.owner],
  );
  assert.deepEqual(member.rows.map((r) => r.t), ['coordinator'], 'the seat makes them a coordinator member — the money mask keys on this');
  assert.deepEqual(await noticesFor(eventId, l.owner), [{ title: 'You can now open Santos wedding', url: `/dashboard/${eventId}` }]);

  assert.equal(await seatOf(lightsEvent, lights.owner), null, 'a lights-card booking opened a coordinator seat');

  // A second run writes nothing.
  await db.exec(BACKFILL);
  assert.equal((await noticesFor(eventId, l.owner)).length, 1, 'the backfill is not idempotent');

  // Un-booking closes it — the existing trigger, whatever made it a coordinator's.
  await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, [coordBooking]);
  const closed = await seatOf(eventId, l.owner);
  assert.deepEqual({ removed: closed!.removed, reason: closed!.reason }, { removed: true, reason: 'booking_cancelled' });
});

test('3b · under the consent gate only a consented booking gets its seat; never a host, never re-opens a seat a host removed', async () => {
  // The gate (owner 30 Nov 2026, "Consent when booking"): while coordinator_consent_money is active, a seat opens
  // only where the hosts RECORDED consent for that shop on that event — exactly what the app does.
  const { eventId: gated, host: gatedHost } = await world();
  const g = await lightsShop();
  await booking(gated, g.shop, g.coordinatorCard);
  const { eventId: consented, host: consentedHost } = await world();
  const c = await lightsShop();
  await booking(consented, c.shop, c.coordinatorCard);
  const consent = (eventId: string, shopId: string, by: string, revoked = false) =>
    db.query(
      `INSERT INTO public.coordinator_access_consents (event_id, vendor_profile_id, consented_by_user_id, coordinator_label, scope_version, revoked_at)
       VALUES ($1, $2, $3, 'Liwanag', 'v2', CASE WHEN $4 THEN NOW() END)`,
      [eventId, shopId, by, revoked],
    );
  await consent(consented, c.shop, consentedHost);
  await consent(gated, g.shop, gatedHost, true); // a REVOKED consent is no consent
  await gate('active');
  await db.exec(BACKFILL);
  assert.equal(await seatOf(gated, g.owner), null, 'a seat opened under the gate with no live consent');
  assert.ok(await seatOf(consented, c.owner), 'the hosts consented and the gate is on — the seat must open');
  await gate('inactive');

  // A host whose own shop is booked on their own event is a host, not a seat.
  const { eventId: own, host } = await world();
  const hostShop = await shop(host, ['lights_and_sound']);
  await booking(own, hostShop, await card(hostShop, 'day_of_coordinator'));

  // A seat the hosts removed stays removed.
  const { eventId: removedEvent } = await world();
  const r = await lightsShop();
  await booking(removedEvent, r.shop, r.coordinatorCard);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at, removed_at, removal_reason)
     VALUES ($1, $2, 'wedding_planner_external', '{"areas":{}}'::jsonb, NOW(), NOW(), 'removed_by_host')`,
    [removedEvent, r.owner],
  );

  await db.exec(BACKFILL);
  assert.ok(await seatOf(gated, g.owner), 'with the gate off the seat opens');
  assert.equal(await seatOf(own, host), null, 'a host was given a coordinator seat');
  const still = await seatOf(removedEvent, r.owner);
  assert.deepEqual({ removed: still!.removed, reason: still!.reason }, { removed: true, reason: 'removed_by_host' }, 'a removed seat came back');
  assert.deepEqual(await noticesFor(removedEvent, r.owner), []);
});
