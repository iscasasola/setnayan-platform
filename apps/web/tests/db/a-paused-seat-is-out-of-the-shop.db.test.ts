/**
 * A paused seat is not in the shop until it returns. Every function that asks which shop a person works for gives a
 * paused person the answer it gives a stranger, the shop's owner reaches everything whoever is paused, and the person
 * has it all again when the seat returns. Against the database, migrations replayed, through real sessions.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
type Who = 'owner' | 'manager' | 'second' | 'member' | 'stranger' | 'host';
const U = {} as Record<Who, string>;
let shop = '';
let eventId = '';

async function as(who: Who | null): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, who ? U[who] : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [who ? 'authenticated' : '']);
  if (who) await db.exec(`SET ROLE authenticated`);
}
/** The answer as text, or the refusal's words. */
async function ask(who: Who | null, sql: string, params: unknown[]): Promise<string> {
  await as(who);
  try {
    return JSON.stringify((await db.query(sql, params)).rows);
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await as(null);
  }
}
const pause = (...who: Who[]) => db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE vendor_profile_id = $1 AND user_id = ANY ($2)`, [shop, who.map((w) => U[w])]);

const NOT_IN = /not_a_vendor|not_your_client|not_booked|FORBIDDEN|NOT_VENDOR_ADMIN/;
/** Asked by the person themselves. `none` = what somebody outside the shop is told. */
const OWN: Record<string, { sql: string; p: () => unknown[]; none: RegExp }> = {
  'events the shop is booked on': { sql: `SELECT public.current_vendor_booked_event_ids() AS id`, p: () => [], none: /^\[\]$/ },
  'events the shop coordinates': { sql: `SELECT public.current_coordinator_booked_event_ids() AS id`, p: () => [], none: /^\[\]$/ },
  'the brief': { sql: `SELECT public.get_vendor_event_brief($1) ->> 'stage' AS a`, p: () => [eventId], none: NOT_IN },
  'the seat plan': { sql: `SELECT public.get_vendor_seat_plan($1) IS NOT NULL AS a`, p: () => [eventId], none: NOT_IN },
  'the numbers to feed': { sql: `SELECT public.get_vendor_catering_metrics($1) IS NOT NULL AS a`, p: () => [eventId], none: NOT_IN },
  'the crew meals': { sql: `SELECT count(*) AS a FROM public.get_vendor_crew_meals($1)`, p: () => [eventId], none: NOT_IN },
  'the headcount rule': { sql: `SELECT count(*) AS a FROM public.get_vendor_headcount_rule($1)`, p: () => [eventId], none: NOT_IN },
  'the booked services': { sql: `SELECT public.get_vendor_booked_service_categories($1) AS a`, p: () => [eventId], none: /\[\]|null/ },
  'the booth poster': { sql: `SELECT public.vendor_set_booth_poster($1, NULL) AS a`, p: () => [eventId], none: NOT_IN },
  'the booth content': { sql: `SELECT public.vendor_set_booth_studio_content($1, NULL) AS a`, p: () => [eventId], none: NOT_IN },
  'the moments': { sql: `SELECT count(*)::int AS a FROM public.event_schedule_blocks WHERE event_id = $1`, p: () => [eventId], none: /"a":0/ },
  'opening a client': { sql: `SELECT public.unlock_vendor_event_free($1, $2) AS a`, p: () => [shop, eventId], none: NOT_IN },
};

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await as(null);
  for (const k of ['owner', 'manager', 'second', 'member', 'stranger', 'host'] as const) {
    U[k] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k}@paused.test`])).rows[0]!.id;
  }
  shop = (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Sample coordinators','Manila',ARRAY['coordinator'],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
    [U.owner],
  )).rows[0]!.id;
  for (const [who, role] of [['owner', 'admin'], ['manager', 'admin'], ['second', 'admin'], ['member', 'agent']] as const) {
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [shop, U[who], role]);
  }
  // Tomorrow.
  eventId = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
     VALUES ('Sample Wedding','wedding','catholic','banquet_hall', CURRENT_DATE + 1, 'day') RETURNING event_id`,
  )).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, U.host]);
  const card = (await db.query<{ id: string }>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'planner_coordinator', false) RETURNING vendor_service_id AS id`, [shop])).rows[0]!.id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, service_id, requested_service_ids) VALUES ($1,'planner_coordinator','Booked','contracted',100000,$2,$3,ARRAY[$3::uuid])`,
    [eventId, shop, card],
  );
  // The member works this client: its service is theirs.
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) SELECT $1, vendor_team_member_id FROM public.vendor_team_members WHERE vendor_profile_id = $2 AND user_id = $3`, [card, shop, U.member]);
  await db.query(`INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, is_public) VALUES ($1, 'Ceremony', 'ceremony', NOW() + interval '1 day', true)`, [eventId]);
});
beforeEach(async () => {
  await as(null);
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NULL WHERE vendor_profile_id = $1`, [shop]);
});
after(async () => {
  await as(null).catch(() => {});
  await replay?.db.close();
});

test('a paused person is told what a stranger is told; the owner is told what they were told before', async () => {
  const owner: Record<string, string> = {};
  const member: Record<string, string> = {};
  // Opened once already, so that every later answer is the same one.
  assert.match(await ask('owner', OWN['opening a client']!.sql, [shop, eventId]), /"already":false/);
  for (const [name, q] of Object.entries(OWN)) {
    owner[name] = await ask('owner', q.sql, q.p());
    member[name] = await ask('member', q.sql, q.p());
    assert.doesNotMatch(member[name]!, q.none, `${name}: a member at work is not answered (${member[name]})`);
    assert.match(await ask('stranger', q.sql, q.p()), q.none, `${name}: a stranger is answered`);
  }
  await pause('manager', 'second', 'member');
  for (const [name, q] of Object.entries(OWN)) {
    assert.match(await ask('member', q.sql, q.p()), q.none, `${name}: a paused member is answered`);
    assert.match(await ask('manager', q.sql, q.p()), q.none, `${name}: a paused manager is answered`);
    assert.equal(await ask('owner', q.sql, q.p()), owner[name], `${name}: the owner lost it when the seats were paused`);
  }
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NULL WHERE vendor_profile_id = $1`, [shop]);
  for (const [name, q] of Object.entries(OWN)) assert.equal(await ask('member', q.sql, q.p()), member[name], `${name}: the seat returned and this did not`);
});

