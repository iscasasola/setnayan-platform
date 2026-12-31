/**
 * 🧭 THE COORDINATOR'S SEAT FOLLOWS WHAT THE HOSTS BOOKED (owner 30 Nov 2026, "Yes, seat follows card"). Migration
 * `the_seat_follows_what_was_booked`, asserted against a replay of every migration.
 *
 *   1 · the fact, case by case: the card, the line, a service asked for, a package's line, a shop that does nothing else;
 *   2 · what the hosts said already stands, for a shop that offers coordination: their yes on record, an open seat. A
 *       seat that began as an answer to a part-ask is a supplier's seat, and a yes ends with the seat they took away;
 *   3 · what follows: the checks, the Agree, the people a guest's message reaches (the hosts when nobody is left), and
 *       the guests' lane;
 *   4 · a booking changed later is followed, both ways, and an open seat stays.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let n = 0;
before(async () => { db = (await createReplayedDb()).db; });
beforeEach(async () => { await db.exec('RESET ROLE'); await setAuthUid(db, null); });
after(async () => { await db?.close(); });

const val = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args as never[])).rows[0]?.v as T;
async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try { return await run(); } finally { await db.exec('RESET ROLE'); await setAuthUid(db, null); }
}
const user = (tag: string) =>
  val<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer'::text)) RETURNING id AS v`, [`${tag}-${++n}@what-was-booked.test`]);
async function shop(services: string[]) {
  const owner = await user('owner');
  const id = await val<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', $3::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`, [owner, `Shop ${n}`, services]);
  return { id, owner };
}
const card = (shopId: string, category: string) =>
  val<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key)
     VALUES ($1, $2, 1000, FALSE, 'vendor-media/what-was-booked/cover.jpg') RETURNING vendor_service_id AS v`, [shopId, category]);
async function event() {
  const host = await user('host');
  const id = await val<string>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
     VALUES ('Lab day', 'birthday', '2027-06-06'::date, 'day', 'NCR') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, host]);
  return { id, host };
}
type Line = { category?: string; categoryKey?: string | null; service?: string | null; asked?: string[]; role?: string | null; pack?: string | null; status?: string };
const book = (eventId: string, shopId: string | null, l: Line = {}) =>
  val<string>(`INSERT INTO public.event_vendors (event_id, category, category_key, vendor_name, status, marketplace_vendor_id, service_id, requested_service_ids, event_vendor_package_id, package_role)
     VALUES ($1, $2::public.vendor_category, $3, 'Lab line', $4::public.vendor_status, $5, $6, $7::uuid[], $8, $9) RETURNING vendor_id AS v`,
    [eventId, l.category ?? 'photographer', l.categoryKey ?? null, l.status ?? 'contracted', shopId, l.service ?? null, l.asked ?? [], l.pack ?? null, l.role ?? null]);
const fact = (line: string) => val<boolean>(`SELECT public.booking_is_a_coordinators($1) AS v`, [line]);
const seat = (eventId: string, uid: string, extra: { openedBy?: string; sent?: boolean; by?: string } = {}) =>
  val<string>(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, invited_by_user_id, accepted_at, opened_by_event_vendor_id, invitation_sent_at)
     VALUES ($1, $2, 'wedding_planner_external', '{"areas":{"guest_list":"edit"}}'::jsonb, $3, now(), $4, $5) RETURNING moderator_id AS v`,
    [eventId, uid, extra.by ?? null, extra.openedBy ?? null, extra.sent ? new Date().toISOString() : null]);
const consent = (eventId: string, shopId: string, host: string) =>
  val<string>(`INSERT INTO public.coordinator_access_consents (event_id, vendor_profile_id, consented_by_user_id, coordinator_label, scope_version)
     VALUES ($1, $2, $3, 'Lab', 'supplier-proof-v1') RETURNING id::text AS v`, [eventId, shopId, host]);

const BOTH = ['photographer', 'planner_coordinator'];

test('1 · a shop with several services is the coordinator only where that is what was booked', async () => {
  const s = await shop(BOTH);
  const photo = await card(s.id, 'photography');
  const plan = await card(s.id, 'day_of_coordinator');
  const on = async (l: Line) => fact(await book((await event()).id, s.id, l));
  assert.equal(await on({ service: photo }), false, 'booked for photos');
  assert.equal(await on({}), false, 'booked for photos, no card on the line');
  assert.equal(await on({ service: plan }), true, 'the booked card');
  assert.equal(await on({ service: photo, asked: [photo, plan] }), true, 'a service asked for on the line');
  assert.equal(await on({ category: 'planner_coordinator' }), true, 'the line’s own category');
  assert.equal(await on({ category: 'misc', categoryKey: 'coordinator' }), true, 'the row it was opened from');
  assert.equal(await fact(await book((await event()).id, (await shop(['planner_coordinator'])).id, { category: 'misc', categoryKey: 'everything_else' })), true, 'the row called Everything else names nothing');
  assert.equal(await on({ category: 'misc' }), false, '"Other", and the shop does more than one thing');
  // Another shop's card on the line says nothing about this one.
  const other = await shop(BOTH);
  assert.equal(await on({ service: await card(other.id, 'day_of_coordinator') }), false, 'another shop’s card');
});

test('1b · a shop that does nothing but coordination is one, whatever the line says; a shop with no services is not', async () => {
  const only = await shop(['planner_coordinator', 'day_of_coordinator']);
  assert.equal(await fact(await book((await event()).id, only.id, { category: 'misc' })), true);
  const none = await shop([]);
  assert.equal(await fact(await book((await event()).id, none.id, { category: 'misc' })), false);
  const florist = await shop(['florist']);
  assert.equal(await fact(await book((await event()).id, florist.id, { category: 'florist' })), false);
  assert.equal(await fact('00000000-0000-0000-0000-000000000000'), false, 'no such booking');
  // The hosts' category alone says nothing about a shop that doesn't offer it.
  assert.equal(await fact(await book((await event()).id, florist.id, { category: 'planner_coordinator' })), false);
  // A photographer who takes every service but coordination off the list is still the photographer they booked.
  const s = await shop(BOTH);
  const photo = await card(s.id, 'photography');
  const lines = [
    await book((await event()).id, s.id, { service: photo }),
    await book((await event()).id, s.id),
    await book((await event()).id, s.id, { category: 'misc', service: photo }),
    await book((await event()).id, s.id, { category: 'misc', asked: [photo] }),
    await book((await event()).id, s.id, { category: 'misc', categoryKey: 'photo_video' }),
  ];
  const other = await book((await event()).id, s.id, { category: 'misc' });
  assert.equal(await fact(other), false, '"Other", while the shop does both');
  await db.query(`UPDATE public.vendor_profiles SET services = ARRAY['planner_coordinator'] WHERE vendor_profile_id = $1`, [s.id]);
  for (const l of lines) assert.equal(await fact(l), false, 'the booking names another service');
  assert.equal(await fact(other), true, '"Other", from a shop that does nothing else');
});

test('1d · a line made after the event, from the hosts naming the shop, takes its category off the shop’s cards: not the hosts’ word', async () => {
  const s = await shop(BOTH);
  await card(s.id, 'planner_coordinator');
  const e = await event();
  const credit = await val<string>(`INSERT INTO public.event_work_credits (event_id, vendor_profile_id, status, asked_by) VALUES ($1, $2, 'waiting', $3) RETURNING credit_id AS v`, [e.id, s.id, e.host]);
  await db.query(`INSERT INTO public.event_work_credit_bookings (credit_id, met_by, met_at, price_centavos, yes_at, yes_by) VALUES ($1, 'quote', now(), 100000, now(), $2)`, [credit, s.owner]);
  await db.query(`UPDATE public.vendor_services SET is_active = TRUE WHERE vendor_profile_id = $1`, [s.id]).catch(() => {});
  assert.equal(await val<string>(`SELECT public.work_credit_book($1, TRUE) AS v`, [credit]), 'booked');
  const line = await val<string>(`SELECT vendor_id AS v FROM public.event_vendors WHERE event_id = $1`, [e.id]);
  // Whatever card it was read off, the answer is the same.
  await db.query(`UPDATE public.event_vendors SET category = 'planner_coordinator' WHERE vendor_id = $1`, [line]);
  assert.equal(await fact(line), false);
  // A line the hosts had already, booked the same way, keeps the hosts' own word.
  const e2 = await event();
  const had = await book(e2.id, s.id, { category: 'planner_coordinator', status: 'considering' });
  const c2 = await val<string>(`INSERT INTO public.event_work_credits (event_id, vendor_profile_id, status, asked_by) VALUES ($1, $2, 'waiting', $3) RETURNING credit_id AS v`, [e2.id, s.id, e2.host]);
  await db.query(`INSERT INTO public.event_work_credit_bookings (credit_id, met_by, met_at, price_centavos, yes_at, yes_by) VALUES ($1, 'quote', now(), 100000, now(), $2)`, [c2, s.owner]);
  assert.equal(await val<string>(`SELECT public.work_credit_book($1, TRUE) AS v`, [c2]), 'booked');
  assert.equal(await fact(had), true);
});

test('1c · a package with coordination in it, and a line added by hand that a shop claimed later', async () => {
  const s = await shop(BOTH);
  const e = await event();
  const pkg = await val<string>(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service, is_active)
     VALUES ($1, 'Both', 100000, 'photographer', FALSE) RETURNING package_id AS v`, [s.id]);
  const booked = await val<string>(`INSERT INTO public.event_vendor_packages (event_id, package_id, status, total_locked_centavos, remaining_consumable_centavos, customizations_json)
     VALUES ($1, $2, 'locked', 100000, 0, '{}'::jsonb) RETURNING booking_id AS v`, [e.id, pkg]);
  const main = await book(e.id, s.id, { pack: booked, role: 'anchor' });
  assert.equal(await fact(main), false, 'a package of photos only');
  const covered = await book(e.id, s.id, { category: 'planner_coordinator', pack: booked, role: 'covered' });
  assert.equal(await fact(main), true, 'its main line, once a line of the package is coordination');
  assert.equal(await fact(covered), true);

  // Another package with a line that isn't: a shop that does nothing else, and the hosts booked photos in it.
  await db.query(`UPDATE public.event_vendors SET category = 'florist' WHERE vendor_id = $1`, [covered]);
  await db.query(`UPDATE public.vendor_profiles SET services = ARRAY['planner_coordinator'] WHERE vendor_profile_id = $1`, [s.id]);
  assert.equal(await fact(main), false);

  // By hand: the hosts' own contact card on the line (`manual_vendor_id`). Claimed by a shop with another trade, it stays.
  const florist = await shop(['florist']);
  const e2 = await event();
  const contact = await val<string>(`INSERT INTO public.event_manual_vendors (event_id, business_name, created_by_user_id) VALUES ($1, 'Lab planner', $2) RETURNING manual_vendor_id AS v`, [e2.id, e2.host]);
  const hand = await book(e2.id, null, { category: 'planner_coordinator' });
  await db.query(`UPDATE public.event_vendors SET manual_vendor_id = $2 WHERE vendor_id = $1`, [hand, contact]);
  assert.equal(await fact(hand), true, 'added by hand: the hosts’ own word for it');
  await val(`SELECT public.claim_link_record_to_shop($1, $2) AS v`, [hand, florist.id]);
  assert.equal(await val<string>(`SELECT marketplace_vendor_id AS v FROM public.event_vendors WHERE vendor_id = $1`, [hand]), florist.id, 'the shop claimed it');
  assert.equal(await fact(hand), true, 'and it still is the coordinator’s');
  // The shop can't write that mark: neither on this line nor on a line that isn't by hand.
  const plain = await book((await event()).id, florist.id, { category: 'planner_coordinator' });
  assert.equal(await fact(plain), false);
  const wrote = await as(florist.owner, async () => (await db.query(`UPDATE public.event_vendors SET manual_vendor_id = $2 WHERE vendor_id = $1 RETURNING vendor_id`, [plain, contact])).rows.length);
  assert.equal(wrote, 0);
  assert.equal(await fact(plain), false);
});

test('2 · what the hosts said already stands, only for a shop that offers coordination', async () => {
  const s = await shop(BOTH);
  const e = await event();
  const line = await book(e.id, s.id);
  assert.equal(await fact(line), false);
  const yes = await consent(e.id, s.id, e.host);
  assert.equal(await fact(line), true, 'their yes on record');
  await db.query(`UPDATE public.coordinator_access_consents SET revoked_at = now() WHERE id = $1::bigint`, [yes]);
  assert.equal(await fact(line), false, 'a yes taken back');

  for (const [why, extra] of [['opened by this booking', { openedBy: line }], ['invited by a host', { sent: true }], ['older, no mark of where it came from', {}]] as const) {
    const id = await seat(e.id, s.owner, extra);
    assert.equal(await fact(line), true, why);
    await db.query(`UPDATE public.event_moderators SET removed_at = now(), removal_reason = 'host' WHERE moderator_id = $1`, [id]);
    assert.equal(await fact(line), false, `${why}, then taken away`);
    await db.query(`UPDATE public.event_moderators SET user_id = NULL WHERE moderator_id = $1`, [id]);
  }

  // The yes ends with the seat the hosts took away; a seat closed by a cancelled booking leaves it.
  const e2 = await event();
  const line2 = await book(e2.id, s.id);
  await consent(e2.id, s.id, e2.host);
  const gone = await seat(e2.id, s.owner, { openedBy: line2 });
  await db.query(`UPDATE public.coordinator_access_consents SET granted_at = now() - interval '2 days' WHERE event_id = $1`, [e2.id]);
  await db.query(`UPDATE public.event_moderators SET removed_at = now(), removal_reason = 'booking_cancelled' WHERE moderator_id = $1`, [gone]);
  assert.equal(await fact(line2), true);
  await db.query(`UPDATE public.event_moderators SET removal_reason = 'host' WHERE moderator_id = $1`, [gone]);
  assert.equal(await fact(line2), false);

  // Somebody in two shops: a seat the coordinator's booking opened is not the other shop's.
  const second = await val<string>(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Second shop', 'Manila', $2::text[]) RETURNING vendor_profile_id AS v`, [await user('second'), BOTH]);
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, 'admin', 'shop_manager')`, [second, s.owner]);
  const e4 = await event();
  const coordinates = await book(e4.id, s.id, { category: 'planner_coordinator' });
  const photos = await book(e4.id, second);
  await seat(e4.id, s.owner, { openedBy: coordinates, sent: true });
  assert.equal(await fact(coordinates), true);
  assert.equal(await fact(photos), false);

  // Never wider: a florist the hosts gave a seat is a florist.
  const florist = await shop(['florist']);
  const e3 = await event();
  const f = await book(e3.id, florist.id, { category: 'florist' });
  await seat(e3.id, florist.owner, { sent: true });
  assert.equal(await fact(f), false);
});

test('2b · a seat that began as an answer to a part-ask is a supplier’s seat', async () => {
  const s = await shop(BOTH);
  const e = await event();
  const line = await book(e.id, s.id);
  await db.query(`INSERT INTO public.event_access_requests (event_id, requester_user_id, vendor_profile_id, requested_areas, kind, status, created_at)
     VALUES ($1, $2, $3, ARRAY['seat_plan'], 'areas', 'pending', now() - interval '1 hour')`, [e.id, s.owner, s.id]);
  const ask = await val<string>(`SELECT request_id AS v FROM public.event_access_requests WHERE event_id = $1`, [e.id]);
  await as(e.host, () => db.query(`SELECT public.answer_area_access_request($1, '{"seat_plan":"granted"}'::jsonb)`, [ask]));
  assert.equal(await val<number>(`SELECT count(*)::int AS v FROM public.event_moderators WHERE event_id = $1 AND user_id = $2 AND removed_at IS NULL AND accepted_at IS NOT NULL`, [e.id, s.owner]), 1, 'the seat is open');
  assert.equal(await val<string>(`SELECT permissions_json #>> '{areas,seat_plan}' AS v FROM public.event_moderators WHERE event_id = $1 AND user_id = $2`, [e.id, s.owner]), 'view');
  assert.equal(await fact(line), false);
  assert.equal(await val<boolean>(`SELECT public.supplier_proposes_only_for($1, $2) AS v`, [e.id, s.owner]), true);
  // And the hosts' screen names it as a supplier's seat, not as a coordinator who isn't booked yet.
  assert.deepEqual((await db.query(`SELECT user_id, coordination FROM public.supplier_seats($1)`, [e.id])).rows, [{ user_id: s.owner, coordination: false }]);
});

test('3 · everything that asks the fact follows it, and a guest’s message always reaches somebody', async () => {
  const s = await shop(BOTH);
  const mate = await user('mate');
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, 'admin', 'shop_manager')`, [s.id, mate]);
  const plan = await card(s.id, 'day_of_coordinator');
  const e = await event();
  const line = await book(e.id, s.id);
  const guest = await val<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Lab', 'Guest', 'both', 'friends') RETURNING guest_id AS v`, [e.id]);
  const send = () => val<{ to: string; told: number; notified: Array<{ user_id: string }> }>(`SELECT public.guest_send_day_message($1, $2, 'Where do we sit?') AS v`, [guest, e.id]);
  const lane = (uid: string) => as(uid, () => val<number>(`SELECT count(*)::int AS v FROM public.event_day_requests WHERE event_id = $1 AND origin = 'guest'`, [e.id]));
  const runs = (uid: string) => as(uid, () => val<number>(`SELECT count(*)::int AS v FROM public.current_coordinator_booked_event_ids()`));
  const agree = (uid: string) => as(uid, () => val<string>(`SELECT public.host_agree_coordinator_access($1, $2) AS v`, [e.id, s.id]));
  const asked = () => as(e.host, () => val<boolean>(`SELECT public.chat_coordinator_agree_needed($1, $2) AS v`, [e.id, s.id]));

  // Booked for photos.
  const toHosts = await send();
  assert.deepEqual([toHosts.to, toHosts.notified.map((x) => x.user_id)], ['hosts', [e.host]]);
  for (const uid of [s.owner, mate]) {
    assert.equal(await runs(uid), 0);
    assert.equal(await lane(uid), 0);
    assert.equal(await val<boolean>(`SELECT public.is_booked_coordinator_for($1, $2) AS v`, [e.id, uid]), false);
    assert.equal(await val<boolean>(`SELECT public.supplier_proposes_only_for($1, $2) AS v`, [e.id, uid]), true);
  }
  assert.equal(await lane(e.host), 1, 'the hosts read it');
  assert.equal(await asked(), false, 'nothing to agree to');
  assert.equal(await agree(e.host), 'not_a_coordinator');
  assert.equal(await val<number>(`SELECT count(*)::int AS v FROM public.coordinator_access_consents WHERE event_id = $1`, [e.id]), 0, 'and nothing written');
  const away = await shop(BOTH);
  assert.equal(await as(e.host, () => val<string>(`SELECT public.host_agree_coordinator_access($1, $2) AS v`, [e.id, away.id])), 'not_booked');

  // 4 · the hosts change what they booked: it follows by itself.
  await db.query(`UPDATE public.event_vendors SET service_id = $2 WHERE vendor_id = $1`, [line, plan]);
  assert.equal(await runs(mate), 1);
  assert.equal(await lane(s.owner), 1);
  const toShop = await send();
  assert.equal(toShop.to, 'coordinator');
  assert.deepEqual(toShop.notified.map((x) => x.user_id).sort(), [mate, s.owner].sort());
  assert.equal(await asked(), true);
  assert.equal(await agree(e.host), 'ok');
  // Changed back: the hosts' yes stands until they take it away.
  await db.query(`UPDATE public.event_vendors SET service_id = NULL WHERE vendor_id = $1`, [line]);
  assert.equal(await runs(mate), 1);
  await db.query(`UPDATE public.coordinator_access_consents SET revoked_at = now() WHERE event_id = $1`, [e.id]);
  assert.equal(await runs(mate), 0);
  assert.equal((await send()).to, 'hosts');
});
