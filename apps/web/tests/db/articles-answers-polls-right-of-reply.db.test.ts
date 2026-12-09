/**
 * ✅ ARTICLES · STAGE 5a — "THIS ANSWERED IT", POLLS AND A SUPPLIER'S RIGHT OF REPLY, asserted against the DATABASE
 * through real sessions (migration 20271382968264; drawing: Setnayan-specs PR #74, screens 27 · 30 · 31 · 34).
 *
 *   1. Only the post's writer marks one shown reply of that post as the answer; they can change it or take it back.
 *   2. A poll: one vote per person, for a choice it has, while it is open; nobody reads who voted; it cannot be
 *      edited after its first vote; closed stays closed.
 *   3. A comment naming a shop rings the shop; the shop's first reply under it is stamped as its right of reply —
 *      once per comment, and never by typing the mark.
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
let thread: Post;

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  maria = await s.signUp('maria@test.local', 'customer');
  bea = await s.signUp('bea@test.local', 'customer');
  jose = await s.signUp('jose@test.local', 'customer');
  shop = await s.signUp('shop@test.local', 'vendor');
  await s.asOwner();
  await db.query(`UPDATE public.vendor_profiles SET business_name = 'Tala Studio', business_slug = 'tala-studio', public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`, [shop]);
  await db.query(`UPDATE public.users SET posting_name = 'maria.plans' WHERE user_id = $1`, [maria]);
  await db.query(`UPDATE public.users SET posting_name = 'ninang.bea' WHERE user_id = $1`, [bea]);
  await db.query(`UPDATE public.users SET posting_name = 'jose.m' WHERE user_id = $1`, [jose]);
  thread = await s.post(maria, 'First look: sulit ba?', 'Our first look photos.', false);
});

after(async () => {
  await db?.close();
});

const as = (uid: string, sql: string, params: unknown[] = []) => async () => {
  await s.asUser(uid);
  await db.query(sql, params);
};

test('1 · only the writer marks one shown reply as the answer, and can change it', async () => {
  const r1 = await s.reply(bea, thread.chapter_id, 'Ginawa namin. Mas kalmado kaming dalawa.', false);
  const r2 = await s.reply(jose, thread.chapter_id, 'Family photos before the ceremony, too.', false);
  const other = await s.post(bea, 'Garden or church?', 'Seniors.', false);
  const elsewhere = await s.reply(jose, other.chapter_id, 'Garden!', false);

  const mark = `INSERT INTO public.article_answers (chapter_id, reply_id) VALUES ($1, $2)`;
  assert.ok(await s.refusal(as(bea, mark, [thread.chapter_id, r1.reply_id])), 'only the post’s writer marks the answer');
  assert.ok(await s.refusal(as(maria, mark, [thread.chapter_id, elsewhere.reply_id])), 'a reply from another post is refused');
  await as(maria, mark, [thread.chapter_id, r1.reply_id])();
  assert.ok(await s.refusal(as(maria, mark, [thread.chapter_id, r2.reply_id])), 'one answer per post');

  await as(maria, `UPDATE public.article_answers SET reply_id = $2 WHERE chapter_id = $1`, [thread.chapter_id, r2.reply_id])();
  await s.asOwner();
  const now = (await db.query<{ reply_id: string }>(`SELECT reply_id FROM public.article_answers WHERE chapter_id = $1`, [thread.chapter_id])).rows[0]!;
  assert.equal(now.reply_id, r2.reply_id, 'the writer changes the answer');

  await s.asUser(bea);
  const gone = await db.query(`DELETE FROM public.article_answers WHERE chapter_id = $1`, [thread.chapter_id]);
  assert.equal(gone.affectedRows ?? 0, 0, 'nobody else takes it back');
  await s.asUser(maria);
  const mine = await db.query(`DELETE FROM public.article_answers WHERE chapter_id = $1`, [thread.chapter_id]);
  assert.equal(mine.affectedRows, 1, 'the writer takes it back');
  await s.asOwner();
});

test('2 · a poll: one vote each, a real choice, open only; locked after the first vote', async () => {
  const debut = await s.post(maria, 'Debut ideas na hindi 18 roses', 'Ano ang ginawa ninyo?', false);
  const addPoll = `INSERT INTO public.article_polls (chapter_id, question, choices) VALUES ($1, $2, $3)`;
  assert.ok(await s.refusal(as(maria, addPoll, [debut.chapter_id, '   ', ['A', 'B']])), 'a blank question is refused (none at all is fine)');
  assert.ok(await s.refusal(as(bea, addPoll, [debut.chapter_id, 'Alin?', ['A', 'B']])), 'only the writer adds a poll');
  assert.ok(await s.refusal(as(maria, addPoll, [debut.chapter_id, 'Alin?', ['Only one']])), 'two choices at least');
  assert.ok(await s.refusal(as(maria, addPoll, [debut.chapter_id, 'Alin?', ['A', 'B', 'C', 'D', 'E']])), 'four at most');
  await as(maria, addPoll, [debut.chapter_id, 'Alin ang pipiliin ninyo?', ['18 letters', '18 photos', 'Simple dinner lang']])();

  // Before any vote the writer may still fix a word.
  await as(maria, `UPDATE public.article_polls SET choices = $2 WHERE chapter_id = $1`, [debut.chapter_id, ['18 letters', '18 photos', 'Simple dinner']])();

  const vote = `INSERT INTO public.article_poll_votes (chapter_id, user_id, choice) VALUES ($1, $2, $3)`;
  await as(bea, vote, [debut.chapter_id, bea, 0])();
  assert.ok(await s.refusal(as(bea, vote, [debut.chapter_id, bea, 1])), 'one vote per person');
  assert.ok(await s.refusal(as(jose, vote, [debut.chapter_id, jose, 3])), 'a choice the poll does not have is refused');
  assert.ok(await s.refusal(as(jose, vote, [debut.chapter_id, bea, 1])), 'nobody votes in another person’s name');
  await as(jose, vote, [debut.chapter_id, jose, 1])();
  assert.ok(await s.refusal(as(bea, `UPDATE public.article_poll_votes SET choice = 2 WHERE user_id = $1`, [bea])), 'a vote is not changed');

  await s.asUser(jose);
  const seen = (await db.query<{ user_id: string }>(`SELECT user_id FROM public.article_poll_votes`)).rows;
  assert.deepEqual(seen.map((r) => r.user_id), [jose], 'nobody reads who voted for what');

  assert.match(
    (await s.refusal(as(maria, `UPDATE public.article_polls SET question = 'Changed?' WHERE chapter_id = $1`, [debut.chapter_id]))) ?? '',
    /article_poll_has_votes/,
    'a poll cannot be edited after its first vote',
  );
  await as(maria, `UPDATE public.article_polls SET closed_at = now() WHERE chapter_id = $1`, [debut.chapter_id])();
  assert.ok(await s.refusal(as(maria, vote, [debut.chapter_id, maria, 2])), 'a closed poll takes no vote');
  await as(maria, `UPDATE public.article_polls SET closed_at = NULL WHERE chapter_id = $1`, [debut.chapter_id])();
  await s.asOwner();
  const closed = (await db.query<{ closed: boolean }>(`SELECT closed_at IS NOT NULL AS closed FROM public.article_polls WHERE chapter_id = $1`, [debut.chapter_id])).rows[0]!;
  assert.equal(closed.closed, true, 'closed stays closed');
});

test('3 · a comment naming a shop rings the shop; its first reply under it is its right of reply', async () => {
  // The owner's comment rule (6 Dec 2026): bea and jose each commented in test 1, so each waits for an answer
  // before commenting again. The post's writer answers both.
  await s.asOwner();
  const waitingOn = (await db.query<{ reply_id: string }>(
    `SELECT reply_id FROM public.creator_chapter_replies
      WHERE chapter_id = $1 AND parent_reply_id IS NULL AND user_id = ANY($2::uuid[])`,
    [thread.chapter_id, [bea, jose]],
  )).rows;
  for (const w of waitingOn) await s.reply(maria, thread.chapter_id, 'Salamat!', false, w.reply_id);
  const named = await s.reply(bea, thread.chapter_id, 'Tala Studio did our first look. Sulit!', false);
  await s.asOwner();
  const bell = (await db.query<{ title: string; body: string }>(
    `SELECT title, body FROM public.notifications WHERE user_id = $1 AND type = 'article_reply'`,
    [shop],
  )).rows;
  assert.deepEqual(bell.map((n) => n.title), ['ninang.bea named your shop in a reply'], 'the shop hears it was named');
  assert.match(bell[0]!.body, /You may reply once, as your shop\./);

  const waiting = async (uid: string) => {
    await s.asUser(uid);
    const r = await db.query<{ id: string }>(`SELECT public.article_replies_naming_my_shop($1) AS id`, [thread.chapter_id]);
    await s.asOwner();
    return r.rows.map((x) => x.id);
  };
  assert.deepEqual(await waiting(shop), [named.reply_id], 'the shop is shown the one comment waiting for its reply');
  assert.deepEqual(await waiting(jose), [], 'an account without a shop is shown nothing');

  const answer = async (body: string, rightOfReply = false) => {
    await s.asUser(shop);
    const r = await db.query<{ right_of_reply: boolean }>(
      `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, posted_anonymously, parent_reply_id, right_of_reply)
       VALUES ($1, $2, $3, FALSE, $4, $5) RETURNING right_of_reply`,
      [thread.chapter_id, shop, body, named.reply_id, rightOfReply],
    );
    await s.asOwner();
    return r.rows[0]!.right_of_reply;
  };
  assert.equal(await answer('Salamat po! Glad it worked.'), true, 'the shop’s first reply under it is its right of reply');
  assert.equal(await answer('One more thing.', true), false, 'once per comment — the mark cannot be typed');
  assert.deepEqual(await waiting(shop), [], 'once it replied, the door closes');

  // A comment that names nobody gives no right of reply.
  const plain = await s.reply(jose, thread.chapter_id, 'Ang ganda ng light.', false);
  await s.asUser(shop);
  const r = await db.query<{ right_of_reply: boolean }>(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, posted_anonymously, parent_reply_id, right_of_reply)
     VALUES ($1, $2, 'Salamat!', FALSE, $3, TRUE) RETURNING right_of_reply`,
    [thread.chapter_id, shop, plain.reply_id],
  );
  assert.equal(r.rows[0]!.right_of_reply, false, 'typed TRUE is not a right of reply');
  await s.asOwner();
});
