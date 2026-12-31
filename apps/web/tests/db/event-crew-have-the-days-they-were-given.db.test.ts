/**
 * EVENT CREW HAVE THE DAYS THEY WERE GIVEN (20271417500469). The Event Hub of a day, and every read behind it, answers a
 * member of the Event Crew for the days the shop gave them (`clients_given_to_me`). The owner, its managers, Marketing, a
 * Helper and the hosts are answered as before. Migrations replayed, real sessions, a row in every table asked.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
const WHO = ['owner', 'manager', 'agent', 'branch', 'helper', 'marketing', 'crew', 'given', 'crewHost', 'crewDelegate', 'crewOwnsOther', 'host'] as const;
type Who = (typeof WHO)[number];
const U = {} as Record<Who, string>;
let shop = '';
let other = '';
let E = '';
let thread = '';
let block = '';
const QUESTION = '00000000-0000-4000-8000-000000000077';

/** One value of a read, or the error's own words. */
async function ask(who: Who, sql: string, params: unknown[]): Promise<string> {
  await setAuthUid(db, U[who]);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return String(((await db.query(sql, params)).rows[0] as { a: unknown }).a);
  } catch (e) {
    return (e as Error).message;
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}

/** The rows of the day itself. Each gets one row below. */
const TABLES = [
  'event_schedule_blocks', 'event_shot_list_items', 'vendor_hub_tool_entries', 'event_song_picks', 'event_date_change_answers',
  'coordinator_access_consents', 'editorial_vendor_media', 'event_supplier_story_shares', 'event_vendor_booth_posters',
  'registered_crew_devices', 'supplier_event_wrap_ups', 'vendor_block_scripts', 'vendor_dayof_configs', 'vendor_event_sets',
  'vendor_guest_reviews', 'event_preparation_items', 'event_form_sends', 'event_question_requests', 'event_question_answers',
] as const;
const rows = (who: Who, t: string) => ask(who, `SELECT count(*)::int AS a FROM public.${t} WHERE event_id = $1`, [E]);
/** The answers behind the page. */
const READS: Record<string, [string, () => unknown[]]> = {
  brief: [`SELECT public.get_vendor_event_brief($1) ->> 'stage' AS a`, () => [E]],
  headcount: [`SELECT (public.get_vendor_headcount_rule($1) IS NOT NULL)::text AS a`, () => [E]],
  catering: [`SELECT (public.get_vendor_catering_metrics($1) IS NOT NULL)::text AS a`, () => [E]],
  crewMeals: [`SELECT count(*)::int AS a FROM public.get_vendor_crew_meals($1)`, () => [E]],
  seatPlan: [`SELECT (public.get_vendor_seat_plan($1) IS NOT NULL)::text AS a`, () => [E]],
  dietary: [`SELECT public.vendor_event_dietary_list($1) ->> 'allowed' AS a`, () => [E]],
  services: [`SELECT cardinality(public.get_vendor_booked_service_categories($1)) AS a`, () => [E]],
  callTime: [`SELECT (public.chat_call_time_for($1, $2) IS NOT NULL)::text AS a`, () => [E, shop]],
  booked: [`SELECT ($1::uuid IN (SELECT public.current_vendor_booked_event_ids()))::text AS a`, () => [E]],
  bookedDays: [`SELECT count(event_id)::int AS a FROM public.shop_booked_days($1)`, () => [shop]],
  closedDay: [`SELECT max(client_name) AS a FROM public.shop_closed_days($1)`, () => [shop]],
  inTheChat: [`SELECT public.chat_is_in_thread($1)::text AS a`, () => [thread]],
};
const read = (who: Who, k: string) => ask(who, READS[k]![0], READS[k]![1]());

