/**
 * WHO CHANGES A SHOP'S LISTS ON THE EVENT DAY (migrations 20271417500464, 20271417500465). Whoever may change the client, Event Crew given
 * the event, and a teammate the shop switched on for that event. A Helper reads and changes nothing; a crew seat without
 * the event does neither (20271417500469). An Account or Branch Manager
 * chooses the day's tools for the events given to them. Hosts and the other booked shops keep theirs. Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let second = '';
type Client = { event: string; block: string; entry: string; shot: string; request: string };
let client = {} as Client;
let other = {} as Client;

const GIVEN = ['accountManager', 'branchManager', 'crew'] as const;
const YES = ['owner', 'manager', ...GIVEN] as const;
const READS = ['helper', 'helperWithTheCard'] as const;
const NO = [...READS, 'crewNotGiven', 'otherAccountManager', 'marketing', 'pausedManager', 'pausedCrew', 'anotherShop', 'stranger'] as const;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
const run = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).affectedRows ?? 0;

async function aside<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('SAVEPOINT s');
  try {
    return await fn();
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s');
  }
}
async function as(who: string, fn: () => Promise<unknown>): Promise<string> {
  await db.exec('SAVEPOINT a');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('RESET ROLE');
    return value ? 'yes' : 'nothing';
  } catch (e) {
    if ((e as Error).name === 'AssertionError') throw e;
    await db.exec('ROLLBACK TO SAVEPOINT a');
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
/** Yes for those who work the day, no for the rest, and no on an event given to nobody here. */
async function byWhom(step: (c: Client, who: string) => Promise<unknown>, no: readonly string[] = NO, yes: readonly string[] = YES) {
  for (const who of yes) assert.equal(await aside(() => as(who, () => step(client, who))), 'yes', who);
  for (const who of no) assert.notEqual(await aside(() => as(who, () => step(client, who))), 'yes', `${who} went through`);
  for (const who of GIVEN) assert.notEqual(await aside(() => as(who, () => step(other, who))), 'yes', `${who} on an event not given`);
}

async function newClient(name: string): Promise<Client> {
  const event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date, 'day') RETURNING event_id AS v`,
    [name],
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.host]);
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'planner_coordinator','Sample shop','contracted',$2)`, [event, shop]);
  const block = (await one<string>(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at) VALUES ($1,'Dinner', now()) RETURNING block_id AS v`, [event]))!;
  const entry = (await one<string>(`INSERT INTO public.vendor_hub_tool_entries (event_id, vendor_profile_id, tool_key, label, qty, position) VALUES ($1,$2,'queue_counter','Prints',3,0) RETURNING entry_id AS v`, [event, shop]))!;
  const shot = (await one<string>(`INSERT INTO public.event_shot_list_items (event_id, vendor_profile_id, label, position) VALUES ($1,$2,'Family',0) RETURNING item_id AS v`, [event, shop]))!;
  const request = (await one<string>(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id) VALUES ($1,'couple','More chairs',$2) RETURNING request_id AS v`, [event, U.host]))!;
  return { event, block, entry, shot, request };
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...YES, ...NO, 'host', 'elsewhere'])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@day.test`]))!;
  const newShop = async (owner: string, name: string, service: string) =>
    (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [U[owner], name, service],
    ))!;
  const seat = async (at: string, who: string, role: string, duty: string, paused = false) =>
    (await one<string>(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) ON CONFLICT (vendor_profile_id, user_id) DO UPDATE SET duty = EXCLUDED.duty RETURNING vendor_team_member_id AS v`,
      [at, U[who], role, duty, paused],
    ))!;
  shop = await newShop('owner', 'Sample shop', 'planner_coordinator');
  for (const [who, role, duty, paused] of [
    ['owner', 'owner', 'shop_manager', false],
    ['manager', 'admin', 'shop_manager', false],
    ['accountManager', 'agent', 'account_manager', false],
    ['branchManager', 'agent', 'branch_manager', false],
    ['otherAccountManager', 'agent', 'account_manager', false],
    ['crew', 'viewer', 'event_crew', false],
    ['crewNotGiven', 'viewer', 'event_crew', false],
    ['pausedCrew', 'viewer', 'event_crew', true],
    ['pausedManager', 'admin', 'shop_manager', true],
    ['helper', 'viewer', 'helper', false],
    ['helperWithTheCard', 'viewer', 'helper', false],
    ['marketing', 'viewer', 'marketing', false],
  ] as const)
    SEAT[who] = await seat(shop, who, role, duty, paused);
  client = await newClient('Sample');
  other = await newClient('Second');
  const card = await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'wedding_coordination', false, 50000) RETURNING vendor_service_id AS v`, [shop]);
  await db.query(`UPDATE public.event_vendors SET service_id = $2 WHERE event_id = $1`, [client.event, card]);
  for (const who of [...GIVEN, 'pausedCrew', 'helperWithTheCard'])
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  second = await newShop('elsewhere', 'Second shop', 'photography');
  await seat(second, 'anotherShop', 'admin', 'shop_manager');
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'photographer','Second shop','contracted',$2)`, [client.event, second]);
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

