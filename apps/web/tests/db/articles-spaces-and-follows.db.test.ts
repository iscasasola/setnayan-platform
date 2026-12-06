/**
 * 📰 ARTICLES · STAGE 3 — SPACES AND FOLLOWING, asserted against the DATABASE through real sessions
 * (migration 20271381628477; drawing: Setnayan-specs PR #74, owner 5 Dec 2026 "approve all").
 *
 *   1. The eight spaces are Setnayan's: everyone reads the active ones, nobody writes them from a session.
 *   2. A post sits in one real space; a made-up space is refused.
 *   3. Following: a person follows and unfollows for themselves only, reads only their own follows, and anon reads
 *      nothing.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { articleSessions } from './article-sessions';

let db: PGlite;
let s: ReturnType<typeof articleSessions>;
let maria = '';
let jose = '';

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  maria = await s.signUp('maria@test.local', 'customer');
  jose = await s.signUp('jose@test.local', 'customer');
});

after(async () => {
  await db?.close();
});

test('1 · the eight spaces: everyone reads them, nobody writes them from a session', async () => {
  await s.asAnon();
  const spaces = (await db.query<{ space_key: string }>(`SELECT space_key FROM public.article_spaces ORDER BY sort_order`)).rows;
  assert.deepEqual(
    spaces.map((r) => r.space_key),
    ['weddings', 'debuts', 'christenings', 'planning', 'budget', 'culture', 'suppliers', 'reunions'],
  );
  assert.ok(
    await s.refusal(async () => {
      await s.asAnon();
      await db.query(`INSERT INTO public.article_spaces (space_key, name, line, sort_order) VALUES ('mine', 'Mine', 'x', 9)`);
    }),
    'anon cannot add a space',
  );
  // `refusal` hands the session back to the owner afterwards, so each check signs in again.
  const asMaria = (sql: string) => async () => {
    await s.asUser(maria);
    await db.query(sql);
  };
  assert.ok(await s.refusal(asMaria(`INSERT INTO public.article_spaces (space_key, name, line, sort_order) VALUES ('mine', 'Mine', 'x', 9)`)), 'a person cannot add a space');
  assert.ok(await s.refusal(asMaria(`UPDATE public.article_spaces SET name = 'Mine' WHERE space_key = 'weddings'`)), 'nor rename one');
  assert.ok(await s.refusal(asMaria(`DELETE FROM public.article_spaces WHERE space_key = 'weddings'`)), 'nor delete one');

  await s.asOwner();
  await db.query(`UPDATE public.article_spaces SET active = FALSE WHERE space_key = 'reunions'`);
  await s.asAnon();
  const shown = (await db.query(`SELECT 1 FROM public.article_spaces WHERE space_key = 'reunions'`)).rows.length;
  assert.equal(shown, 0, 'a retired space is not read');
  await s.asOwner();
  await db.query(`UPDATE public.article_spaces SET active = TRUE WHERE space_key = 'reunions'`);
});

test('2 · a post sits in one real space', async () => {
  const p = await s.post(maria, 'Garden or church?', 'Half our guests are seniors.', false);
  await s.asUser(maria);
  await db.query(`UPDATE public.creator_chapters SET space_key = 'weddings' WHERE chapter_id = $1`, [p.chapter_id]);
  await s.asOwner();
  const row = (await db.query<{ space_key: string }>(`SELECT space_key FROM public.creator_chapters WHERE chapter_id = $1`, [p.chapter_id])).rows[0]!;
  assert.equal(row.space_key, 'weddings');
  assert.ok(
    await s.refusal(async () => {
      await s.asUser(maria);
      await db.query(`UPDATE public.creator_chapters SET space_key = 'made-up' WHERE chapter_id = $1`, [p.chapter_id]);
    }),
    'a made-up space is refused',
  );
});

test('3 · following is a person’s own, and private', async () => {
  const follow = async (uid: string, key: string, as = uid) => {
    await s.asUser(as);
    await db.query(`INSERT INTO public.article_space_follows (user_id, space_key) VALUES ($1, $2)`, [uid, key]);
    await s.asOwner();
  };
  await follow(maria, 'weddings');
  await follow(maria, 'budget');
  await follow(jose, 'planning');
  assert.ok(await s.refusal(() => follow(maria, 'weddings')), 'one follow per space');
  assert.ok(await s.refusal(() => follow(jose, 'weddings', maria)), 'nobody follows in another person’s name');

  await s.asOwner();
  await db.query(`UPDATE public.article_spaces SET active = FALSE WHERE space_key = 'reunions'`);
  assert.ok(await s.refusal(() => follow(maria, 'reunions')), 'a retired space takes no new follows');
  await s.asOwner();
  await db.query(`UPDATE public.article_spaces SET active = TRUE WHERE space_key = 'reunions'`);

  await s.asUser(jose);
  const seen = (await db.query<{ user_id: string }>(`SELECT user_id FROM public.article_space_follows`)).rows;
  assert.deepEqual(seen.map((r) => r.user_id), [jose], 'a person reads only their own follows');
  const gone = await db.query(`DELETE FROM public.article_space_follows WHERE user_id = $1`, [maria]);
  assert.equal(gone.affectedRows ?? 0, 0, 'nobody unfollows for someone else');
  await s.asUser(maria);
  const mine = await db.query(`DELETE FROM public.article_space_follows WHERE space_key = 'budget'`);
  assert.equal(mine.affectedRows, 1, 'a person unfollows for themselves');

  await s.asAnon();
  assert.ok(await s.refusal(() => db.query(`SELECT * FROM public.article_space_follows`)), 'anon reads no follows');
  await s.asOwner();
});