/** A row of any table: the columns given, and something of the right kind in every other column that must have one. */
async function row(table: string, given: Record<string, unknown>) {
  // What a column may hold is not asked here, only who reads the row.
  for (const c of (await db.query<{ n: string }>(`SELECT conname::text n FROM pg_constraint WHERE conrelid = ('public.' || $1)::regclass AND contype = 'c'`, [table])).rows) {
    await db.exec(`ALTER TABLE public.${table} DROP CONSTRAINT "${c.n}"`);
  }
  const cols = (await db.query<{ n: string; t: string; e: string | null }>(
    `SELECT a.attname::text n, format_type(a.atttypid, NULL) t, (SELECT min(enumlabel) FROM pg_enum WHERE enumtypid = a.atttypid) e
       FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = ('public.' || $1)::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attnotnull AND d.adbin IS NULL AND a.attidentity = '' AND a.attgenerated = ''`,
    [table],
  )).rows;
  const v: Record<string, unknown> = {};
  for (const c of cols) {
    v[c.n] = c.e ?? (c.t === 'uuid' ? '00000000-0000-4000-8000-000000000009' : c.t === 'date' ? '2099-12-18' : /timestamp/.test(c.t) ? '2099-12-18 08:00+00' : c.t === 'boolean' ? false : /int|numeric/.test(c.t) ? 1 : /json/.test(c.t) ? '{}' : c.t.endsWith('[]') ? '{}' : 'x');
  }
  Object.assign(v, given);
  const k = Object.keys(v);
  await db.query(`INSERT INTO public.${table} (${k.join(',')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(',')})`, k.map((x) => v[x]));
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec(`RESET ROLE`).catch(() => {});
  for (const k of WHO) {
    U[k] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k.toLowerCase()}@days.test`])).rows[0]!.id;
  }
  const newShop = async (owner: string, name: string) => (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,$2,'Manila',ARRAY['catering'],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`, [owner, name])).rows[0]!.id;
  shop = await newShop(U.owner, 'Sample shop');
  other = await newShop(U.crewOwnsOther, 'Another shop');
  for (const [who, role, duty] of [['manager', 'admin', 'shop_manager'], ['agent', 'agent', 'account_manager'], ['branch', 'agent', 'branch_manager'], ['helper', 'viewer', 'helper'], ['marketing', 'viewer', 'marketing'],
    ['crew', 'viewer', 'event_crew'], ['given', 'viewer', 'event_crew'], ['crewHost', 'viewer', 'event_crew'], ['crewDelegate', 'viewer', 'event_crew'], ['crewOwnsOther', 'viewer', 'event_crew']] as const) {
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1,$2,$3,$4)`, [shop, U[who], role, duty]);
  }
  E = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
     VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`)).rows[0]!.event_id;
  for (const who of ['host', 'crewHost'] as const) await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [E, U[who]]);
  const card = (await db.query<{ id: string }>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'catering', false) RETURNING vendor_service_id AS id`, [shop])).rows[0]!.id;
  const ev = (await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, service_id, requested_service_ids) VALUES ($1,'catering','Booked','contracted',100000,$2,$3,ARRAY[$3::uuid]) RETURNING vendor_id AS id`, [E, shop, card])).rows[0]!.id;
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id) VALUES ($1,'band_dj','Other','contracted',1000,$2)`, [E, other]);
  thread = (await db.query<{ id: string }>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1,$2,'accepted') RETURNING thread_id AS id`, [E, shop])).rows[0]!.id;
  await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, E, U.given, U.owner]);

  // Rows of the day, written as the table's owner with the other tables' rules resting (they are not what is asked here).
  await db.exec(`SET session_replication_role = replica`);
  await row('event_moderators', { event_id: E, user_id: U.crewDelegate, accepted_at: '2026-01-01', removed_at: null });
  await db.query(`INSERT INTO public.event_floor_plan (event_id, published_at) VALUES ($1, now()) ON CONFLICT (event_id) DO UPDATE SET published_at = now()`, [E]);
  block = (await db.query<{ id: string }>(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at, block_type, responsible_vendor_ids) VALUES ($1,'Dinner','2099-12-18 18:00+00','custom',ARRAY[$2::uuid]) RETURNING block_id AS id`, [E, ev])).rows[0]!.id;
  await row('vendor_questions', { question_id: QUESTION, vendor_profile_id: shop });
  for (const t of TABLES) {
    if (t === 'event_schedule_blocks') continue;
    const has = async (c: string) => (await db.query(`SELECT 1 FROM pg_attribute WHERE attrelid = ('public.' || $1)::regclass AND attname = $2 AND NOT attisdropped`, [t, c])).rows.length > 0;
    await row(t, { event_id: E, ...((await has('vendor_profile_id')) ? { vendor_profile_id: shop } : {}), ...((await has('block_id')) ? { block_id: block } : {}), ...((await has('event_vendor_id')) ? { event_vendor_id: ev } : {}), ...(t === 'event_question_answers' ? { question_id: QUESTION } : {}) });
  }
  await row('vendor_schedule_pool_bookings', { event_id: E, vendor_profile_id: shop, event_vendor_id: ev, booked_date: '2099-12-18', released_at: null });
  await row('vendor_calendar_blocks', { vendor_profile_id: shop, client_name: 'A client' });
  await db.exec(`SET session_replication_role = origin`);
});
after(async () => {
  await replay?.db.close();
});


const RPC = Object.keys(READS);
const FULL = { brief: 'booked', headcount: 'false', catering: 'true', crewMeals: '0', seatPlan: 'true', dietary: 'true', services: '1', callTime: 'true', booked: 'true', bookedDays: '1', closedDay: 'A client', inTheChat: 'true' };
const same = async (who: Who, want: Record<string, string>) => {
  const got: Record<string, string> = {};
  for (const k of RPC) got[k] = await read(who, k);
  assert.deepEqual(got, want, who);
};
/** The tables this person reads no row of. */
const noRowOf = async (who: Who) => {
  const out: string[] = [];
  for (const t of TABLES) if ((await rows(who, t)) === '0') out.push(t);
  return out;
};

test('a day that was not given: no row of it and no answer about it', async () => {
  for (const t of TABLES) assert.equal(await rows('crew', t), '0', t);
  const no = 'not_your_client';
  await same('crew', { brief: no, headcount: no, catering: no, crewMeals: no, seatPlan: no, dietary: no, services: '0', callTime: 'false', booked: 'false', bookedDays: '0', closedDay: 'null', inTheChat: 'false' });
});

test('the same seat with the day given: every row of it, and the shop’s day without the name on it', async () => {
  // The preparation list is not for a seat that only reads, given or not.
  assert.deepEqual(await noRowOf('given'), ['event_preparation_items']);
  await same('given', { ...FULL, closedDay: 'null' });
});

test('the switch turned off closes it at once, and turned on opens it', async () => {
  const set = (at: string | null) => db.query(`UPDATE public.vendor_event_access_grants SET revoked_at = $1 WHERE grantee_user_id = $2`, [at, U.given]);
  await set('2026-01-01');
  for (const t of TABLES) assert.equal(await rows('given', t), '0', t);
  assert.equal(await read('given', 'brief'), 'not_your_client');
  await set(null);
  assert.equal(await rows('given', 'event_schedule_blocks'), '1');
  assert.equal(await read('given', 'brief'), 'booked');
});

test('the owner, a Shop Manager, a Branch Manager, a Helper and Marketing read as before', async () => {
  // Three of the rows are read through a seat on the team, two of them by whoever wrote them.
  assert.deepEqual(await noRowOf('owner'), ['editorial_vendor_media', 'vendor_block_scripts', 'event_form_sends', 'event_question_requests', 'event_question_answers']);
  await same('owner', FULL);
  assert.deepEqual(await noRowOf('manager'), []);
  await same('manager', FULL);
  assert.deepEqual(await noRowOf('branch'), []);
  await same('branch', { ...FULL, closedDay: 'null' });
  for (const who of ['helper', 'marketing'] as const) {
    assert.deepEqual(await noRowOf(who), ['event_preparation_items']);
    await same(who, { ...FULL, dietary: 'not_a_vendor' });
  }
});

test('an Account Manager reads the clients in their name, as before', async () => {
  assert.deepEqual(await noRowOf('agent'), ['event_schedule_blocks', 'event_shot_list_items', 'vendor_hub_tool_entries', 'event_song_picks', 'event_preparation_items', 'event_form_sends', 'event_question_requests', 'event_question_answers']);
  assert.equal(await read('agent', 'brief'), 'not_your_client');
  assert.equal(await read('agent', 'services'), '1');
});

test('somebody on the crew who also hosts the event, helps its hosts or owns another booked shop keeps that seat’s rows', async () => {
  const host = await noRowOf('host');
  const crewHost = await noRowOf('crewHost');
  assert.deepEqual(crewHost.filter((t) => !host.includes(t)), []);
  assert.equal(await rows('crewDelegate', 'event_schedule_blocks'), '1');
  assert.deepEqual(await noRowOf('crewOwnsOther'), ['event_preparation_items']);
  assert.equal(await read('crewOwnsOther', 'brief'), 'booked');
  for (const who of ['crewHost', 'crewDelegate', 'crewOwnsOther'] as const) assert.equal(await read(who, 'inTheChat'), 'true', who);
});

test('a new table of an event that every seat of the shop reads asks which days are the crew’s', async () => {
  const r = await db.query<{ t: string }>(
    `SELECT DISTINCT p.tablename AS t FROM pg_policies p
      WHERE p.schemaname = 'public' AND p.permissive = 'PERMISSIVE'
        AND EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = p.tablename AND c.column_name = 'event_id')
        AND concat(p.qual, p.with_check) ~ 'current_vendor_ids\\(\\)' AND concat(p.qual, p.with_check) !~ 'booked_event_ids'
        AND NOT EXISTS (SELECT 1 FROM pg_policies q WHERE q.schemaname = 'public' AND q.tablename = p.tablename AND q.permissive = 'RESTRICTIVE' AND q.cmd IN ('ALL', 'SELECT')
                          AND q.qual ~ '(crew_days_not_given_to_me|clients_not_given_to_me)')
      ORDER BY 1`,
  );
  // The hosts' answers are read through the request or the form that was sent, and both of those ask.
  assert.deepEqual(r.rows.map((x) => x.t), ['event_question_answers']);
});

test('the list is asked once for a whole read, not once a row', async () => {
  await setAuthUid(db, U.given);
  await db.exec(`SET ROLE authenticated`);
  try {
    for (const t of ['event_schedule_blocks', 'vendor_dayof_configs']) {
      const plan = (await db.query<{ 'QUERY PLAN': string }>(`EXPLAIN SELECT * FROM public.${t}`)).rows.map((x) => x['QUERY PLAN']).join('\n');
      assert.match(plan, /hashed SubPlan|InitPlan/, t);
      assert.doesNotMatch(plan.replace(/hashed SubPlan/g, ''), /\(SubPlan/, t);
    }
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
});