/** The shop switches this person on for the event (Hub, Crew). */
const lent = async (who: string, at: string) =>
  void (await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [at, client.event, U[who], U.owner]));
const put = (c: Client, at = shop) => one<string>(`INSERT INTO public.vendor_event_sets (event_id, vendor_profile_id, name, slot_type, position) VALUES ($1,$2,'First set','prelude',1) RETURNING set_id AS v`, [c.event, at]);

test('counts, scores and ticks: whoever works the day; a Helper reads', async () => {
  await byWhom((c) => run(`UPDATE public.vendor_hub_tool_entries SET qty = qty + 1 WHERE entry_id = $1`, [c.entry]));
  await byWhom((c) => run(`INSERT INTO public.vendor_hub_tool_entries (event_id, vendor_profile_id, tool_key, label, qty, position) VALUES ($1,$2,'queue_counter','More',0,1)`, [c.event, shop]));
  await byWhom((c) => run(`DELETE FROM public.vendor_hub_tool_entries WHERE entry_id = $1`, [c.entry]));
  for (const who of READS) assert.equal(await as(who, () => one(`SELECT label AS v FROM public.vendor_hub_tool_entries WHERE entry_id = $1`, [client.entry])), 'yes', who);
  assert.equal(await as('crewNotGiven', () => one(`SELECT label AS v FROM public.vendor_hub_tool_entries WHERE entry_id = $1`, [client.entry])), 'nothing');
});

test('the shot list', async () => {
  await byWhom((c) => run(`UPDATE public.event_shot_list_items SET captured_at = now() WHERE item_id = $1`, [c.shot]));
  await byWhom((c) => run(`INSERT INTO public.event_shot_list_items (event_id, vendor_profile_id, label, position) VALUES ($1,$2,'More',1)`, [c.event, shop]));
  await byWhom((c) => run(`DELETE FROM public.event_shot_list_items WHERE item_id = $1`, [c.shot]));
  for (const who of READS) assert.equal(await as(who, () => one(`SELECT label AS v FROM public.event_shot_list_items WHERE item_id = $1`, [client.shot])), 'yes', who);
  assert.equal(await as('crewNotGiven', () => one(`SELECT label AS v FROM public.event_shot_list_items WHERE item_id = $1`, [client.shot])), 'nothing');
});

test('the script', async () => {
  await byWhom((c) => run(`INSERT INTO public.vendor_block_scripts (event_id, block_id, vendor_profile_id, body) VALUES ($1,$2,$3,'Welcome')`, [c.event, c.block, shop]));
});

