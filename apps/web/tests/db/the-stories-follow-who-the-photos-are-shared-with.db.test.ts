/**
 * THE STORIES FOLLOW WHO THE PHOTOS ARE SHARED WITH (migration 20271417500491, 1 Jan 2027).
 *
 * A helper's seat the photos and videos part was not opened to reads no guests' story, no row of Memory lane and no
 * screen in its own session, as Memories and the Story page answer it. What that person wrote as a guest stays theirs to
 * read, in every state. Hosts, coordinators and plain guests read as before. Real sessions on the replayed schema.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const guest: Record<string, string> = {};
let event = '';
const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

async function reads(who: string): Promise<{ notes: string; feed: number; screens: number }> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    const { rows } = await db.query<{ notes: string; feed: number; screens: number }>(
      `SELECT (SELECT coalesce(string_agg(body_text, ', ' ORDER BY body_text), '') FROM public.photo_messages WHERE event_id = $1) AS notes,
              (SELECT count(*)::int FROM public.wall_feed WHERE event_id = $1) AS feed,
              (SELECT count(*)::int FROM public.wall_display_sessions WHERE event_id = $1) AS screens`,
      [event],
    );
    return rows[0]!;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
const photos = (who: string, level: string | null) =>
  db.query(
    `UPDATE public.event_moderators SET permissions_json = jsonb_build_object('areas', jsonb_strip_nulls(jsonb_build_object('schedule', 'view', 'photos', $3::text))) WHERE event_id = $1 AND user_id = $2`,
    [event, uid[who], level],
  );

const EVERYTHING = { notes: 'Ana approved, Ana waits, Helper waits', feed: 2, screens: 1 };

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'planner', 'both', 'helper', 'ana'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@stories.test`]))!;
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Stories', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  for (const who of ['ana', 'both'])
    guest[who] = (await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, $2, 'Sample', 'both', 'friends') RETURNING guest_id AS v`, [event, who]))!;
  for (const [who, kind] of [['host', 'couple'], ['planner', 'coordinator'], ['both', 'coordinator'], ['helper', 'coordinator'], ['ana', 'guest']] as const)
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, $3::public.member_type, $4)`, [event, uid[who], kind, guest[who] ?? null]);
  for (const [who, role] of [['planner', 'wedding_planner_external'], ['both', 'viewer'], ['helper', 'family_helper']] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), '{"areas":{"schedule":"view"}}')
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now(), removed_at = NULL, permissions_json = EXCLUDED.permissions_json`,
      [event, uid[who], role],
    );
  for (const [by, body, status] of [['ana', 'Ana approved', 'approved'], ['ana', 'Ana waits', 'pending'], ['both', 'Helper waits', 'pending']] as const)
    await db.query(
      `INSERT INTO public.photo_messages (event_id, source_table, source_id, guest_id, body_text, status, moderation_state, consent_captured_at)
       VALUES ($1, 'papic_guest_captures', gen_random_uuid(), $2, $3, $4, 'clean', now())`,
      [event, guest[by], body, status],
    );
  for (const hidden of [null, new Date().toISOString()])
    await db.query(
      `INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key, wall_hidden_at) VALUES ($1, 'papic_guest_captures', gen_random_uuid(), 'lab/key', $2)`,
      [event, hidden],
    );
  await db.query(`INSERT INTO public.wall_display_sessions (event_id, display_code) VALUES ($1, 'ZZTRY1')`, [event]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('a helper the photos are not shared with reads none of it', async () => {
  assert.deepEqual(await reads('helper'), { notes: '', feed: 0, screens: 0 });
});

test('a helper who is a guest too reads what they wrote, also while it waits', async () => {
  assert.deepEqual(await reads('both'), { notes: 'Helper waits', feed: 0, screens: 0 });
});

test('once the part is opened the helper reads it, and closed again not', async () => {
  for (const level of ['view', 'edit']) {
    await photos('helper', level);
    assert.deepEqual(await reads('helper'), EVERYTHING, level);
  }
  await photos('helper', null);
  assert.deepEqual(await reads('helper'), { notes: '', feed: 0, screens: 0 });
});

test('the hosts, their coordinator and a plain guest read as before', async () => {
  assert.deepEqual(await reads('host'), EVERYTHING);
  assert.deepEqual(await reads('planner'), EVERYTHING);
  assert.deepEqual(await reads('ana'), { notes: 'Ana approved', feed: 0, screens: 0 });
});

test('who does not read a story or a screen does not change one either', async () => {
  const changes = async (who: string) => {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT w; SET LOCAL ROLE authenticated');
    try {
      const screens = await db.query(`UPDATE public.wall_display_sessions SET display_code = display_code WHERE event_id = $1 RETURNING 1`, [event]);
      const gone = await db.query(`DELETE FROM public.wall_display_sessions WHERE event_id = $1 RETURNING 1`, [event]);
      return [screens.rows.length, gone.rows.length];
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT w');
      await setAuthUid(db, null);
    }
  };
  assert.deepEqual(await changes('helper'), [0, 0]);
  await photos('helper', 'view');
  const open = await changes('helper');
  await photos('helper', null);
  assert.deepEqual(await changes('host'), [1, 1]);
  assert.deepEqual(open, await changes('planner'));
});

test('a helper the photos are not shared with reads the note they wrote as a guest, and changes none', async () => {
  const approves = async (who: string, body: string): Promise<number | string> => {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT n; SET LOCAL ROLE authenticated');
    try {
      return (await db.query(`UPDATE public.photo_messages SET status = 'approved' WHERE event_id = $1 AND body_text = $2 RETURNING 1`, [event, body])).rows.length;
    } catch (e) {
      return (e as { code?: string }).code ?? 'refused';
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT n');
      await setAuthUid(db, null);
    }
  };
  // The family's helper is a guest too, and wrote a note.
  const own = await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Kin', 'Sample', 'both', 'friends') RETURNING guest_id AS v`, [event]);
  await db.query(`UPDATE public.event_members SET guest_id = $3 WHERE event_id = $1 AND user_id = $2`, [event, uid.helper, own]);
  await db.query(
    `INSERT INTO public.photo_messages (event_id, source_table, source_id, guest_id, body_text, status, moderation_state, consent_captured_at)
     VALUES ($1, 'papic_guest_captures', gen_random_uuid(), $2, 'Kin waits', 'pending', 'clean', now())`,
    [event, own],
  );
  assert.equal((await reads('helper')).notes, 'Kin waits');
  assert.equal(await approves('helper', 'Kin waits'), '42501');
  assert.equal(await approves('helper', 'Ana waits'), 0);
  await photos('helper', 'edit');
  assert.equal(await approves('helper', 'Kin waits'), 1);
  await photos('helper', null);
  assert.equal(await approves('both', 'Helper waits'), 0);
  assert.equal(await approves('host', 'Ana waits'), 1);
});
