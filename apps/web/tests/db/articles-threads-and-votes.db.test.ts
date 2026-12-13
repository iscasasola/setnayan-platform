/**
 * 📰 ARTICLES · STAGE 2 — THREADS AND HELPFUL VOTES, asserted against the DATABASE through real sessions
 * (migration 20271380934589; drawing: Setnayan-specs PR #74, owner 5 Dec 2026 "approve all").
 *
 *   1. A reply answers a reply, inside the same post. Never a reply in another post, one Setnayan took down, or one
 *      held for a quick look; and the parent never changes afterwards.
 *   2. Helpful votes: one per person per post or reply, up only (taking it back deletes it), only on what is open.
 *   3. Nobody reads who voted: anon reads nothing, a signed-in person reads only their own votes. The scores are
 *      counted by the server (service role), so the count is the only thing that leaves the database.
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
let writer = '';
let reader = '';
let third = '';
let thread: Post;
let other: Post;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec(`SET TIME ZONE 'UTC'`);
  s = articleSessions(db);
  writer = await s.signUp('writer@test.local', 'customer');
  reader = await s.signUp('reader@test.local', 'customer');
  third = await s.signUp('third@test.local', 'customer');
  const shop = await s.signUp('shop@test.local', 'vendor');
  await s.asOwner();
  await db.query(`UPDATE public.vendor_profiles SET business_name = 'Tala Studio', business_slug = 'tala-studio', public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`, [shop]);
  await db.query(`UPDATE public.users SET posting_name = 'reader.one' WHERE user_id = $1`, [reader]);
  thread = await s.post(writer, 'Garden or church in Tagaytay?', 'Half our guests are seniors.', true);
  other = await s.post(writer, 'Saan kayo nag-cut?', 'Lampas na sa budget.', true);
});

after(async () => {
  await db?.close();
});

test('1 · a reply answers a reply in the same post, never across posts, never a closed one, and stays put', async () => {
  const top = await s.reply(reader, thread.chapter_id, 'Church muna, then garden.', false);
  const answer = await s.reply(third, thread.chapter_id, 'Same here!', true, top.reply_id);
  const deeper = await s.reply(writer, thread.chapter_id, 'Salamat!', true, answer.reply_id);
  await s.asOwner();
  const rows = (await db.query<{ reply_id: string; parent_reply_id: string | null }>(
    `SELECT reply_id, parent_reply_id FROM public.creator_chapter_replies WHERE reply_id = ANY($1::uuid[])`,
    [[top.reply_id, answer.reply_id, deeper.reply_id]],
  )).rows;
  const parentOf = new Map(rows.map((r) => [r.reply_id, r.parent_reply_id]));
  assert.equal(parentOf.get(top.reply_id), null);
  assert.equal(parentOf.get(answer.reply_id), top.reply_id);
  assert.equal(parentOf.get(deeper.reply_id), answer.reply_id, 'answers can go deeper than the screen draws');

  assert.match(
    (await s.refusal(() => s.reply(reader, other.chapter_id, 'Wrong thread', false, top.reply_id))) ?? '',
    /article_reply_parent_closed/,
    'a reply in another post is never a parent',
  );

  const held = await s.reply(third, thread.chapter_id, 'Tala Studio was late.', true);
  assert.equal(held.held, true, 'it names a supplier, so it is held');
  assert.match(
    (await s.refusal(() => s.reply(reader, thread.chapter_id, 'Which one?', false, held.reply_id))) ?? '',
    /article_reply_parent_closed/,
    'a held reply takes no answers until it shows',
  );

  await s.asOwner();
  await db.query(`UPDATE public.creator_chapter_replies SET removed_at = now() WHERE reply_id = $1`, [answer.reply_id]);
  assert.match(
    (await s.refusal(() => s.reply(reader, thread.chapter_id, 'Hmm', false, answer.reply_id))) ?? '',
    /article_reply_parent_closed/,
    'a reply Setnayan took down takes no new answers',
  );

  await s.asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Salamat po!', parent_reply_id = NULL WHERE reply_id = $1`, [deeper.reply_id]).catch(() => {});
  await s.asOwner();
  const after = (await db.query<{ p: string | null }>(`SELECT parent_reply_id AS p FROM public.creator_chapter_replies WHERE reply_id = $1`, [deeper.reply_id])).rows[0]!;
  assert.equal(after.p, answer.reply_id, 'the parent never changes after the reply is written');
});

test('2 · a Helpful vote: one per person, up only, taken back by deleting it, only on what is open', async () => {
  const r = await s.reply(reader, thread.chapter_id, 'Bring shawls for the elders.', false);
  const vote = async (uid: string, target: { chapter_id?: string; reply_id?: string }) => {
    await s.asUser(uid);
    await db.query(`INSERT INTO public.article_helpful_votes (user_id, chapter_id, reply_id) VALUES ($1, $2, $3)`, [
      uid,
      target.chapter_id ?? null,
      target.reply_id ?? null,
    ]);
    await s.asOwner();
  };
  await vote(reader, { chapter_id: thread.chapter_id });
  await vote(third, { chapter_id: thread.chapter_id });
  await vote(writer, { reply_id: r.reply_id });
  assert.ok(await s.refusal(() => vote(reader, { chapter_id: thread.chapter_id })), 'one vote per person per post');
  assert.ok(await s.refusal(() => vote(writer, { reply_id: r.reply_id })), 'one vote per person per reply');
  assert.ok(await s.refusal(() => vote(reader, { chapter_id: thread.chapter_id, reply_id: r.reply_id })), 'one target per vote');
  assert.ok(await s.refusal(() => vote(reader, { chapter_id: undefined })), 'a vote needs a target');
  assert.ok(await s.refusal(async () => {
    await s.asUser(third);
    await db.query(`INSERT INTO public.article_helpful_votes (user_id, reply_id) VALUES ($1, $2)`, [reader, r.reply_id]);
  }), 'nobody votes in another person’s name');

  const draft = await s.post(writer, 'Not yet', 'A draft.', false, 'draft');
  assert.ok(await s.refusal(() => vote(reader, { chapter_id: draft.chapter_id })), 'a draft takes no votes');
  // The writer, not `third`: under the owner's comment rule (6 Dec 2026) third's held comment from test 1 still waits.
  const held = await s.reply(writer, thread.chapter_id, 'Tala Studio again.', true);
  assert.ok(await s.refusal(() => vote(reader, { reply_id: held.reply_id })), 'a held reply takes no votes');

  // Taking it back: the voter deletes their own vote; nobody else can.
  await s.asUser(writer);
  const notMine = await db.query(`DELETE FROM public.article_helpful_votes WHERE chapter_id = $1`, [thread.chapter_id]);
  assert.equal(notMine.affectedRows ?? 0, 0, 'a person cannot take back someone else’s vote');
  await s.asUser(reader);
  const mine = await db.query(`DELETE FROM public.article_helpful_votes WHERE chapter_id = $1`, [thread.chapter_id]);
  assert.equal(mine.affectedRows, 1);
  await s.asOwner();
  const left = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.article_helpful_votes WHERE chapter_id = $1`, [thread.chapter_id])).rows[0]!;
  assert.equal(left.n, 1);
});

test('3 · nobody reads who voted: anon reads nothing, a person reads only their own votes', async () => {
  await s.asAnon();
  assert.ok(await s.refusal(() => db.query(`SELECT * FROM public.article_helpful_votes`)), 'anon cannot read votes');
  await s.asUser(third);
  const seen = (await db.query<{ user_id: string }>(`SELECT user_id FROM public.article_helpful_votes`)).rows;
  assert.ok(seen.length >= 1);
  assert.ok(seen.every((v) => v.user_id === third), 'a person reads only their own votes');
  await s.asOwner();
});