test('a photo added to the story is taken away by whoever has the client, or by the crew who added it', async () => {
  const add = async (c: Client, by: string) =>
    void (await db.query(`INSERT INTO public.editorial_vendor_media (event_id, vendor_profile_id, media_type, still_r2_key, created_by) VALUES ($1,$2,'photo','r2://sample/a.jpg',$3)`, [c.event, shop, U[by]]));
  const take = (c: Client) => run(`DELETE FROM public.editorial_vendor_media WHERE event_id = $1 AND vendor_profile_id = $2`, [c.event, shop]);
  const tryIt = (who: string, c: Client, by: string) => aside(async () => (await add(c, by), as(who, () => take(c))));
  for (const who of ['owner', 'manager', 'accountManager', 'branchManager']) assert.equal(await tryIt(who, client, 'owner'), 'yes', who);
  assert.equal(await tryIt('crew', client, 'crew'), 'yes');
  assert.notEqual(await tryIt('crew', client, 'owner'), 'yes');
  for (const who of NO) for (const by of ['owner', who]) assert.notEqual(await tryIt(who, client, by), 'yes', `${who} by ${by}`);
});

test('a set and its songs: whoever works the day, and somebody lent the day by that shop', async () => {
  await byWhom((c) => put(c));
  await aside(async () => {
    const set = await put(client);
    const theirs = await put(client, second);
    const song = await one<number>(`INSERT INTO public.songs (title) VALUES ('Sample song') RETURNING song_id AS v`);
    await db.query(`INSERT INTO public.vendor_songs (vendor_profile_id, song_id) VALUES ($1,$2)`, [shop, song]);
    const addSong = () => run(`INSERT INTO public.vendor_event_set_songs (set_id, song_id, position) VALUES ($1,$2,0)`, [set, song]);
    const rename = (id: string | null) => run(`UPDATE public.vendor_event_sets SET name = 'Second set' WHERE set_id = $1`, [id]);
    const drop = () => run(`DELETE FROM public.vendor_event_sets WHERE set_id = $1`, [set]);
    for (const step of [addSong, () => rename(set), drop]) {
      for (const who of YES) assert.equal(await aside(() => as(who, step)), 'yes', who);
      for (const who of NO) assert.notEqual(await aside(() => as(who, step)), 'yes', who);
      assert.equal(await aside(async () => (await lent('stranger', shop), as('stranger', step))), 'yes', 'lent the day');
      assert.notEqual(await aside(async () => (await lent('stranger', second), as('stranger', step))), 'yes', 'lent the day by another shop');
      assert.equal(await aside(async () => (await lent('helper', shop), as('helper', step))), 'yes', 'a Helper switched on for the event');
    }
    assert.notEqual(await aside(() => as('accountManager', () => rename(theirs))), 'yes', 'another shop’s set');
    // Read by that shop's team, whoever it switched on, and the couple; never through another shop's switch.
    await addSong();
    const reads = [
      [() => one(`SELECT name AS v FROM public.vendor_event_sets WHERE set_id = $1`, [set]), () => one(`SELECT name AS v FROM public.vendor_event_sets WHERE set_id = $1`, [theirs])],
      [() => one(`SELECT set_id AS v FROM public.vendor_event_set_songs WHERE set_id = $1`, [set]), () => one(`SELECT set_id AS v FROM public.vendor_event_set_songs WHERE set_id = $1`, [theirs])],
    ] as const;
    await db.query(`INSERT INTO public.vendor_event_set_songs (set_id, song_id, position) VALUES ($1,$2,0)`, [theirs, song]);
    for (const [ours, theirsRead] of reads) {
      for (const who of [...YES, ...READS, 'host']) assert.equal(await as(who, ours), 'yes', who);
      for (const who of ['anotherShop', 'stranger', 'crewNotGiven', 'pausedCrew', 'pausedManager']) assert.notEqual(await as(who, ours), 'yes', who);
      for (const who of [...YES, ...READS]) assert.notEqual(await as(who, theirsRead), 'yes', who);
      await aside(async () => {
        await lent('stranger', shop);
        assert.equal(await as('stranger', ours), 'yes');
        assert.notEqual(await as('stranger', theirsRead), 'yes');
      });
    }
  });
});

