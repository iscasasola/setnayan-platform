/**
 * 📅 NOTHING EARLY, NOTHING TAKEN DOWN (the Articles desk, owner 8 Dec 2026: "new ones with a show-on date"), asserted
 * against the replayed database (migration 20271392599322) through the public's own sessions.
 *   1. One of Setnayan's articles dated ahead is handed to nobody: not to a visitor, not to a signed-in person, not
 *      through the address check, not with replies; and it opens by itself when its date arrives. This holds even when the
 *      account that owns them has a public profile and `users` can be read. Today `users` hides every other person, which
 *      is all that kept the older policy shut; the test opens it, so the policy has to hold by itself.
 *   2. An article that was taken down is not readable straight from the API either.
 *   3. A person's own published chapter with no date still shows, as before.
 *   4. `edited_at` belongs to Setnayan's own articles only.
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
let team = '';
let reader = '';

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  team = await s.signUp('team@test.local', 'customer');
  reader = await s.signUp('reader@test.local', 'customer');
  await s.asOwner();
  await db.query(`UPDATE public.users SET is_internal = TRUE, public_profile_enabled = TRUE, posting_name = 'sample.team' WHERE user_id = $1`, [team]);
  await db.exec(`CREATE POLICY test_profiles_readable ON public.users FOR SELECT TO anon, authenticated USING (TRUE)`);
  await db.query(`UPDATE public.users SET public_profile_enabled = TRUE, posting_name = 'sample.reader' WHERE user_id = $1`, [reader]);
});
after(async () => {
  await db?.close();
});

async function own(when: string | null): Promise<string> {
  await s.asOwner();
  return (await db.query<{ id: string }>(
    `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, is_journal)
     VALUES ($1, 'A sample article', 'wedding', 'Words.', 'published', now() + $2::interval, TRUE) RETURNING chapter_id AS id`,
    [team, when],
  )).rows[0]!.id;
}
/** Who can read it: a visitor, a signed-in person, and the "is it open" check every reply and vote asks. */
async function seen(id: string): Promise<boolean[]> {
  await s.asAnon();
  const anon = await s.visible('creator_chapters', 'chapter_id', id);
  const open = (await db.query<{ o: boolean }>(`SELECT public.article_is_open($1) AS o`, [id])).rows[0]!.o;
  await s.asUser(reader);
  const person = await s.visible('creator_chapters', 'chapter_id', id);
  await s.asOwner();
  return [anon, person, open];
}

test('1 · dated ahead, nobody can read it; its date opens it', async () => {
  const id = await own('1 minute');
  assert.deepEqual(await seen(id), [false, false, false]);
  assert.match((await s.refusal(() => s.reply(reader, id, 'Early.', false))) ?? '', /row-level security/, 'nobody answers an article that is not out');
  await db.query(`UPDATE public.creator_chapters SET published_at = now() - interval '1 second' WHERE chapter_id = $1`, [id]);
  assert.deepEqual(await seen(id), [true, true, true]);
  assert.deepEqual(await seen(await own(null)), [false, false, false], 'no date is never public');
});

test('2 · taken down, the API hands it to nobody', async () => {
  const id = await own('-1 day');
  await db.query(`UPDATE public.creator_chapters SET removed_at = now() WHERE chapter_id = $1`, [id]);
  assert.deepEqual(await seen(id), [false, false, false]);
  const p = await s.post(reader, 'A sample post', 'Words.', false);
  await db.query(`UPDATE public.creator_chapters SET removed_at = now() WHERE chapter_id = $1`, [p.chapter_id]);
  await s.asAnon();
  assert.equal(await s.visible('creator_chapters', 'chapter_id', p.chapter_id), false);
  await s.asOwner();
});

test('3 · a person’s published chapter with no date still shows', async () => {
  const p = await s.post(reader, 'An older chapter', 'Words.', false);
  await db.query(`UPDATE public.creator_chapters SET published_at = NULL WHERE chapter_id = $1`, [p.chapter_id]);
  await s.asAnon();
  assert.equal(await s.visible('creator_chapters', 'chapter_id', p.chapter_id), true);
  await s.asOwner();
});

test('4 · "Updated" is for Setnayan’s own articles only', async () => {
  const id = await own('-1 day');
  await db.query(`UPDATE public.creator_chapters SET edited_at = now() WHERE chapter_id = $1`, [id]);
  const p = await s.post(reader, 'Mine', 'Words.', false);
  assert.match((await s.refusal(() => db.query(`UPDATE public.creator_chapters SET edited_at = now() WHERE chapter_id = $1`, [p.chapter_id]))) ?? '', /creator_chapters_edited_is_setnayans/);
});

test('5 · no function the public may call reads chapters without asking for the date', async () => {
  const fns = (await db.query<{ name: string; src: string }>(
    `SELECT p.proname AS name, p.prosrc AS src FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef AND p.prosrc ~ 'creator_chapters' AND p.prorettype <> 'trigger'::regtype
        AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
      ORDER BY 1`,
  )).rows;
  assert.ok(fns.length > 0);
  // These hand back a verdict, a slug or a creator's offer, never an article's words.
  const NO_WORDS = new Set(['article_rate_limit_check', 'article_unique_slug', 'link_creator_offer_deliverable', 'offer_creator_reach_hold', 'respond_creator_offer']);
  assert.deepEqual(fns.filter((f) => !NO_WORDS.has(f.name) && !/published_at\s*<=\s*now\(\)|article_is_open/.test(f.src)).map((f) => f.name), []);
});
