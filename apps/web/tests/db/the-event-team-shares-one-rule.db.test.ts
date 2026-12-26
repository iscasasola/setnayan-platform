/**
 * THE EVENT TEAM'S TABLES SHARE ONE TEAM RULE (migration 20271395699583, 25 Dec 2026).
 *
 * Real `authenticated` sessions on the replayed schema: the host and a coordinator read a team row; somebody who is only
 * invited, and an unrelated account, do not, and cannot change one. A booked supplier's own arm is unchanged. The catalog
 * test covers every table in the list.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let eventId: string;
const uid: Record<string, string> = {};

async function as(who: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, who ? uid[who]! : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [who ? 'authenticated' : '']);
  if (who) await db.exec('SET ROLE authenticated');
}
const count = async (table: string) => (await db.query(`SELECT 1 FROM public.${table} WHERE event_id = $1`, [eventId])).rows.length;

/** Tables a plain row can be written to without a chain of parents. */
const SEEDS: Record<string, string> = {
  guest_groups: `INSERT INTO public.guest_groups (event_id, label) VALUES ($1, 'Cousins')`,
  event_checklist_items: `INSERT INTO public.event_checklist_items (event_id, title, category) VALUES ($1, 'Call the band', 'vendors')`,
  event_std_views: `INSERT INTO public.event_std_views (event_id, view_date, views) VALUES ($1, '2027-01-01', 3)`,
  event_action_log: `INSERT INTO public.event_action_log (event_id, action_type, performed_by_role) VALUES ($1, 'note', 'couple')`,
};

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coordinator', 'pending', 'attending', 'declined', 'stranger', 'supplier'])
    uid[who] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id`, [`${who}@team-rule.test`])).rows[0]!.id;
  eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
       VALUES ('Team rule', 'birthday', '2027-03-03'::date, 'day', 'NCR') RETURNING event_id`,
    )
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator')`, [eventId, uid.host, uid.coordinator]);
  for (const reply of ['pending', 'attending', 'declined']) {
    const guest = (
      await db.query<{ guest_id: string }>(
        `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status) VALUES ($1, 'A', 'Guest', 'both', 'family', 'guest', $2) RETURNING guest_id`,
        [eventId, reply],
      )
    ).rows[0]!.guest_id;
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [eventId, uid[reply], guest]);
  }
  for (const sql of Object.values(SEEDS)) await db.query(sql, [eventId]);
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
  await db.query(`INSERT INTO public.event_shot_list_items (event_id, vendor_profile_id, label, position) VALUES ($1, $2, 'The cake', 1)`, [eventId, shop]);
});

after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('the host and a coordinator read the team’s rows', async () => {
  for (const who of ['host', 'coordinator']) {
    await as(who);
    for (const t of [...Object.keys(SEEDS), 'event_shot_list_items']) assert.equal(await count(t), 1, `${who} · ${t}`);
  }
});

test('invited people, whatever their reply, and an unrelated account read none of them', async () => {
  for (const who of ['pending', 'attending', 'declined', 'stranger']) {
    await as(who);
    for (const t of [...Object.keys(SEEDS), 'event_shot_list_items']) assert.equal(await count(t), 0, `${who} · ${t}`);
  }
});

test('a decision on the plan is the team’s to write', async () => {
  const write = `INSERT INTO public.event_category_decisions (event_id, plan_group_id, decision) VALUES ($1, 'catering', 'excluded')`;
  for (const [who, allowed] of [['attending', false], ['stranger', false], ['host', true]] as const) {
    await as(who);
    await db.exec('SAVEPOINT s');
    const err = await db.query(write, [eventId]).then(() => null, (e: Error) => e.message);
    await db.exec('ROLLBACK TO SAVEPOINT s');
    if (allowed) assert.equal(err, null, who);
    else assert.match(err ?? '', /row-level security/, who);
  }
});

test('a booked supplier still reads their own shot list', async () => {
  await as('supplier');
  assert.equal(await count('event_shot_list_items'), 1);
});

test('no team table is left on the wider helper, and a second run changes nothing', async () => {
  await as(null);
  const wide = async () =>
    (
      await db.query<{ t: string }>(
        `SELECT DISTINCT tablename::text AS t FROM pg_policies
          WHERE schemaname = 'public' AND coalesce(qual, '') || coalesce(with_check, '') LIKE '%current_event_ids%' ORDER BY 1`,
      )
    ).rows.map((r) => r.t);
  // A new table here: ask whether somebody who is only invited should reach it.
  const expected = ['coordinator_broadcasts', 'event_today_put_offs', 'first_run_steps', 'guest_columns', 'photo_messages'];
  assert.deepEqual((await wide()).filter((t) => t !== 'events'), expected);
  // Story photo answers have since become the hosts' and the shop's alone (20271404611873). The second run counts its own
  // 23 tables, so that one is first put back as this migration left it.
  await db.exec(`ALTER POLICY event_supplier_story_shares_shop_read ON public.event_supplier_story_shares
    USING (event_id IN (SELECT public.current_event_team_ids()))`);
  await db.exec(readFileSync(join(__dirname, '../../../../supabase/migrations/20271395699583_event_team_reads_stay_with_the_team.sql'), 'utf8'));
  assert.deepEqual((await wide()).filter((t) => t !== 'events'), expected);
});