test('a teammate the shop switched on for the event works that day, whatever the role', async () => {
  const steps: Record<string, (who: string) => Promise<unknown>> = {
    count: () => run(`UPDATE public.vendor_hub_tool_entries SET qty = qty + 1 WHERE entry_id = $1`, [client.entry]),
    shot: () => run(`UPDATE public.event_shot_list_items SET captured_at = now() WHERE item_id = $1`, [client.shot]),
    script: () => run(`INSERT INTO public.vendor_block_scripts (event_id, block_id, vendor_profile_id, body) VALUES ($1,$2,$3,'Welcome')`, [client.event, client.block, shop]),
    request: (who) => run(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_vendor_profile_id) VALUES ($1,'vendor','Late van',$2,$3)`, [client.event, U[who], shop]),
    set: () => put(client),
  };
  for (const [name, step] of Object.entries(steps)) {
    for (const who of ['helper', 'marketing', 'crewNotGiven', 'otherAccountManager'])
      assert.equal(await aside(async () => (await lent(who, shop), as(who, () => step(who)))), 'yes', `${who}: ${name}`);
    // Without a seat a switch opens the sets alone.
    assert.equal((await aside(async () => (await lent('stranger', shop), as('stranger', () => step('stranger'))))) === 'yes', name === 'set', `stranger: ${name}`);
    // A paused seat waits; the switch stands, and works again when the seat does.
    for (const who of ['pausedCrew', 'pausedManager'])
      await aside(async () => {
        await lent(who, shop);
        assert.notEqual(await aside(() => as(who, () => step(who))), 'yes', `${who}: ${name}`);
        if (name === 'set') {
          await put(client);
          assert.notEqual(await as(who, () => one(`SELECT set_id AS v FROM public.vendor_event_sets WHERE event_id = $1`, [client.event])), 'yes', `${who} reads the sets`);
          await db.query(`DELETE FROM public.vendor_event_sets WHERE event_id = $1`, [client.event]);
        }
        await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NULL WHERE user_id = $1`, [U[who]]);
        assert.equal(await aside(() => as(who, () => step(who))), 'yes', `${who} back: ${name}`);
      });
    // A Helper here whom another shop switched on: works that shop's day, stays a reader here.
    assert.notEqual(await aside(async () => (await lent('helper', second), as('helper', () => step('helper')))), 'yes', name);
  }
  assert.equal(await aside(async () => (await lent('helper', second), as('helper', () => put(client, second)))), 'yes');
  // The switch is for one event, and ends when it is turned off.
  await aside(async () => {
    await lent('helper', shop);
    assert.notEqual(await as('helper', () => run(`UPDATE public.vendor_hub_tool_entries SET qty = 9 WHERE entry_id = $1`, [other.entry])), 'yes');
    await db.query(`UPDATE public.vendor_event_access_grants SET revoked_at = now() WHERE grantee_user_id = $1`, [U.helper]);
    assert.notEqual(await as('helper', () => steps.count!('helper')), 'yes');
  });
});

test('an event is wrapped up by whoever has the client', async () => {
  await byWhom(
    (c, who) => run(`INSERT INTO public.supplier_event_wrap_ups (event_id, vendor_profile_id, wrapped_by) VALUES ($1,$2,$3)`, [c.event, shop, U[who]]),
    [...NO, 'crew'],
    ['owner', 'manager', 'accountManager', 'branchManager'],
  );
});

test('asking, answering, a note and starting the next part, for the coordinator’s shop', async () => {
  // The second shop's manager works that day for their own shop, and may ask the coordinator in their own shop's name.
  await byWhom((c, who) => run(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_vendor_profile_id) VALUES ($1,'vendor','Late van',$2,$3)`, [c.event, U[who], shop]));
  assert.equal(await aside(() => as('anotherShop', () => run(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id, author_vendor_profile_id) VALUES ($1,'vendor','Late van',$2,$3)`, [client.event, U.anotherShop, second]))), 'yes');
  await byWhom((c) => run(`UPDATE public.event_day_requests SET status = 'resolved' WHERE request_id = $1`, [c.request]));
  await byWhom((c, who) => run(`INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1,$2,$3,'Doors in ten')`, [c.event, second, U[who]]));
  await byWhom((c) => one(`SELECT public.advance_schedule_block($1::uuid) AS v`, [c.block]));
});

