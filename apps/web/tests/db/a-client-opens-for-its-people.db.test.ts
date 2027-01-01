/**
 * Whose clients open. Somebody on the team who works their own clients opens a client when its service is theirs, when
 * they handle it, or when they were given its day. The owner, a manager and a seat that only looks are answered as
 * before. The clients list, the page and the brief ask the same question. Migrations replayed, real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
type Who = 'owner' | 'manager' | 'withService' | 'handles' | 'covers' | 'dayOnly' | 'neither' | 'helper' | 'branch' | 'stranger' | 'host';
const U = {} as Record<Who, string>;
const SEAT = {} as Record<Who, string>;
let shop = '';
let eventId = '';

async function ask(who: Who, sql: string, params: unknown[]): Promise<string> {
  await setAuthUid(db, U[who]);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return JSON.stringify(((await db.query(sql, params)).rows[0] as { a: unknown }).a);
  } catch (e) {
    return (e as Error).message;
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}
const brief = (who: Who, id = eventId) => ask(who, `SELECT public.get_vendor_event_brief($1) ->> 'stage' AS a`, [id]);
const open = (who: Who, id = eventId) => ask(who, `SELECT public.client_is_open_to_me($1, $2) AS a`, [shop, id]);
const mine = (who: Who) => ask(who, `SELECT public.clients_given_to_me($1) AS a`, [shop]);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec(`RESET ROLE`).catch(() => {});
  for (const k of ['owner', 'manager', 'withService', 'handles', 'covers', 'dayOnly', 'neither', 'helper', 'branch', 'stranger', 'host'] as const) {
    U[k] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k.toLowerCase()}@own.test`])).rows[0]!.id;
  }
  shop = (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Sample shop','Manila',ARRAY['catering'],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
    [U.owner],
  )).rows[0]!.id;
  for (const [who, role] of [['manager', 'admin'], ['withService', 'agent'], ['handles', 'agent'], ['covers', 'agent'], ['dayOnly', 'agent'], ['neither', 'agent'], ['helper', 'viewer']] as const) {
    SEAT[who] = (await db.query<{ id: string }>(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1,$2,$3) RETURNING vendor_team_member_id AS id`, [shop, U[who], role])).rows[0]!.id;
  }
  // A Branch Manager with the whole branch: a card filed there becomes theirs by itself.
  SEAT.branch = (await db.query<{ id: string }>(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, whole_branch_keys) VALUES ($1,$2,'agent','branch_manager',ARRAY['main']) RETURNING vendor_team_member_id AS id`, [shop, U.branch])).rows[0]!.id;
  const card = (await db.query<{ id: string }>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'catering', false) RETURNING vendor_service_id AS id`, [shop])).rows[0]!.id;
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2)`, [card, SEAT.withService]);
  eventId = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
     VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`,
  )).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, U.host]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, service_id) VALUES ($1,'catering','Booked','contracted',100000,$2,$3)`,
    [eventId, shop, card],
  );
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3)`, [eventId, shop, SEAT.handles]);
  await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, eventId, U.dayOnly, U.owner]);
});
after(async () => {
  await replay?.db.close();
});

test('the client opens for whoever was given the service, handles it, or was given its day', async () => {
  for (const who of ['withService', 'handles', 'dayOnly', 'branch'] as const) {
    assert.equal(await brief(who), '"booked"', who);
    assert.equal(await open(who), 'true', who);
    assert.equal(await mine(who), JSON.stringify([eventId]), who);
  }
});
test('it stays closed to somebody who works their own clients and was given none of it', async () => {
  assert.equal(await brief('neither'), 'not_your_client');
  assert.equal(await open('neither'), 'false');
  assert.equal(await mine('neither'), '[]');
});
test('the owner, a manager and a helper with no service are answered as before', async () => {
  for (const who of ['owner', 'manager', 'helper'] as const) {
    assert.equal(await brief(who), '"booked"', who);
    assert.equal(await open(who), 'true', who);
  }
});
test('while the one who handles it is away, the cover opens it', async () => {
  assert.equal(await brief('covers'), 'not_your_client');
  await db.query(`UPDATE public.chat_threads SET covering_member_id = $1 WHERE event_id = $2`, [SEAT.covers, eventId]);
  assert.equal(await brief('covers'), '"booked"');
  assert.equal(await brief('handles'), 'not_your_client');
  await db.query(`UPDATE public.chat_threads SET covering_member_id = NULL WHERE event_id = $1`, [eventId]);
});
test('a day that was taken back, and a paused seat, close it', async () => {
  await db.query(`UPDATE public.vendor_event_access_grants SET revoked_at = NOW() WHERE grantee_user_id = $1`, [U.dayOnly]);
  assert.equal(await brief('dayOnly'), 'not_your_client');
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE vendor_team_member_id = $1`, [SEAT.withService]);
  assert.equal(await brief('withService'), 'not_a_vendor');
  assert.equal(await open('withService'), 'false');
  assert.equal(await mine('withService'), '[]');
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NULL WHERE vendor_team_member_id = $1`, [SEAT.withService]);
});
test('an event that is no client of the shop says the same to everybody on the team', async () => {
  const other = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting) VALUES ('Another','wedding','catholic','banquet_hall') RETURNING event_id`)).rows[0]!.event_id;
  for (const who of ['owner', 'neither', 'withService'] as const) assert.equal(await brief(who, other), 'not_booked', who);
  assert.equal(await brief('stranger'), 'not_a_vendor');
  assert.equal(await open('stranger'), 'false');
});
test('an inquiry that is not booked opens for whoever has the service it asks for', async () => {
  const asks = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting) VALUES ('Asking','wedding','catholic','banquet_hall') RETURNING event_id`)).rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id, requested_service_ids)
     SELECT $1, 'catering', 'Asked', 'considering', marketplace_vendor_id, service_id, ARRAY[service_id] FROM public.event_vendors WHERE event_id = $2`,
    [asks, eventId],
  );
  for (const who of ['withService', 'branch', 'owner', 'helper'] as const) assert.equal(await brief(who, asks), '"inquiry"', who);
  for (const who of ['neither', 'handles', 'dayOnly'] as const) assert.equal(await brief(who, asks), 'not_your_client', who);
  assert.ok((await mine('withService')).includes(asks));
});
test('the seat plan and the numbers for the food ask it too', async () => {
  for (const fn of ['get_vendor_seat_plan', 'get_vendor_crew_meals', 'get_vendor_catering_metrics', 'get_vendor_headcount_rule']) {
    const said = (who: Who) => ask(who, `SELECT count(x.r)::text AS a FROM (SELECT public.${fn}($1) AS r) x`, [eventId]);
    const owner = await said('owner');
    assert.notEqual(owner, 'not_your_client', fn);
    for (const who of ['withService', 'handles', 'branch', 'manager', 'helper'] as const) assert.equal(await said(who), owner, `${fn}: ${who}`);
    assert.equal(await said('neither'), 'not_your_client', fn);
    assert.equal(await said('stranger'), 'not_a_vendor', fn);
  }
  const tools = (who: Who) => ask(who, `SELECT public.vendor_delete_sign($1, gen_random_uuid())::text AS a`, [eventId]);
  assert.equal(await tools('neither'), 'not_your_client');
  assert.notEqual(await tools('withService'), 'not_your_client');
});
test('the schedule, the forms and the shared day are read by the same people', async () => {
  const block = (await db.query<{ id: string }>(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at) VALUES ($1,'Reception','2099-12-18T10:00:00Z') RETURNING block_id AS id`, [eventId])).rows[0]!.id;
  const ev = (await db.query<{ id: string }>(`SELECT vendor_id AS id FROM public.event_vendors WHERE event_id = $1`, [eventId])).rows[0]!.id;
  await db.query(`UPDATE public.event_schedule_blocks SET responsible_vendor_ids = ARRAY[$2::uuid] WHERE block_id = $1`, [block, ev]);
  await db.query(`INSERT INTO public.event_schedule_tasks (event_id, block_id, what, vendor_id) VALUES ($1,$2,'Set the tables',$3)`, [eventId, block, ev]);
  await db.query(`INSERT INTO public.event_question_requests (event_id, vendor_profile_id) VALUES ($1,$2)`, [eventId, shop]);
  await db.query(`INSERT INTO public.event_preparation_items (event_id, vendor_profile_id, due_date, label) VALUES ($1,$2, DATE '2099-12-01','Tasting')`, [eventId, shop]);
  const reads: Array<[string, string]> = [
    ['parts', `SELECT count(*)::int AS a FROM public.event_schedule_blocks WHERE event_id = $1`],
    ['tasks', `SELECT count(*)::int AS a FROM public.event_schedule_tasks WHERE event_id = $1`],
    ['questions', `SELECT count(*)::int AS a FROM public.event_question_requests WHERE event_id = $1`],
    ['preparations', `SELECT count(*)::int AS a FROM public.event_preparation_items WHERE event_id = $1`],
    ['the call time', `SELECT count(public.chat_call_time_for($1, (SELECT vendor_profile_id FROM public.vendor_team_members WHERE user_id = auth.uid() UNION SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = auth.uid() LIMIT 1)))::int AS a`],
    ['booked', `SELECT count(*)::int AS a FROM public.current_vendor_booked_event_ids() x WHERE x = $1`],
  ];
  for (const [what, sql] of reads) {
    // The questions are read by seat: an owner without a row on the team is outside them, as before.
    const everybody: Who[] = ['manager', 'withService', 'handles', 'branch', ...(what === 'questions' ? [] : ['owner' as const]), ...(what === 'preparations' ? [] : ['helper' as const])];
    for (const who of everybody) assert.equal(await ask(who, sql, [eventId]), '1', `${what}: ${who}`);
    // A shop's planning steps are for who may add them: a Helper reads none.
    for (const who of ['neither', 'covers', ...(what === 'preparations' ? ['helper' as const] : [])] as const) assert.equal(await ask(who, sql, [eventId]), '0', `${what}: ${who}`);
  }
  for (const [what, sql] of reads.slice(0, 4)) assert.equal(await ask('host', sql, [eventId]), '1', `${what}: host`);
});
test('the food list answers for the same clients', async () => {
  await db.query(`UPDATE public.vendor_team_members SET duty = 'account_manager' WHERE vendor_team_member_id = ANY ($1::uuid[])`, [[SEAT.withService, SEAT.neither]]);
  const list = (who: Who) => ask(who, `SELECT public.vendor_event_dietary_list($1) ->> 'allowed' AS a`, [eventId]);
  for (const who of ['owner', 'withService', 'branch'] as const) assert.equal(await list(who), '"true"', who);
  assert.equal(await list('neither'), 'not_your_client');
  assert.equal(await list('stranger'), 'not_a_vendor');
});
test('a person of the event keeps reading it, whichever shop they also work for', async () => {
  const prep = `SELECT count(*)::int AS a FROM public.event_preparation_items WHERE event_id = $1`;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, U.neither]);
  assert.equal(await ask('neither', prep, [eventId]), '1');
  assert.equal(await open('neither'), 'false');
});
test('a helper seat at the event opens nothing at a shop that does not coordinate it', async () => {
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1,$2,'viewer','{"areas":{"seat_plan":"view"}}'::jsonb, NOW())`, [eventId, U.covers]);
  assert.equal(await brief('covers'), 'not_your_client');
  assert.equal(await mine('covers'), '[]');
});
test('a coordinator shop: its own people, and whoever the hosts gave a seat', async () => {
  const ev = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting) VALUES ('Coordinated','wedding','catholic','banquet_hall') RETURNING event_id`)).rows[0]!.event_id;
  const card = (await db.query<{ id: string }>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'planner_coordinator', false) RETURNING vendor_service_id AS id`, [shop])).rows[0]!.id;
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'planner_coordinator','Coordinates','contracted',$2,$3)`, [ev, shop, card]);
  const runs = (who: Who) => ask(who, `SELECT count(*)::int AS a FROM public.current_coordinator_booked_event_ids() x WHERE x = $1`, [ev]);
  for (const who of ['owner', 'manager', 'helper'] as const) assert.equal(await runs(who), '1', who);
  assert.equal(await runs('dayOnly'), '0');
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1,$2,'wedding_planner_external', '{}'::jsonb, NOW())`, [ev, U.dayOnly]);
  assert.equal(await runs('dayOnly'), '1');
  // The scan at the door asks for the hosts' seat with the seat plan, and nothing about the shop's own lists.
  const scan = (who: Who) => ask(who, `SELECT public.coordinator_seat_by_guest_qr($1, repeat('a', 32))::text AS a`, [ev]);
  await db.query(`UPDATE public.event_moderators SET permissions_json = '{"areas":{"seat_plan":"view"}}'::jsonb WHERE event_id = $1 AND user_id = $2`, [ev, U.dayOnly]);
  assert.notEqual(await scan('dayOnly'), 'seat_plan_not_shared');
  assert.notEqual(await scan('dayOnly'), 'not_your_client');
  assert.equal(await scan('handles'), 'seat_plan_not_shared');
  // The hosts' own seat opens this client to that person, and only this one.
  const elsewhere = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting) VALUES ('Coordinated too','wedding','catholic','banquet_hall') RETURNING event_id`)).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'planner_coordinator','Coordinates','contracted',$2,$3)`, [elsewhere, shop, card]);
  assert.equal(await brief('dayOnly', ev), '"booked"');
  assert.equal(await mine('dayOnly'), JSON.stringify([ev]));
  assert.equal(await brief('dayOnly', elsewhere), 'not_your_client');
  // Taken back by the hosts, and given again.
  await db.query(`UPDATE public.event_moderators SET removed_at = NOW() WHERE event_id = $1 AND user_id = $2`, [ev, U.dayOnly]);
  assert.equal(await brief('dayOnly', ev), 'not_your_client');
  assert.equal(await runs('dayOnly'), '0');
  await db.query(`UPDATE public.event_moderators SET removed_at = NULL WHERE event_id = $1 AND user_id = $2`, [ev, U.dayOnly]);
  assert.equal(await runs('dayOnly'), '1');
  // The booking is over.
  await db.query(`UPDATE public.event_vendors SET status = 'considering' WHERE event_id = $1`, [ev]);
  assert.equal(await brief('dayOnly', ev), 'not_your_client');
  assert.equal(await mine('dayOnly'), '[]');
});
test('nobody asks without signing in', async () => {
  const r = await db.query<{ a: boolean; b: boolean }>(`SELECT has_function_privilege('anon','public.clients_given_to_me(uuid)','EXECUTE') AS a, has_function_privilege('anon','public.client_is_open_to_me(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.clients_not_given_to_me()','EXECUTE') AS b`);
  assert.deepEqual(r.rows[0], { a: false, b: false });
});
