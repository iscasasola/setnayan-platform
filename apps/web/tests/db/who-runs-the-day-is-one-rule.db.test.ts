/**
 * The hosts and the coordinator show a moment to guests, run the day, announce and release the schedule. A helper the
 * hosts gave Edit on the Schedule changes the schedule itself, and none of those. Against the database, migrations
 * replayed, through real sessions; the server's own role works as before.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
const F = { eventId: '', block: '', host: '', coordinator: '', helperEdit: '', helperView: '', hostSeated: '', shopSeated: '', family: '', maid: '', parentOfBride: '', coHost: '' };
type Person = 'host' | 'coordinator' | 'helperEdit' | 'helperView' | 'hostSeated' | 'shopSeated' | 'family' | 'maid' | 'parentOfBride' | 'coHost';
type Who = Person | 'server';

async function as(who: Who | 'owner'): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  const server = who === 'owner' || who === 'server';
  await setAuthUid(db, server ? null : F[who]);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [who === 'owner' ? '' : who === 'server' ? 'service_role' : 'authenticated']);
  if (who !== 'owner') await db.exec(who === 'server' ? `SET ROLE service_role` : `SET ROLE authenticated`);
}
/** 'yes', 'none' (no row was theirs to change) or the refusal's code. */
async function press(who: Who, sql: string, params: unknown[]): Promise<string> {
  await as(who);
  try {
    const r = await db.query(sql, params);
    return /^\s*update/i.test(sql) && r.rows.length === 0 ? 'none' : 'yes';
  } catch (e) {
    return (e as { code?: string }).code ?? 'error';
  } finally {
    await as('owner');
  }
}
const rowAs = (set: string) => db.query(`UPDATE public.event_schedule_blocks SET ${set} WHERE block_id = $1`, [F.block]);
const PRESSES: Record<string, (who: Who) => Promise<string>> = {
  announce: (who) => press(who, who === 'server' ? `INSERT INTO public.coordinator_broadcasts (event_id, body, sender_user_id) VALUES ($1, 'x', '${F.host}')` : `INSERT INTO public.coordinator_broadcasts (event_id, body) VALUES ($1, 'x')`, [F.eventId]),
  release: (who) => press(who, `SELECT public.release_full_schedule($1)`, [F.eventId]),
  run: (who) => press(who, `SELECT public.advance_schedule_block($1)`, [F.block]),
  rename: (who) => press(who, `UPDATE public.event_schedule_blocks SET label = 'New name' WHERE block_id = $1 RETURNING block_id`, [F.block]),
  hide: (who) => press(who, `UPDATE public.event_schedule_blocks SET is_public = false WHERE block_id = $1 RETURNING block_id`, [F.block]),
  show: async (who) => {
    await db.query(`UPDATE public.event_schedule_blocks SET is_public = false WHERE block_id = $1`, [F.block]);
    return press(who, `UPDATE public.event_schedule_blocks SET is_public = true WHERE block_id = $1 RETURNING block_id`, [F.block]);
  },
  invite: (who) => press(who, `UPDATE public.event_schedule_blocks SET on_invitation = true WHERE block_id = $1 RETURNING block_id`, [F.block]),
  // One moment runs at a time (a unique rule): nothing else is live when this one is pressed.
  state: async (who) => {
    await db.query(`UPDATE public.event_schedule_blocks SET run_state = 'upcoming' WHERE event_id = $1`, [F.eventId]);
    return press(who, `UPDATE public.event_schedule_blocks SET run_state = 'live' WHERE block_id = $1 RETURNING block_id`, [F.block]);
  },
  // Shown for the family only, opened to everyone; and the other way round.
  widen: async (who) => {
    await rowAs(`is_public = true, audience = 'family'`);
    return press(who, `UPDATE public.event_schedule_blocks SET audience = NULL WHERE block_id = $1 RETURNING block_id`, [F.block]);
  },
  narrow: async (who) => {
    await rowAs(`is_public = true, audience = NULL`);
    return press(who, `UPDATE public.event_schedule_blocks SET audience = 'family' WHERE block_id = $1 RETURNING block_id`, [F.block]);
  },
  openHidden: async (who) => {
    await rowAs(`is_public = false, audience = 'family'`);
    return press(who, `UPDATE public.event_schedule_blocks SET audience = NULL WHERE block_id = $1 RETURNING block_id`, [F.block]);
  },
  unstage: async (who) => {
    await rowAs(`is_public = true, audience = NULL, visibility = 'coordinator_only'`);
    const said = await press(who, `UPDATE public.event_schedule_blocks SET visibility = 'couple_visible' WHERE block_id = $1 RETURNING block_id`, [F.block]);
    await rowAs(`visibility = 'couple_visible'`);
    return said;
  },
  addHidden: (who) => press(who, `INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, is_public) VALUES ($1, 'Added', 'custom', '2099-12-18 18:00+00', false)`, [F.eventId]),
  addShown: (who) => press(who, `INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, is_public) VALUES ($1, 'Added', 'custom', '2099-12-18 18:00+00', true)`, [F.eventId]),
};
async function all(who: Who): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const [name, go] of Object.entries(PRESSES)) out[name] = await go(who);
  return out;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await as('owner');
  for (const k of ['host', 'coordinator', 'helperEdit', 'helperView', 'hostSeated', 'shopSeated', 'family', 'maid', 'parentOfBride', 'coHost'] as const) {
    F[k] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`${k.toLowerCase()}@day.test`])).rows[0]!.id;
  }
  F.eventId = (await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
     VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`,
  )).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple'), ($1,$3,'couple')`, [F.eventId, F.host, F.hostSeated]);
  for (const [uid, role, level] of [[F.coordinator, 'wedding_planner_external', 'edit'], [F.helperEdit, 'viewer', 'edit'], [F.helperView, 'viewer', 'view'], [F.hostSeated, 'viewer', 'edit'], [F.shopSeated, 'viewer', 'edit'], [F.family, 'family_helper', 'edit'], [F.maid, 'maid_of_honor', 'edit'], [F.parentOfBride, 'parent_of_bride', 'edit'], [F.coHost, 'co_host', 'edit']] as const) {
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at)
       VALUES ($1,$2,$3, jsonb_build_object('areas', jsonb_build_object('schedule',$4::text)), NOW())`,
      [F.eventId, uid, role, level],
    );
  }
  // The shop's person: their shop is the coordinator booked on this event.
  const shop = (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Sample coordinators','Manila',ARRAY['coordinator'],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
    [F.shopSeated],
  )).rows[0]!.id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id) VALUES ($1,'planner_coordinator','Booked','contracted',100000,$2)`,
    [F.eventId, shop],
  );
});
beforeEach(async () => {
  await as('owner');
  await db.query(`UPDATE public.events SET schedule_released_at = NULL WHERE event_id = $1`, [F.eventId]);
  F.block = (await db.query<{ block_id: string }>(
    `INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, is_public) VALUES ($1, 'Ceremony', 'ceremony', '2099-12-18 14:00+00', true) RETURNING block_id`,
    [F.eventId],
  )).rows[0]!.block_id;
});
after(async () => {
  await as('owner').catch(() => {});
  await replay?.db.close();
});

