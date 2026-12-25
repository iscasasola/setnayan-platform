/**
 * A SCHEDULE PART'S PLACE IS NOT ON THE PUBLIC READ (migration 20271395100841).
 * Owner, 25 Dec 2026: the place typed on a schedule part is hidden until a guest replies.
 *
 * Through real `anon` / `authenticated` / `service_role` sessions on the replayed schema: a signed-out session reads the
 * part but no place column; an unrelated account, and a guest's account whatever their reply, reads no row; the host, a
 * coordinator and a booked supplier read the places; and the event page's own read (service role + `placesForViewer`)
 * keeps the place back from a guest who has not replied and gives it to one who has.
 *
 * Sabotage: add `location` to the migration's GRANT → its own check and the signed-out test go red.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { placesForViewer } from '../../lib/venue-disclosure';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId: string;
const uid: Record<string, string> = {};

const PLACES = ['location', 'spot', 'travel_from', 'travel_to'] as const;
const TYPED = { location: 'The garden', spot: 'North gate', travel_from: 'Chapel', travel_to: 'Hall' };

async function as(role: 'anon' | 'authenticated' | 'service_role' | null, id: string | null = null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, id);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
  if (role) await db.exec(`SET ROLE ${role}`);
}
const read = async (columns: string) =>
  (await db.query<Record<string, string | null>>(`SELECT ${columns} FROM public.event_schedule_blocks WHERE event_id = $1`, [eventId])).rows;

/** Inside a savepoint: a refusal must not end the test transaction. */
async function refused(columns: string): Promise<string | null> {
  await db.exec('SAVEPOINT s');
  try {
    await read(columns);
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? 'unknown';
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
  }
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec('BEGIN');
  await as(null);
  for (const who of ['host', 'coordinator', 'supplier', 'stranger', 'guest'])
    uid[who] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id`, [`${who}@schedule-place.test`])).rows[0]!.id;
  eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
       VALUES ('Schedule place', 'birthday', '2027-03-03'::date, 'day', 'NCR') RETURNING event_id`,
    )
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'guest')`, [eventId, uid.host, uid.guest]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at)
     VALUES ($1, $2, 'wedding_planner_external', '{"areas":{"schedule":"view"}}'::jsonb, NOW())`,
    [eventId, uid.coordinator],
  );
  const shop = (
    await db.query<{ vendor_profile_id: string }>(
      `INSERT INTO public.vendor_profiles
         (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, 'Lights Co', 'Manila', ARRAY['catering']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id`,
      [uid.supplier],
    )
  ).rows[0]!.vendor_profile_id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id)
     VALUES ($1, 'catering', 'Lights Co', 'contracted', 100000, $2)`,
    [eventId, shop],
  );
  await db.query(
    `INSERT INTO public.event_schedule_blocks
       (event_id, label, block_type, start_at, end_at, sort_order, is_public, visibility, location, spot, travel_from, travel_to)
     VALUES ($1, 'Welcome', 'custom', '2027-03-03T08:00:00Z', '2027-03-03T09:00:00Z', 1, true, 'couple_visible', $2, $3, $4, $5)`,
    [eventId, TYPED.location, TYPED.spot, TYPED.travel_from, TYPED.travel_to],
  );
});

after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('a signed-out session reads the part, and none of the four place columns', async () => {
  await as('anon');
  assert.deepEqual(await read('label, run_state'), [{ label: 'Welcome', run_state: 'upcoming' }], 'the public read itself must still work');
  for (const c of PLACES) assert.equal(await refused(c), '42501', `${c} is on the public read`);
  assert.equal(await refused('*'), '42501');
  // Nor by asking for the parts AT a place.
  assert.equal(await refused(`label, (location = 'The garden')`), '42501');
});

test('every other column is still on the public read, so nothing else changed', async () => {
  await as(null);
  const closed = await db.query<{ c: string }>(
    `SELECT column_name AS c FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'event_schedule_blocks'
        AND NOT has_column_privilege('anon', 'public.event_schedule_blocks', column_name, 'SELECT') ORDER BY 1`,
  );
  assert.deepEqual(closed.rows.map((r) => r.c), [...PLACES].sort(), 'a new column: decide whether a signed-out session may read it');
});

test('an unrelated account reads no part, and neither does a guest’s own account', async () => {
  for (const who of ['stranger', 'guest']) {
    await as('authenticated', uid[who]!);
    assert.deepEqual(await read('label, location'), [], who);
  }
});

test('the host, a coordinator and a booked supplier read the places', async () => {
  for (const who of ['host', 'coordinator', 'supplier']) {
    await as('authenticated', uid[who]!);
    assert.deepEqual(await read(PLACES.join(', ')), [TYPED], who);
  }
});

test('the event page: kept back before a reply, shown after one', async () => {
  await as('service_role');
  const rows = await read(`label, ${PLACES.join(', ')}`);
  const viewer = { eventDate: '2027-03-03', timeZone: 'Asia/Manila', now: new Date('2027-01-01T00:00:00Z') };
  const before = placesForViewer(rows, { ...viewer, rsvpStatus: 'pending' })[0]!;
  assert.deepEqual(PLACES.map((c) => before[c]), [null, null, null, null]);
  assert.equal(before.place_withheld, true);
  for (const rsvpStatus of ['attending', 'maybe', 'declined'] as const)
    assert.deepEqual(placesForViewer(rows, { ...viewer, rsvpStatus }), [{ label: 'Welcome', ...TYPED }], rsvpStatus);
});

test('running the migration again changes nothing', async () => {
  await as(null);
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  await db.exec(readFileSync(join(__dirname, '../../../../supabase/migrations/20271395100841_schedule_places_are_not_on_the_public_read.sql'), 'utf8'));
  await as('anon');
  assert.equal((await read('label')).length, 1);
  assert.equal(await refused('location'), '42501');
});
