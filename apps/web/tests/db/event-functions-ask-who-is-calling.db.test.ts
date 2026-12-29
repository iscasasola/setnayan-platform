/**
 * EVENT FUNCTIONS ASK WHO IS CALLING (migration 20271397536124, 25 Dec 2026).
 *
 * Every function here runs as its owner, so its own question about the caller is the only one there is. Each is called by
 * real `authenticated` sessions on the replayed schema, against rows that are really there: a refusal is only a refusal
 * because somebody else, asked the same way, gets the answer.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};

const GUESTS = ['pending', 'attending', 'declined'] as const;
const OUTSIDE = [...GUESTS, 'community', 'stranger'] as const;
const HOST_SIDE = ['host', 'coordinator', 'viewer', 'editor'] as const;
const PEOPLE = [...HOST_SIDE, 'caterer', 'catererStaff', 'planner', 'admin', ...OUTSIDE] as const;

async function as(who: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, who ? uid[who]! : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [who ? 'authenticated' : 'service_role']);
  if (who) await db.exec('SET ROLE authenticated');
}
const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;

/** Ask as this person and put everything back. A refusal is its message. */
async function ask(who: string | null, sql: string, args: unknown[]): Promise<unknown> {
  await db.exec('SAVEPOINT ask');
  try {
    await as(who);
    return (await db.query<{ v: unknown }>(sql, args)).rows[0]?.v ?? null;
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT ask');
    await as(null);
  }
}

/** Who gets `answer`; everyone else must get `otherwise`. */
async function answers(sql: string, args: unknown[], answer: unknown, otherwise: unknown): Promise<string[]> {
  const yes: string[] = [];
  for (const who of PEOPLE) {
    const got = await ask(who, sql, args);
    if (JSON.stringify(got) === JSON.stringify(answer)) yes.push(who);
    else assert.deepEqual(got, otherwise, `${who}: ${sql}`);
  }
  return yes;
}