test('an owner whose own team row is marked paused still answers for the shop', async () => {
  const before_: Record<string, string> = {};
  for (const [name, q] of Object.entries(OWN)) before_[name] = await ask('owner', q.sql, q.p());
  await pause('owner');
  for (const [name, q] of Object.entries(OWN)) assert.equal(await ask('owner', q.sql, q.p()), before_[name], name);
});

test('asked by the server about somebody: the coordinator, the shop they write for, who is told of a message', async () => {
  const coordinates = (who: Who) => ask(null, `SELECT public.is_booked_coordinator_for($1, $2) AS a`, [eventId, U[who]]);
  const writesFor = (who: Who) => ask(null, `SELECT public.article_shop_of($1) AS a`, [U[who]]);
  const told = async () => (await db.query<{ id: string }>(`SELECT public.chat_message_recipient_ids(gen_random_uuid(), $1, $2, NULL, NULL) AS id`, [eventId, shop])).rows.map((r) => r.id);
  assert.match(await coordinates('manager'), /true/);
  assert.match(await writesFor('manager'), new RegExp(shop));
  assert.ok((await told()).includes(U.manager));
  await pause('manager');
  assert.match(await coordinates('manager'), /false/);
  assert.match(await writesFor('manager'), /null/);
  const now = await told();
  assert.ok(!now.includes(U.manager) && now.includes(U.second) && now.includes(U.owner));
  assert.match(await coordinates('owner'), /true/);
  assert.match(await writesFor('owner'), new RegExp(shop));
});