test('the hosts keep all of theirs', async () => {
  for (const step of [
    () => run(`INSERT INTO public.event_day_requests (event_id, origin, body, author_user_id) VALUES ($1,'couple','More rice',$2)`, [client.event, U.host]),
    () => run(`UPDATE public.event_day_requests SET status = 'resolved' WHERE request_id = $1`, [client.request]),
    () => run(`INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1,$2,$3,'Doors in ten')`, [client.event, shop, U.host]),
    () => one(`SELECT public.advance_schedule_block($1::uuid) AS v`, [client.block]),
  ])
    assert.equal(await aside(() => as('host', step)), 'yes');
});

test('a host who is also a Helper at the shop keeps what the host seat gives', async () => {
  await aside(async () => {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [client.event, U.helper]);
    assert.equal(await as('helper', () => run(`UPDATE public.event_day_requests SET status = 'resolved' WHERE request_id = $1`, [client.request])), 'yes');
    assert.notEqual(await as('helper', () => run(`UPDATE public.event_shot_list_items SET captured_at = now() WHERE item_id = $1`, [client.shot])), 'yes');
  });
});

test('which tools are on: chosen by whoever has the client, seen by the whole team', async () => {
  const chooses = ['owner', 'manager', 'accountManager', 'branchManager'];
  const put = (c: Client) => run(`INSERT INTO public.vendor_dayof_configs (event_id, vendor_profile_id, enabled_modules) VALUES ($1,$2,'["issues_log"]')`, [c.event, shop]);
  await byWhom(put, [...NO, 'crew'], chooses);
  await aside(async () => {
    await put(client);
    await put(other);
    await byWhom((c) => run(`UPDATE public.vendor_dayof_configs SET enabled_modules = '["shot_list"]' WHERE event_id = $1 AND vendor_profile_id = $2`, [c.event, shop]), [...NO, 'crew'], chooses);
    const seen = () => one(`SELECT 1 AS v FROM public.vendor_dayof_configs WHERE event_id = $1 AND vendor_profile_id = $2`, [client.event, shop]);
    for (const who of [...YES, ...READS]) assert.equal(await as(who, seen), 'yes', who);
    for (const who of ['crewNotGiven', 'pausedManager', 'pausedCrew', 'anotherShop', 'stranger', 'host']) assert.notEqual(await as(who, seen), 'yes', who);
    // The song-request switch stays closed to a direct write, also for them.
    for (const who of chooses) assert.match(await aside(() => as(who, () => run(`UPDATE public.vendor_dayof_configs SET song_requests_open = false WHERE event_id = $1`, [client.event]))), /^refused/, who);
  });
});