const mkUser = (who: string) =>
  one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@ask-who.test`]);
const mkShop = (owner: string, service: string) =>
  one<string>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [owner, `Shop ${service}`, service],
  );
const book = (shop: string, category: string) =>
  one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, source)
     VALUES ($1, $2, 'S', 'contracted', 100000, $3, 'vendor_invite') RETURNING vendor_id AS v`,
    [id.event, category, shop],
  );

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of PEOPLE) uid[who] = await mkUser(who);
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [uid.admin]);

  id.community = await one(`INSERT INTO public.communities (name, created_by) VALUES ('Block Four', $1) RETURNING community_id AS v`, [uid.host]);
  await db.query(`INSERT INTO public.community_members (community_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`, [id.community, uid.community]);
  id.event = await one(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region, community_id)
     VALUES ('Ask who', 'reunion', '2027-03-03'::date, 'day', 'NCR', $1) RETURNING event_id AS v`,
    [id.community],
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator')`, [id.event, uid.host, uid.coordinator]);
  for (const [who, level] of [['viewer', 'view'], ['editor', 'edit']] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json)
       VALUES ($1, $2, 'wedding_planner_external', now(), jsonb_build_object('areas', jsonb_build_object('schedule', $3::text, 'vendors', $3::text)))`,
      [id.event, uid[who], level],
    );
  for (const who of GUESTS) {
    const guest = await one<string>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status)
       VALUES ($1, 'A', 'Guest', 'both', 'family', 'guest', $2) RETURNING guest_id AS v`,
      [id.event, who],
    );
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [id.event, uid[who], guest]);
  }

  id.caterer = await mkShop(uid.caterer!, 'catering');
  id.planner = await mkShop(uid.planner!, 'planner_coordinator');
  await db.query(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'agent')`,
    [id.caterer, uid.catererStaff],
  );
  id.catererBooking = await book(id.caterer, 'catering');
  id.plannerBooking = await book(id.planner, 'planner_coordinator');

  id.block = await one(
    `INSERT INTO public.event_schedule_blocks (event_id, label, start_at, responsible_vendor_ids)
     VALUES ($1, 'Dinner', '2027-03-03T10:00:00Z', ARRAY[$2]::uuid[]) RETURNING block_id AS v`,
    [id.event, id.catererBooking],
  );
  id.handover = await one(
    `INSERT INTO public.booking_handovers (event_vendor_id, event_id, kind) VALUES ($1, $2, 'note') RETURNING handover_id AS v`,
    [id.catererBooking, id.event],
  );

  // A lapsed quote cannot be written the ordinary way (a quote is valid from tomorrow at the earliest); time passes in life.
  await db.exec(`SET session_replication_role = replica`);
  id.quote = await one(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, status, valid_until, valid_until_legacy, changes_locked, total_centavos)
     VALUES ($1, $2, 'Dinner for 100', 'sent', (now() AT TIME ZONE 'Asia/Manila')::date - 2, FALSE, TRUE, 9000000) RETURNING proposal_id AS v`,
    [id.caterer, id.event],
  );
  await db.query(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, status, valid_until_legacy, resolved_at, total_centavos)
     VALUES ($1, $2, 'Dinner, agreed', 'accepted', TRUE, now(), 10000000)`,
    [id.caterer, id.event],
  );
  await db.query(`INSERT INTO public.event_vendor_payments (vendor_id, amount_php, vendor_confirmed_at) VALUES ($1, 5000, now())`, [id.catererBooking]);
  const order = await one<string>(
    `INSERT INTO public.orders (event_id, user_id, description, requested_total_php, reference_code) VALUES ($1, $2, 'x', 1, 'ASKWHO1') RETURNING order_id AS v`,
    [id.event, uid.host],
  );
  await db.query(`INSERT INTO public.vendor_disputes (vendor_profile_id, order_id, category, description) VALUES ($1, $2, 'other', 'x')`, [id.caterer, order]);
  for (const who of ['host', ...OUTSIDE])
    await db.query(`INSERT INTO public.people (claimed_by_user_id) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM public.people WHERE claimed_by_user_id = $1)`, [uid[who]]);
  await db.exec(`SET session_replication_role = origin`);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});

const SHOP = ['caterer', 'catererStaff'];

test('a delivery is received by the host side or an admin', async () => {
  const yes = await answers(`SELECT public.acknowledge_handover($1) ->> 'status' AS v`, [id.handover], 'ok', 'refused: not_your_event');
  assert.deepEqual(yes, [...HOST_SIDE, 'admin']);
});

test('the programme is moved by the host, a schedule editor, the booked coordinator or an admin', async () => {
  const yes = await answers(`SELECT public.advance_schedule_block($1) ->> 'status' AS v`, [id.block], 'started', 'refused: not_on_this_event');
  assert.deepEqual(yes, ['host', 'editor', 'planner', 'admin']);
});

test('a call time, a lock and the paid floor are for the host side and that supplier', async () => {
  const pair = [id.event, id.caterer];
  const may = [...HOST_SIDE, ...SHOP, 'admin'];
  // Of the supplier's people, whoever works this client: an Account Manager from the moment the client is given to them.
  const callTime = () => answers(`SELECT public.chat_call_time_for($1, $2) IS NOT NULL AS v`, pair, true, false);
  assert.deepEqual(await callTime(), may.filter((who) => who !== 'catererStaff'));
  const service = await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'catering', false) RETURNING vendor_service_id AS v`, [id.caterer]);
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) SELECT $1, vendor_team_member_id FROM public.vendor_team_members WHERE vendor_profile_id = $2 AND user_id = $3`, [service, id.caterer, uid.catererStaff]);
  await db.query(`UPDATE public.event_vendors SET service_id = $1 WHERE vendor_id = $2`, [service, id.catererBooking]);
  assert.deepEqual(await callTime(), may);
  assert.deepEqual(await answers(`SELECT public.paid_quote_floor_centavos($1, $2)::text AS v`, pair, '10000000', null), ['host', ...SHOP, 'admin'],
    'and not for a helper without Budget & payments (the-paid-floor-follows-the-hidden-amounts.db.test.ts)');
  assert.deepEqual(await answers(`SELECT public.supplier_lock_refusal('quote', $1, NULL) AS v`, [id.quote], 'quote_locked', 'not_found'), may);
});

test('whether a coordinator still needs the hosts’ yes is for the host side and that coordinator', async () => {
  const yes = await answers(`SELECT public.chat_coordinator_agree_needed($1, $2) AS v`, [id.event, id.planner], true, false);
  assert.deepEqual(yes, [...HOST_SIDE, 'planner', 'admin']);
});

test('a lapsed quote is closed by somebody in that conversation, or the server', async () => {
  const sql = `SELECT public.expire_lapsed_quotes($1, $2) AS v`;
  assert.deepEqual(await answers(sql, [id.event, id.caterer], 1, 0), [...HOST_SIDE, ...SHOP, 'admin']);
  assert.equal(await ask(null, sql, [id.event, id.caterer]), 1, 'the server');
});

test('a circle signal is worked out for the host side only', async () => {
  const sql = `SELECT count(*)::int AS v FROM public.trusted_circle_vendor_signal($1, $2)`;
  assert.equal(await ask('host', sql, [id.event, id.caterer]), 1);
  for (const who of OUTSIDE) assert.equal(await ask(who, sql, [id.event, id.caterer]), 0, who);
});

test('which shop is booked, and how it came, is for the host side and that shop', async () => {
  const pair = [id.event, id.caterer];
  const may = [...HOST_SIDE, ...SHOP, 'admin'];
  assert.deepEqual(await answers(`SELECT public.resolve_event_vendor_for_contract($1, $2) AS v`, pair, id.catererBooking, null), may);
  assert.deepEqual(await answers(`SELECT public.review_is_booked_through_setnayan($1, $2) AS v`, pair, true, false), may);
  assert.deepEqual(await answers(`SELECT public.review_via_vendor_import($1, $2) AS v`, pair, true, false), may);
  assert.deepEqual(
    await answers(`SELECT public.chat_private_in_dispute($1, $2) AS v`, pair, true, false),
    ['admin'],
    'only policies that have asked is_admin() read it',
  );
});

test('who is on an event is for its team; anybody may ask about themselves', async () => {
  const yes = await answers(`SELECT public.is_event_member($1, $2) AS v`, [id.event, uid.host], true, false);
  assert.deepEqual(yes, [...HOST_SIDE, 'admin']);
  for (const who of GUESTS) assert.equal(await ask(who, `SELECT public.is_event_member($1, $2) AS v`, [id.event, uid[who]]), true, who);
});

test('the host still reads an order a co-host placed', async () => {
  assert.equal(await ask('host', `SELECT count(*)::int AS v FROM public.orders WHERE event_id = $1`, [id.event]), 1);
  assert.equal(await ask('coordinator', `SELECT count(*)::int AS v FROM public.orders WHERE event_id = $1`, [id.event]), 0, 'a seat without Budget & payments (orders-follow-the-budget-area.db.test.ts)');
  assert.equal(await ask('attending', `SELECT count(*)::int AS v FROM public.orders WHERE event_id = $1`, [id.event]), 0);
});

test('a self-review check answers about the caller', async () => {
  const sql = `SELECT public.detect_self_review_signal($1, $2) AS v`;
  const about = [id.caterer, uid.caterer];
  assert.deepEqual(await answers(sql, about, 'owner_self', null), ['caterer', 'admin']);
  assert.equal(await ask('catererStaff', sql, [id.caterer, uid.catererStaff]), 'team_member');
  assert.equal(await ask(null, sql, about), 'owner_self', 'the server');
});

test('a review keeps the same receipt whoever writes it', async () => {
  const write = `INSERT INTO public.vendor_reviews (vendor_profile_id, event_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time)
    VALUES ($1, $2, 5, 5, 5, 5, 5)
    RETURNING booked_through_setnayan::text || ' ' || via_vendor_import::text AS v`;
  const stranger = await mkShop(uid.stranger!, 'florist');
  for (const claim of ['service_role', 'authenticated']) {
    for (const [shop, want] of [[id.caterer, 'true true'], [stranger, 'false false']] as const) {
      await db.exec('SAVEPOINT w');
      // The caller's identity as a trigger sees it, without the table's own policy in the way.
      await setAuthUid(db, uid.stranger!);
      await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [claim]);
      await db.exec(`ALTER TABLE public.vendor_reviews DISABLE TRIGGER USER; ALTER TABLE public.vendor_reviews ENABLE TRIGGER vendor_reviews_stamp_provenance`);
      assert.equal(await one(write, [shop, id.event]), want, claim);
      await db.exec('ROLLBACK TO SAVEPOINT w');
      await as(null);
    }
  }
});

test('nobody signed out may call them, and the shared question is not itself callable', async () => {
  const open = (
    await db.query<{ n: string }>(
      `SELECT p.proname AS n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
          AND p.proname = ANY (ARRAY['acknowledge_handover','advance_schedule_block','chat_call_time_for','chat_coordinator_agree_needed',
            'expire_lapsed_quotes','paid_quote_floor_centavos','supplier_lock_refusal','resolve_event_vendor_for_contract',
            'review_is_booked_through_setnayan','review_via_vendor_import','chat_private_in_dispute','is_event_member',
            'detect_self_review_signal','may_ask_about_booking'])
          AND (has_function_privilege('anon', p.oid, 'EXECUTE')
               OR (p.proname = 'may_ask_about_booking' AND has_function_privilege('authenticated', p.oid, 'EXECUTE')))`,
    )
  ).rows.map((r) => r.n);
  assert.deepEqual(open, []);
});

test('no function a browser can call opens on membership alone', async () => {
  // A new one belongs here only with the reason a guest should be able to use it.
  const GUESTS_MAY: Record<string, string> = {
    viewer_service_card_couple_photos: 'photos a couple chose to show the guests of their own event',
  };
  const found = (
    await db.query<{ n: string }>(
      `SELECT p.proname AS n FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef AND p.prorettype <> 'trigger'::regtype
          AND p.proname <> 'current_event_ids' AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
          AND regexp_replace(p.prosrc, '--[^\n]*', '', 'g') LIKE '%current_event_ids()%' ORDER BY 1`,
    )
  ).rows.map((r) => r.n);
  assert.deepEqual(found.filter((n) => !(n in GUESTS_MAY)), []);
});

test('the migration can run twice', async () => {
  const sql = readFileSync(join(process.cwd(), '../../supabase/migrations/20271397536124_event_functions_ask_who_is_calling.sql'), 'utf8');
  await db.exec('SAVEPOINT again');
  await db.exec(sql);
  assert.equal(await ask('attending', `SELECT public.paid_quote_floor_centavos($1, $2)::text AS v`, [id.event, id.caterer]), null);
  await db.exec('ROLLBACK TO SAVEPOINT again');
});
