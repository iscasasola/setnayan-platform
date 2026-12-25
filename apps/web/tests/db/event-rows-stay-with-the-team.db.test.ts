/**
 * AN EVENT ROW IS READ BY ITS TEAM (migration 20271395712807, 25 Dec 2026).
 *
 * Real `authenticated` sessions on the replayed schema. Hosts, coordinators, every non-guest seat and an accepted delegate
 * read the row; an invited person (whatever their reply), a samahan member and an unrelated account do not. The server
 * still reads it for the screens those people have (`lib/invited-event-reads.server.ts`).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let eventId: string;
const uid: Record<string, string> = {};
const TEAM = ['host', 'coordinator', 'vendorseat', 'delegate'];
const NOT_TEAM = ['pending', 'attending', 'declined', 'samahan', 'stranger'];

async function as(who: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, who ? uid[who]! : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [who ? 'authenticated' : '']);
  if (who) await db.exec('SET ROLE authenticated');
}
const rows = async (sql: string) => (await db.query(sql, [eventId])).rows.length;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...TEAM, ...NOT_TEAM])
    uid[who] = (await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id`, [`${who}@event-row.test`])).rows[0]!.id;
  const community = (
    await db.query<{ community_id: string }>(`INSERT INTO public.communities (name, created_by) VALUES ('Block 4', $1) RETURNING community_id`, [uid.host])
  ).rows[0]!.community_id;
  await db.query(
    `INSERT INTO public.community_members (community_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
    [community, uid.samahan],
  );
  eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region, community_id)
       VALUES ('Team row', 'reunion', '2027-03-03'::date, 'day', 'NCR', $1) RETURNING event_id`,
      [community],
    )
  ).rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'vendor')`,
    [eventId, uid.host, uid.coordinator, uid.vendorseat],
  );
  for (const reply of ['pending', 'attending', 'declined']) {
    const guest = (
      await db.query<{ guest_id: string }>(
        `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status) VALUES ($1, 'A', 'Guest', 'both', 'family', 'guest', $2) RETURNING guest_id`,
        [eventId, reply],
      )
    ).rows[0]!.guest_id;
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [eventId, uid[reply], guest]);
  }
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, invited_email, invited_by_user_id, invitation_token, permissions, accepted_at)
     VALUES ($1, $2, 'delegate@event-row.test', $3, 'tok-event-row', '{}'::jsonb, NOW())`,
    [eventId, uid.delegate, uid.host],
  );
});

after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('the team reads the row, and what it carries', async () => {
  for (const who of TEAM) {
    await as(who);
    assert.equal(await rows(`SELECT display_name, event_date, venue_name, venue_address FROM public.events WHERE event_id = $1`), 1, who);
  }
});

test('nobody else reads it, by itself or through their own seat', async () => {
  for (const who of NOT_TEAM) {
    await as(who);
    assert.equal(await rows(`SELECT event_id FROM public.events WHERE event_id = $1`), 0, who);
    assert.equal(await rows(`SELECT 1 FROM public.event_members m JOIN public.events e USING (event_id) WHERE m.event_id = $1`), 0, who);
  }
});

test('an invited person still reads their own seat, and a samahan member their samahan', async () => {
  for (const who of ['pending', 'attending', 'declined']) {
    await as(who);
    assert.equal(await rows(`SELECT 1 FROM public.event_members WHERE event_id = $1`), 1, who);
  }
  await as('samahan');
  assert.equal((await db.query(`SELECT 1 FROM public.communities`)).rows.length, 1);
});

test('the server reads it for them, and the host still edits it', async () => {
  await as(null);
  await db.exec('SET ROLE service_role');
  assert.equal(await rows(`SELECT display_name, venue_name FROM public.events WHERE event_id = $1`), 1);
  await as('host');
  const edited = await db.query(`UPDATE public.events SET display_name = 'Team row 2' WHERE event_id = $1`, [eventId]);
  assert.equal(edited.affectedRows, 1);
  await as('attending');
  const refused = await db.query(`UPDATE public.events SET display_name = 'x' WHERE event_id = $1`, [eventId]);
  assert.equal(refused.affectedRows, 0);
});
