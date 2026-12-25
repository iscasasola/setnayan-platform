/**
 * A STORY PHOTO GOES IN THROUGH THE PAGE (migration 20271403211000).
 *
 * `editorial_vendor_media` takes a supplier's Story photos. The page's save (service role) holds the rules; a signed-in
 * session adds nothing and changes nothing but the hosts' own choice. Each case first proves the row is there to change.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
const id = { owner: '', host: '', event: '', shop: '', media: '' };

const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;

/** Runs as a signed-in person; the answer is the rows it touched, or the refusal's words. */
async function as(who: string, sql: string, args: unknown[] = []): Promise<number | string> {
  await db.exec('SAVEPOINT s');
  await setAuthUid(db, who);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET ROLE authenticated');
  try {
    return (await db.query(sql, args)).affectedRows ?? 0;
  } catch (e) {
    return (e as Error).message;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec('BEGIN');
  const user = async (mail: string) => {
    const uid = await one<string>(`INSERT INTO auth.users (id, email) VALUES (gen_random_uuid(), $1) RETURNING id AS v`, [mail]);
    await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [uid, mail]);
    return uid;
  };
  id.owner = await user('shop@story.test');
  id.host = await user('host@story.test');
  id.shop = await one(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Story Shop') RETURNING vendor_profile_id AS v`, [id.owner]);
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [id.shop, id.owner]);
  id.event = await one(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Story Event', 'birthday', current_date + 200) RETURNING event_id AS v`,
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [id.event, id.host]);
  // The supplier has an accepted chat on the event: the widest seat a supplier's session has here.
  await db.query(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted')`,
    [id.event, id.shop],
  );
  id.media = await one(
    `INSERT INTO public.editorial_vendor_media (event_id, vendor_profile_id, media_type, still_r2_key, moderation_state)
     VALUES ($1, $2, 'photo', 'r2://m/editorial-vendor/a.jpg', 'clean') RETURNING media_id AS v`,
    [id.event, id.shop],
  );
});
after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

test('the supplier’s session is the shop, and sees its own row', async () => {
  await setAuthUid(db, id.owner);
  assert.equal(await one(`SELECT $1::uuid IN (SELECT public.current_vendor_ids()) AS v`, [id.shop]), true);
  await setAuthUid(db, null);
});

test('a signed-in supplier adds no row and changes none; removing its own still works', async () => {
  assert.match(
    String(await as(id.owner, `INSERT INTO public.editorial_vendor_media (event_id, vendor_profile_id, media_type, still_r2_key) VALUES ($1, $2, 'photo', 'r2://m/b.jpg')`, [id.event, id.shop])),
    /permission denied/,
  );
  for (const set of [`still_r2_key = 'r2://m/c.jpg'`, `caption = 'x'`, `event_id = event_id`])
    assert.match(String(await as(id.owner, `UPDATE public.editorial_vendor_media SET ${set} WHERE media_id = $1`, [id.media])), /permission denied/, set);
  for (const set of [`status = 'approved'`, `hidden_by_couple = false`])
    assert.equal(await as(id.owner, `UPDATE public.editorial_vendor_media SET ${set} WHERE media_id = $1`, [id.media]), 0, set);
  assert.equal(await as(id.owner, `DELETE FROM public.editorial_vendor_media WHERE media_id = $1`, [id.media]), 1);
});

test('the hosts still choose what enters the Story, and only that', async () => {
  for (const set of [`status = 'approved'`, `hidden_by_couple = true`])
    assert.equal(await as(id.host, `UPDATE public.editorial_vendor_media SET ${set} WHERE media_id = $1`, [id.media]), 1, set);
  assert.match(String(await as(id.host, `UPDATE public.editorial_vendor_media SET still_r2_key = 'r2://m/d.jpg' WHERE media_id = $1`, [id.media])), /permission denied/);
});