test('the guest scanner: whoever works the day; the claims made before stay made', async () => {
  await aside(async () => {
    const cov = Number(await one(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1,'wedding_coordination') RETURNING id AS v`, [shop]));
    await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, vendor_profile_id, enabled, mode) VALUES ($1,$2,TRUE,'once')`, [cov, shop]);
    const guest = (name: string) => one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status) VALUES ($1,$2,'Sample','bride','friends','attending') RETURNING qr_token AS v`, [client.event, name]);
    const [first, next] = [await guest('Aurora'), await guest('Benedict')];
    const claim = (token: string | null) => one<{ outcome: string; number: number }>(`SELECT public.supplier_scan_claim($1,$2,$3,'supplier_qr') AS v`, [client.event, cov, token]);
    const steps: Record<string, (c: Client) => Promise<unknown>> = {
      claim: (c) => one(`SELECT public.supplier_scan_claim($1,$2,$3,'supplier_qr')->>'outcome' AS v`, [c.event, cov, next]),
      find: (c) => one(`SELECT found_first_name AS v FROM public.supplier_scan_find($1,$2,'Aur')`, [c.event, cov]),
      list: (c) => one(`SELECT 1 AS v FROM public.supplier_scan_services($1)`, [c.event]),
      tally: (c) => one(`SELECT public.supplier_scan_tally($1,$2) AS v`, [c.event, cov]),
      camera: (c) => one(`SELECT public.supplier_shot_camera($1,$2)->>'token' AS v`, [c.event, cov]),
    };
    for (const [name, step] of Object.entries(steps)) {
      await byWhom(step);
      for (const who of ['helper', 'marketing', 'crewNotGiven', 'otherAccountManager', 'stranger'])
        assert.equal(await aside(async () => (await lent(who, shop), as(who, () => step(client)))), 'yes', `${who} switched on: ${name}`);
      for (const who of ['pausedCrew', 'pausedManager'])
        await aside(async () => {
          await lent(who, shop);
          assert.notEqual(await aside(() => as(who, () => step(client))), 'yes', `${who}: ${name}`);
          await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NULL WHERE user_id = $1`, [U[who]]);
          assert.equal(await aside(() => as(who, () => step(client))), 'yes', `${who} back: ${name}`);
        });
    }
    // Claimed by a Helper while switched on: the switch ends, the claim stands, and the next person reads "already".
    const answers: Record<string, unknown> = {};
    const scans = async (who: string, token: string | null) => as(who, async () => (answers[who] = await claim(token)));
    await lent('helper', shop);
    assert.equal(await scans('helper', first), 'yes');
    assert.deepEqual([(answers.helper as { outcome: string }).outcome, (answers.helper as { number: number }).number], ['claimed', 1]);
    await db.query(`UPDATE public.vendor_event_access_grants SET revoked_at = now() WHERE grantee_user_id = $1`, [U.helper]);
    assert.match(await scans('helper', next), /not_your_booking/);
    assert.equal(await scans('crew', first), 'yes');
    assert.deepEqual([(answers.crew as { outcome: string }).outcome, (answers.crew as { number: number }).number], ['already', 1]);
    assert.equal(await one(`SELECT count(*)::int AS v FROM public.supplier_scan_claims WHERE event_id = $1`, [client.event]), 1);
  });
});

test('the booth’s poster and words: whoever works the day; each refusal in its own words', async () => {
  await aside(async () => {
    await db.query(`UPDATE public.events SET event_date = CURRENT_DATE + 90`);
    const poster = (c: Client) => db.query(`SELECT public.vendor_set_booth_poster($1,'r2://sample/poster.jpg')`, [c.event]).then(() => true);
    const words = (c: Client) => db.query(`SELECT public.vendor_set_booth_studio_content($1,'{"headline":"Hello"}'::jsonb)`, [c.event]).then(() => true);
    for (const step of [poster, words]) {
      await byWhom((c) => step(c), NO.filter((w) => w !== 'anotherShop'));
      // Another booked shop dresses its own booth, never this one's.
      assert.equal(await aside(() => as('anotherShop', () => step(client))), 'yes');
      for (const who of [...READS, 'crewNotGiven']) assert.match(await aside(() => as(who, () => step(client))), /not_your_day/, who);
      assert.match(await aside(() => as('accountManager', () => step(other))), /not_your_day/);
      assert.match(await aside(() => as('anotherShop', () => step(other))), /not_booked/);
      assert.equal(await aside(async () => (await lent('helper', shop), as('helper', () => step(client)))), 'yes');
    }
    // In two booked shops, working the day at one: that shop's booth is the one dressed.
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1,$2,'admin','shop_manager')`, [second, U.helper]);
    assert.equal(await as('helper', () => poster(client)), 'yes');
    assert.equal(await one(`SELECT vendor_profile_id AS v FROM public.event_vendor_booth_posters WHERE event_id = $1`, [client.event]), second);
  });
});
