/**
 * A STORY PHOTO'S ANSWER IS THE HOSTS' AND THE SHOP'S (migration 20271404611873, 26 Dec 2026).
 *
 * A shop shares a wrap-up photo for the event's story; the hosts approve or hide it. The hosts and that shop read the
 * row. A coordinator, a helper and another shop on the same event do not.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** What this person reads of the answers on the event. */
async function reads(who: string): Promise<string | null> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return await one<string>(`SELECT COALESCE(string_agg(couple_decision, ','), 'nothing') AS v FROM public.event_supplier_story_shares WHERE event_id = $1`, [event]);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'cohost', 'coord', 'helper', 'shop', 'othershop', 'stranger'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@story-answer.test`]))!;
  const shops: Record<string, string> = {};
  for (const [who, name] of [['shop', 'Their Shop'], ['othershop', 'Another Shop']] as const) {
    shops[who] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], name],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shops[who], uid[who]]);
  }
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Story', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date - 3, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'couple'), ($1, $4, 'coordinator'), ($1, $5, 'coordinator')`,
    [event, uid.host, uid.cohost, uid.coord, uid.helper],
  );
  for (const [who, role] of [['cohost', 'co_host'], ['coord', 'wedding_planner_external'], ['helper', 'viewer']] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`,
      [event, uid[who], role, JSON.stringify({ areas: { vendors: 'edit', photos: 'edit' } })],
    );
  await db.exec(`SET LOCAL session_replication_role = 'replica'`);
  const file = (await one<string>(
    `INSERT INTO public.event_supplier_files (event_id, vendor_profile_id, grp, kind, file_name, portfolio_ref) VALUES ($1, $2, 'linked', 'photo', 'one.jpg', 'r2://lab/one.jpg') RETURNING file_id AS v`,
    [event, shops.shop],
  ))!;
  await db.query(
    `INSERT INTO public.event_supplier_story_shares (file_id, event_id, vendor_profile_id, shared_by, couple_decision, decided_at) VALUES ($1, $2, $3, $4, 'hidden', now())`,
    [file, event, shops.shop, uid.shop],
  );
  await db.exec(`SET LOCAL session_replication_role = 'origin'`);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('the hosts and the shop that shared it read the answer', async () => {
  for (const who of ['host', 'cohost', 'shop']) assert.equal(await reads(who), 'hidden', who);
});

test('a coordinator, a helper, another shop and a stranger do not', async () => {
  for (const who of ['coord', 'helper', 'othershop', 'stranger']) assert.equal(await reads(who), 'nothing', who);
});
