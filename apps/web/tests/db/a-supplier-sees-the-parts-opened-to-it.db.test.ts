/**
 * A SUPPLIER SEES THE PARTS OPENED TO IT (migration 20271403505218, 25 Dec 2026).
 *
 * "They only see these specific parts" (owner, 8 Nov 2026). A supplier's seat reads the open parts, its own shop's rows
 * and what every booked supplier sees; it changes nothing the hosts' side changes. Everyone else is where they were. Real
 * sessions on the replayed schema, and a scan of every read rule that admits a seat without asking about a part.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const shop: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Ask as this person and put everything back; a refusal is its message. */
async function as<T = unknown>(who: string, sql: string, args: unknown[] = []): Promise<T | string | null> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const sees = (who: string, table: string) => as<string>(who, `SELECT count(*)::text AS v FROM public.${table} WHERE event_id = $1`, [event]);
const open = (who: string, areas: Record<string, unknown>) =>
  db.query(`UPDATE public.event_moderators SET permissions_json = jsonb_build_object('areas', $3::jsonb) WHERE event_id = $1 AND user_id = $2`, [event, uid[who], JSON.stringify(areas)]);
const PEOPLE = ['host', 'planner', 'helper', 'booked', 'caterer', 'hostshop'];

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of PEOPLE)
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@open-parts.test`]))!;
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Parts', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type)
     SELECT $1, u, CASE WHEN u IN ($2::uuid, $3::uuid) THEN 'couple' ELSE 'coordinator' END::public.member_type FROM unnest($4::uuid[]) u`,
    [event, uid.host, uid.hostshop, PEOPLE.map((p) => uid[p])],
  );
  for (const [who, kind, category] of [['booked', 'planner_coordinator', 'planner_coordinator'], ['caterer', 'catering', 'catering'], ['hostshop', 'photography', 'photographer']] as const) {
    shop[who] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], `Shop ${who}`, kind],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop[who], uid[who]]);
    await db.query(
      `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, $2, $3::public.vendor_category, 'contracted', $4)`,
      [event, `Shop ${who}`, category, shop[who]],
    );
    await db.query(
      `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
       VALUES ($1, $2, 'Quote', 'sent', 100000, now(), '[]'::jsonb, '{}'::jsonb, (NOW() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb)`,
      [event, shop[who]],
    );
  }
  for (const [who, role, areas] of [
    ['planner', 'wedding_planner_external', COORDINATOR_AREAS],
    ['booked', 'wedding_planner_external', COORDINATOR_AREAS],
    ['caterer', 'wedding_planner_external', { seat_plan: 'view' }],
    ['helper', 'viewer', { schedule: 'view', vendors: 'view' }],
  ] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), jsonb_build_object('areas', $4::jsonb))
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now(), removed_at = NULL, permissions_json = EXCLUDED.permissions_json`,
      [event, uid[who], role, JSON.stringify(areas)],
    );
  await db.query(`INSERT INTO public.event_editorial (event_id) VALUES ($1) ON CONFLICT DO NOTHING`, [event]);
  await db.query(`INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_user_id) VALUES ($1, 'host', 'request', 'More ice', $2)`, [event, uid.host]);
  await db.query(`INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1, $2, $4, 'Yours'), ($1, $3, $4, 'Not yours')`, [event, shop.caterer, shop.hostshop, uid.host]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('a caterer with the seat plan reads its own rows and nothing of the other parts', async () => {
  assert.equal(await sees('caterer', 'event_editorial'), '0');
  assert.equal(await sees('caterer', 'event_day_requests'), '0');
  assert.equal(await as('caterer', `SELECT string_agg(body, ',') AS v FROM public.event_stage_notes WHERE event_id = $1`, [event]), 'Yours');
  assert.equal(await as('caterer', `SELECT string_agg(vendor_profile_id::text, ',') AS v FROM public.vendor_proposals WHERE event_id = $1`, [event]), shop.caterer);
});

test('each part opened brings that part, and closing it takes it back at once', async () => {
  await open('caterer', { invitations: 'view', schedule: 'view' });
  assert.equal(await sees('caterer', 'event_editorial'), '1');
  assert.equal(await sees('caterer', 'event_day_requests'), '1');
  assert.equal(await sees('caterer', 'vendor_proposals'), '1');
  await open('caterer', { seat_plan: 'view' });
  assert.equal(await sees('caterer', 'event_editorial'), '0');
});

test('it proposes and does not change; its own ask on the day still goes in', async () => {
  await open('caterer', { schedule: 'edit', guest_list: 'edit', vendors: 'edit' });
  assert.equal(await as('caterer', `SELECT public.is_limited_helper($1) AS v`, [event]), true);
  for (const area of ['schedule', 'guest_list', 'vendors', null])
    assert.equal(await as('caterer', `SELECT public.helper_may_change($1, $2) AS v`, [event, area]), false, String(area));
  const ask = `INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_user_id, author_vendor_profile_id) VALUES ($1, $2::public.day_request_origin, 'request', 'x', $3, $4) RETURNING 'in' AS v`;
  assert.equal(await as('caterer', ask, [event, 'vendor', uid.caterer, shop.caterer]), 'in');
  assert.match(String(await as('caterer', ask, [event, 'coordinator', uid.caterer, null])), /^refused/);
  assert.equal(await as('caterer', `UPDATE public.event_day_requests SET body = 'changed' WHERE event_id = $1 RETURNING 'in' AS v`, [event]), null);
  assert.match(
    String(await as('caterer', `INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1, $2, $3, 'x') RETURNING 'in' AS v`, [event, shop.hostshop, uid.caterer])),
    /^refused/,
  );
  await open('caterer', { seat_plan: 'view' });
});

test('the team’s channel and a guest’s message go to the hosts’ side, not to a supplier’s seat', async () => {
  const here = (who: string) => as(who, `SELECT public.event_team_presence_can_access('event-team:' || $1) AS v`, [event]);
  assert.equal(await here('caterer'), false);
  for (const who of PEOPLE.filter((p) => p !== 'caterer')) assert.equal(await here(who), true, who);
  const told = (await db.query<{ u: string }>(`SELECT user_id::text AS u FROM public.day_message_coordinator_ids($1)`, [event])).rows.map((r) => r.u);
  assert.deepEqual(told.sort(), [uid.planner, uid.booked, uid.helper].sort());
});

test('the booked coordinator, the hosts’ planner, a helper and a host with a booked shop are where they were', async () => {
  for (const who of ['host', 'hostshop', 'planner', 'booked', 'helper']) {
    assert.equal(await as(who, `SELECT count(*)::text AS v FROM public.seat_closed_event_ids(NULL)`), '0', who);
    assert.equal(await sees(who, 'event_editorial'), '1', who);
    assert.equal(await sees(who, 'event_day_requests'), '1', who);
    assert.equal(await sees(who, 'event_stage_notes'), '2', who);
    if (who !== 'helper') assert.equal(await as(who, `SELECT public.is_limited_helper($1) AS v`, [event]), false, who);
  }
  for (const who of ['host', 'planner', 'booked']) assert.equal(await sees(who, 'vendor_proposals'), '3', who);
});

test('the hosts’ list names each supplier’s seat by its shop, and the server alone asks', async () => {
  const listed = async () =>
    (await db.query<{ user_id: string; vendor_profile_id: string; shop_name: string; coordination: boolean }>(`SELECT * FROM public.supplier_seats($1)`, [event])).rows;
  assert.deepEqual(await listed(), [{ user_id: uid.caterer, vendor_profile_id: shop.caterer, shop_name: 'Shop caterer', coordination: false }]);
  assert.match(String(await as('host', `SELECT count(*)::text AS v FROM public.supplier_seats($1)`, [event])), /^refused/);
  await db.exec('SAVEPOINT s');
  await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE event_id = $1 AND marketplace_vendor_id = $2`, [event, shop.booked]);
  assert.equal((await listed()).find((r) => r.user_id === uid.booked)?.coordination, true, 'a coordination shop not booked yet says so');
  await db.exec('ROLLBACK TO SAVEPOINT s');
});