test('a team vote is held by the managers at work', async () => {
  const propose = (who: Who) => ask(who, `SELECT (public.vendor_propose_admin_motion($1, $2, 'demote', 'agent')).status AS a`, [shop, U.second]);
  await pause('manager');
  assert.match(await propose('manager'), /NOT_VENDOR_ADMIN/);
  // Two managers are left, one of them the subject: the owner alone is the majority, and nobody who is away blocks it.
  assert.match(await propose('owner'), /executed/);
  await db.query(`SELECT set_config('app.vendor_admin_change_approved', 'true', false)`);
  await db.query(`UPDATE public.vendor_team_members SET role = 'admin' WHERE vendor_profile_id = $1 AND user_id = $2`, [shop, U.second]);
  await db.query(`SELECT set_config('app.vendor_admin_change_approved', '', false)`);
});

test('a paused person still reads their own seat', async () => {
  await pause('member');
  assert.match(await ask('member', `SELECT deactivated_at IS NOT NULL AS paused FROM public.vendor_team_members WHERE user_id = $1`, [U.member]), /"paused":true/);
});

/** Every function that names the team table asks about the pause, or stands here with its reason. */
const WITHOUT: Record<string, string> = {
  // The shop's own people are the shop's own for these, paused or not: a review, a count or a badge is never earned from them.
  block_related_account_review: 'own people', couple_photo_share_is_verified_booking: 'own people', detect_self_review_signal: 'own people',
  event_real_guest_count: 'own people', keep_only_arms_length_reviews_on_event_delete: 'own people', keep_supplier_bookings_on_event_delete: 'own people',
  record_portfolio_photo_view: 'own people', record_service_card_view: 'own people', shop_booked_loop_count: 'own people', shop_completed_bookings_count: 'own people',
  shop_seal_year_facts: 'own people', shop_trust: 'own people', shop_trusted_by_count: 'own people', shop_trusted_five_star_count: 'own people',
  shop_verified_partner_facts: 'own people', specialized_tools_claim_trial: 'own people', vendor_booking_is_arms_length: 'own people',
  // It only ever holds a supplier back; asking about the pause would free somebody.
  supplier_proposes_only_for: 'holds back', chat_pair_is_blocked: 'holds back',
  // Somebody with any seat, paused or not, is no plan without an account, so nothing of theirs moves.
  move_my_saved_plan: 'holds back',
  // They make, keep or remove the seat itself.
  claim_ready_the_invited_shop: 'the seat', claim_ready_the_shop: 'the seat', handle_new_vendor_user: 'the seat', erase_vendor_seats: 'the seat',
  vendor_shop_is_untouched: 'the seat',
  vendor_team_guard: 'the seat', vendor_team_invite_answer: 'the seat', vendor_team_invite_send: 'the seat',
};
test('a new function that reads the team asks about the pause too, or says why not', async () => {
  const rows = (await db.query<{ n: string; d: string }>(
    `SELECT p.proname AS n, pg_get_functiondef(p.oid) AS d FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace JOIN pg_language l ON l.oid = p.prolang
      WHERE s.nspname = 'public' AND p.prokind = 'f' AND l.lanname IN ('sql', 'plpgsql') AND p.prosrc LIKE '%vendor_team_members%'`,
  )).rows;
  const silent = rows.filter((r) => { const code = r.d.replace(/--[^\n]*/g, ''); return code.includes('vendor_team_members') && !code.includes('deactivated_at'); }).map((r) => r.n);
  assert.deepEqual([...new Set(silent)].filter((n) => !(n in WITHOUT)).sort(), []);
  assert.deepEqual(Object.keys(WITHOUT).filter((n) => !silent.includes(n)), [], 'a name here no longer needs its reason');
});
