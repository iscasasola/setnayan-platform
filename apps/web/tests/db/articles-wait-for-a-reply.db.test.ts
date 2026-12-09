/**
 * 💬 THE OWNER'S COMMENT RULE, asserted against the DATABASE through real sessions (migration
 * 20271384112618; owner 6 Dec 2026, verbatim: "you cannot comment again until someone else comments under your
 * comment. replies can be unlimited. you can edit your comment on the first 5 minutes.").
 *
 *   1. A second comment on one post waits until someone else answers the first; then it goes through.
 *   2. Replies under comments are unlimited; the writer's own answers, and a held one, do not open the wait.
 *   3. The page's question (`article_may_comment`) says what the insert guard does; the inner rule is not callable.
 *   4. The words can be edited for the first 5 minutes, then not; showing the posting name stays open.
 *   5. The reply count per window is gone: `articles_replies_per_window` no longer exists.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { articleSessions, type Post } from './article-sessions';

let db: PGlite;
let s: ReturnType<typeof articleSessions>;
let maria = '';
let bea = '';
let jose = '';
let shop = '';
let post: Post;

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  maria = await s.signUp('maria@test.local', 'customer');
  bea = await s.signUp('bea@test.local', 'customer');
  jose = await s.signUp('jose@test.local', 'customer');
  shop = await s.signUp('shop@test.local', 'vendor');
  await s.asOwner();
  await db.query(`UPDATE public.vendor_profiles SET business_name = 'Lutong Bahay Catering', business_slug = 'lutong-bahay-catering', public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`, [shop]);
  // A named post opens to replies only when its writer has a posting name (`article_is_open`).
  await db.query(`UPDATE public.users SET posting_name = 'maria.plans' WHERE user_id = $1`, [maria]);
  await db.query(`UPDATE public.users SET posting_name = 'ninang.bea' WHERE user_id = $1`, [bea]);
  await db.query(`UPDATE public.users SET posting_name = 'jose.m' WHERE user_id = $1`, [jose]);
  post = await s.post(maria, 'Garden or church?', 'Half of our guests are seniors.', false);
});

after(async () => {
  await db?.close();
});

const comment = (uid: string, body: string) => () => s.reply(uid, post.chapter_id, body, false);
const mayComment = async (uid: string): Promise<boolean> => {
  await s.asUser(uid);
  const r = await db.query<{ ok: boolean }>(`SELECT public.article_may_comment($1) AS ok`, [post.chapter_id]);
  await s.asOwner();
  return r.rows[0]!.ok;
};

test('1 · a second comment waits until someone else answers the first', async () => {
  assert.equal(await mayComment(bea), true, 'a first comment is open');
  const first = await s.reply(bea, post.chapter_id, 'Church, then a garden reception.', false);
  assert.equal(await mayComment(bea), false);
  assert.match((await s.refusal(comment(bea, 'And one more thing.'))) ?? '', /articles_wait_for_a_reply/);

  // Someone else answers, two levels down: the wait ends.
  await s.reply(jose, post.chapter_id, 'How long was the gap?', false, first.reply_id);
  assert.equal(await mayComment(bea), true, 'an answer under it opens the next comment');
  assert.equal(await s.refusal(comment(bea, 'And one more thing.')), null);
  assert.equal(await mayComment(bea), false, 'the new comment waits for its own answer');

  // Another person's wait is their own.
  assert.equal(await mayComment(jose), true, 'a reply is not a comment: jose has not commented yet');
});

test('2 · replies are unlimited; the writer’s own answers and a held one do not open the wait', async () => {
  const lonely = await s.post(maria, 'Weekday wedding?', 'Sulit ba?', false);
  const first = await s.reply(jose, lonely.chapter_id, 'Weekday kami. Mas maraming libre.', false);
  // Unlimited replies, under any comment, including the writer's own.
  for (let i = 0; i < 6; i += 1) await s.reply(jose, lonely.chapter_id, `Isa pa: ${i}`, false, first.reply_id);
  const ask = (uid: string) => async () => {
    await s.asUser(uid);
    const r = await db.query<{ ok: boolean }>(`SELECT public.article_may_comment($1) AS ok`, [lonely.chapter_id]);
    return r.rows[0]!.ok;
  };
  assert.equal(await ask(jose)(), false, 'the writer answering themselves does not open the wait');
  await s.asOwner();
  // A held answer (Anonymous, naming a supplier) waits for its look first, so it does not count yet.
  const held = await s.reply(bea, lonely.chapter_id, 'Lutong Bahay Catering po, sakto ang serving.', true, first.reply_id);
  assert.equal(held.held, true, 'the answer names a supplier anonymously: held');
  assert.equal(await ask(jose)(), false, 'a held answer does not open the wait');
  await s.asOwner();
  await db.query(`UPDATE public.creator_chapter_replies SET held_at = NULL WHERE reply_id = $1`, [held.reply_id]);
  assert.equal(await ask(jose)(), true, 'a shown answer by someone else opens it');
  await s.asOwner();
});

test('3 · the page’s question is the guard’s; the inner rule is not callable from a browser', async () => {
  await s.asAnon();
  assert.ok(await s.refusal(() => db.query(`SELECT public.article_may_comment($1)`, [post.chapter_id])), 'anon may not ask');
  assert.ok(
    await s.refusal(async () => {
      await s.asUser(maria);
      await db.query(`SELECT public.article_comment_waits($1, $2)`, [post.chapter_id, bea]);
    }),
    'the inner rule names another person: never callable',
  );
  // A takedown by Setnayan ends the wait (the comment no longer stands).
  const quiet = await s.post(maria, 'Rain plan?', 'Tents or indoor?', false);
  const c = await s.reply(bea, quiet.chapter_id, 'Tents.', false);
  await s.asOwner();
  await db.query(`UPDATE public.creator_chapter_replies SET removed_at = now() WHERE reply_id = $1`, [c.reply_id]);
  assert.equal(await s.refusal(() => s.reply(bea, quiet.chapter_id, 'Indoor pala.', false)), null);
});

test('4 · the words are editable for the first 5 minutes; the posting name stays open', async () => {
  const p = await s.post(maria, 'Sponsors?', 'Ilan ang principal sponsors ninyo?', false);
  const mine = await s.reply(bea, p.chapter_id, 'Anim na pares.', true);
  const edit = (uid: string, body: string) => async () => {
    await s.asUser(uid);
    const r = await db.query(`UPDATE public.creator_chapter_replies SET body = $1 WHERE reply_id = $2 RETURNING reply_id`, [body, mine.reply_id]);
    if (r.rows.length === 0) throw new Error('no row changed');
  };
  assert.equal(await s.refusal(edit(bea, 'Anim na pares, plus secondary.')), null, 'within 5 minutes the words change');
  assert.ok(await s.refusal(edit(jose, 'Not mine.')), 'only the writer edits');

  await s.asOwner();
  await db.query(`UPDATE public.creator_chapter_replies SET created_at = now() - interval '6 minutes' WHERE reply_id = $1`, [mine.reply_id]);
  assert.match((await s.refusal(edit(bea, 'Too late.'))) ?? '', /articles_edit_window_closed/);
  await s.asUser(bea);
  await db.query(`UPDATE public.creator_chapter_replies SET posted_anonymously = false WHERE reply_id = $1`, [mine.reply_id]);
  await s.asOwner();
  const r = await db.query<{ body: string; posted_anonymously: boolean }>(
    `SELECT body, posted_anonymously FROM public.creator_chapter_replies WHERE reply_id = $1`,
    [mine.reply_id],
  );
  assert.deepEqual(r.rows[0], { body: 'Anim na pares, plus secondary.', posted_anonymously: false });
});

test('5 · the reply count per window is gone; posts keep their limit', async () => {
  const col = await db.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'platform_settings' AND column_name LIKE 'articles_%' ORDER BY 1`,
  );
  assert.deepEqual(col.rows.map((x) => (x as { column_name: string }).column_name), ['articles_limit_window_minutes', 'articles_posts_per_window']);
});