test('a coordination shop not yet booked has the parts it was given, and the rest once booked', async () => {
  const book = (status: string) => db.query(`UPDATE public.event_vendors SET status = $3::public.vendor_status WHERE event_id = $1 AND marketplace_vendor_id = $2`, [event, shop.booked, status]);
  await book('shortlisted');
  assert.equal(await sees('booked', 'event_day_requests'), '1', 'Schedule was opened');
  assert.equal(await as('booked', `SELECT public.helper_may_change($1, NULL) AS v`, [event]), false);
  await open('booked', { seat_plan: 'view' });
  assert.equal(await sees('booked', 'event_day_requests'), '0');
  await book('contracted');
  assert.equal(await sees('booked', 'event_day_requests'), '1');
  await open('booked', COORDINATOR_AREAS);
});

/** Read rules that admit a seat by itself and stay open to a supplier's seat, each with its reason. */
const STAYS_OPEN: Record<string, string> = {
  events: 'the event itself: name, day and place',
  event_moderators: 'their own seat',
  event_site_drafts: 'the Hub, to look at',
  event_colour_changes: 'the Mood Board, to look at',
  event_colour_grants: 'the Mood Board, to look at',
  event_colour_grants_coordinator: 'the Mood Board, to look at',
  moodboard_part_finalizations: 'the Mood Board, to look at',
  event_part_editor_locks: 'who is on the Mood Board now',
  event_access_requests: 'what they asked the hosts',
  event_change_requests: 'what they asked the hosts',
  coordinator_broadcasts: 'an announcement goes to everyone on the event',
  event_feature_policy_override: 'which parts of the app are on for the event',
  event_schedule_blocks: 'the public programme; the rest asks the schedule area',
  event_schedule_tasks: 'a booked supplier’s own calls',
  event_schedule_task_contacts: 'a booked supplier’s own calls',
  registered_crew_devices: 'a booked supplier’s own crew',
  event_supplier_story_shares: 'a shop’s own share',
  supplier_scan_claims: 'a shop’s own hand-over',
  supplier_scan_sessions: 'a shop’s own hand-over',
  guest_group_memberships: 'read through the guest groups, which are closed',
  patiktok_render_job_clips: 'read through the render jobs, which are closed',
  orders: 'answered by the money rules',
  booking_change_asks: 'follows the chat',
  chat_decision_messages: 'follows the chat',
  chat_decision_topics: 'follows the chat',
  chat_message_hearts: 'follows the chat',
  chat_messages: 'follows the chat',
  chat_poll_choices: 'follows the chat',
  chat_poll_votes: 'follows the chat',
  chat_polls: 'follows the chat',
  chat_thread_members: 'follows the chat',
  chat_threads: 'follows the chat',
};