const YES = { announce: 'yes', release: 'yes', run: 'yes', rename: 'yes', hide: 'yes', show: 'yes', invite: 'yes', state: 'yes', addHidden: 'yes', addShown: 'yes', widen: 'yes', narrow: 'yes', openHidden: 'yes', unstage: 'yes' };
const HELPER = { announce: '42501', release: '42501', run: '42501', rename: 'yes', hide: 'yes', show: '42501', invite: '42501', state: '42501', addHidden: 'yes', addShown: '42501', widen: '42501', narrow: 'yes', openHidden: 'yes', unstage: '42501' };
test('the hosts do all of it', async () => assert.deepEqual(await all('host'), YES));
test('the coordinator does all of it', async () => assert.deepEqual(await all('coordinator'), YES));
test('a helper with Edit changes the schedule, and leaves guests and the running of the day to them', async () => {
  assert.deepEqual(await all('helperEdit'), HELPER);
});
test('a helper who may only look changes nothing', async () => {
  assert.deepEqual(await all('helperView'), { announce: '42501', release: '42501', run: '42501', rename: 'none', hide: 'none', show: 'none', invite: 'none', state: 'none', addHidden: '42501', addShown: '42501', widen: 'none', narrow: 'none', openHidden: 'none', unstage: 'none' });
});
test('any other seat with Edit is a helper’s; a parent of the couple hosts, as in the app', async () => {
  assert.deepEqual(await all('family'), HELPER);
  assert.deepEqual(await all('maid'), HELPER);
  assert.deepEqual(await all('parentOfBride'), YES);
});
test('a co-host hosts: their seat makes them one of the couple on the event', async () => {
  const r = await db.query(`SELECT 1 FROM public.event_members WHERE event_id = $1 AND user_id = $2 AND member_type = 'couple'`, [F.eventId, F.coHost]);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(await all('coHost'), YES);
});
test('a host, or the booked coordinator, who also holds a helper’s seat is no helper', async () => {
  assert.deepEqual(await all('hostSeated'), YES);
  assert.deepEqual(await all('shopSeated'), YES);
});
test('the roles that host are the app’s own list', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync('lib/delegate-areas.ts', 'utf8'));
  const list = [...src.split('PRIMARY_HOST_ROLE_SUBTYPES = [')[1]!.split(']')[0]!.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!);
  const fn = (await db.query<{ d: string }>(`SELECT pg_get_functiondef('public.is_helper_seat(uuid)'::regprocedure) AS d`)).rows[0]!.d;
  assert.equal(list.length, 7);
  for (const role of list) assert.ok(fn.includes(`'${role}'`), role);
});
test('the server writes for them as before; release and running the day still need a person', async () => {
  assert.deepEqual(await all('server'), { ...YES, release: '42501', run: '42501' });
});
test('who may ask whether a seat is a helper’s: the signed-in app and the server', async () => {
  const r = await db.query<{ anon: boolean; signed: boolean; server: boolean }>(
    `SELECT has_function_privilege('anon', f, 'EXECUTE') AS anon, has_function_privilege('authenticated', f, 'EXECUTE') AS signed, has_function_privilege('service_role', f, 'EXECUTE') AS server
       FROM (SELECT 'public.is_helper_seat(uuid)'::text AS f) x`,
  );
  assert.deepEqual(r.rows[0], { anon: false, signed: true, server: true });
});