test('every read rule that admits a seat by itself asks about the part, or is named here', async () => {
  const rows = (
    await db.query<{ t: string; closed: boolean }>(
      `SELECT p.tablename AS t, bool_or(r.policyname IS NOT NULL) AS closed
         FROM pg_policies p
         LEFT JOIN pg_policies r ON r.schemaname = 'public' AND r.tablename = p.tablename AND r.permissive = 'RESTRICTIVE' AND r.qual ~ 'seat_closed_event_ids'
        WHERE p.schemaname = 'public' AND p.permissive = 'PERMISSIVE' AND p.cmd IN ('SELECT', 'ALL')
          AND p.qual ~ 'coordinator|event_moderators|current_event_team_ids|current_moderator_event_ids|is_event_member|current_thread_ids'
          AND (p.qual !~ 'area_level' OR p.qual ~ 'current_event_team_ids')
        GROUP BY 1 ORDER BY 1`,
    )
  ).rows;
  assert.ok(rows.length > 60, `only ${rows.length} rules found — did the scan break?`);
  assert.deepEqual(rows.filter((r) => !r.closed && !STAYS_OPEN[r.t]).map((r) => r.t), []);
  assert.deepEqual(rows.filter((r) => r.closed && STAYS_OPEN[r.t]).map((r) => r.t), [], 'named as open, but it asks about the part');
  const found = new Set(rows.map((r) => r.t));
  assert.deepEqual(Object.keys(STAYS_OPEN).filter((t) => !found.has(t)), [], 'a named reason for a rule that is gone');
});
