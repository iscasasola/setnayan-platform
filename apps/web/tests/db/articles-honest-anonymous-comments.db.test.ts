/**
 * 📰 ARTICLES · STAGE 1 — HONEST ANONYMOUS COMMENTS, asserted against the DATABASE through real sessions
 * (migration 20271379713767; drawing: Setnayan-specs PR #74, owner 5 Dec 2026 "approve all").
 *
 * The browser reaches these tables directly (the reply box inserts through the visitor's own session), so every
 * promise below lives in a policy or a trigger, never only in the screen:
 *   1. A shop speaks as the shop: an account tied to a shop cannot post or reply anonymously.
 *   2. Anonymous to readers: an anonymous post or reply is never handed to a reader's session — nor to the writer's
 *      public profile — while its own writer still reads it. Its thread stays open to replies.
 *   3. An anonymous comment that names a supplier (its name, or its setnayan.com link) is held, files one report
 *      on the one desk, and is shown to nobody but its writer. A named comment is never held.
 *   4. "Show it now with my posting name": the writer may go anonymous → named (the hold lifts, the report closes),
 *      never named → anonymous, and can never lift a hold while staying anonymous.
 *   5. The post limit: NULL settings refuse every post (fail closed); over the owner's number refuses with
 *      `articles_slow_down`; a draft is not a post; Setnayan's own writers are not limited. Asked about another account,
 *      the check answers nothing. Replies are not counted (owner 6 Dec 2026: a comment waits for an answer, a reply
 *      under it is unlimited; tests/db/articles-wait-for-a-reply.db.test.ts).
 *   7. The moderator's "Show it" (Admin › User reports): the service role lifts the hold and stamps the report; the
 *      comment stays Anonymous.
 *   8. (Review of #8815, 10 Dec 2026.) A draft turned public is a post: the limit counts it when it goes out, by the
 *      database's clock, and refuses it while the limit is unset.
 *   9. A shop is "named" on word edges only, and only a live shop; the browser may ask yes or no, never for an id.
 *  10. A poll speaks with its post: an Anonymous post whose poll names a supplier is held and files the one report.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { articleSessions, type Post, type Reply } from './article-sessions';

let replay: ReplayResult;
let db: PGlite;
let s: ReturnType<typeof articleSessions>;
const asOwner = () => s.asOwner();
const asUser = (uid: string) => s.asUser(uid);
const asAnon = () => s.asAnon();
const signUp = (email: string, t: 'vendor' | 'customer') => s.signUp(email, t);
const refusal = (run: () => Promise<unknown>) => s.refusal(run);
const post = (uid: string, title: string, body: string, anonymous: boolean, status = 'published'): Promise<Post> =>
  s.post(uid, title, body, anonymous, status);
const reply = (uid: string, chapterId: string, body: string, anonymous: boolean, parentReplyId: string | null = null): Promise<Reply> =>
  s.reply(uid, chapterId, body, anonymous, parentReplyId);
const visible = (table: 'creator_chapters' | 'creator_chapter_replies', idCol: string, id: string) => s.visible(table, idCol, id);
async function reportsFor(targetId: string): Promise<{ reason: string; status: string; reporter: string | null }[]> {
  await asOwner();
  return (await db.query<{ reason: string; status: string; reporter: string | null }>(
    `SELECT reason, status, reporter_user_id AS reporter FROM public.user_reports WHERE target_id = $1 ORDER BY created_at`,
    [targetId],
  )).rows;
}

let writer = '';
let other = '';
let supplier = '';
let thread: Post;
// The post writer's opening comment. Under the owner's comment rule (6 Dec 2026) a person's next comment on a post
// waits for an answer, while replies under a comment are unlimited, so the many comments below answer this one.
let base: Reply;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  s = articleSessions(db);
  await db.exec(`SET TIME ZONE 'UTC'`);
  writer = await signUp('writer@test.local', 'customer');
  other = await signUp('other@test.local', 'customer');
  supplier = await signUp('shop@test.local', 'vendor');
  await asOwner();
  // A LIVE shop (verified listing AND verified state, the one definition of live): only a live shop is ever "named".
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Tala Studio', business_slug = 'tala-studio',
            public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`,
    [supplier],
  );
  await db.query(`UPDATE public.users SET posting_name = 'maria.plans', public_profile_enabled = TRUE WHERE user_id = $1`, [writer]);
  await db.query(`UPDATE public.users SET posting_name = 'other.one' WHERE user_id = $1`, [other]);
  thread = await post(other, 'Garden or church in Tagaytay for 150 guests?', 'Half our guests are seniors.', false);
  base = await reply(other, thread.chapter_id, 'Ask me anything about the venues.', false);
});

after(async () => {
  await db?.close();
});

test('1 · a shop speaks as the shop: no anonymous post or reply from an account tied to a shop', async () => {
  const p = await refusal(() => post(supplier, 'Us, quietly', 'Book us.', true));
  assert.match(p ?? '', /article_shop_speaks_as_shop/, 'an anonymous post from a shop is refused');
  const r = await refusal(() => reply(supplier, thread.chapter_id, 'We are great.', true));
  assert.match(r ?? '', /article_shop_speaks_as_shop/, 'an anonymous reply from a shop is refused');
  const named = await reply(supplier, thread.chapter_id, 'We open in June.', false);
  assert.equal(named.held, false, 'the shop still replies as the shop');
});

test('2 · anonymous rows are never handed to a reader, nor to the writer’s public profile; the writer reads their own', async () => {
  const p = await post(writer, 'Is a weekday wedding worth it?', 'We saved a lot.', true);
  assert.equal(p.held, false);
  const r = await reply(writer, thread.chapter_id, 'Ours was on a Tuesday.', true);
  assert.equal(r.held, false);

  await asAnon();
  assert.equal(await visible('creator_chapters', 'chapter_id', p.chapter_id), false, 'anon cannot read an anonymous post (it carries the account)');
  assert.equal(await visible('creator_chapter_replies', 'reply_id', r.reply_id), false, 'anon cannot read an anonymous reply');
  const open = (await db.query<{ o: boolean }>(`SELECT public.article_is_open($1) AS o`, [p.chapter_id])).rows[0]!.o;
  assert.equal(open, true, 'but the anonymous post is open: the app reads it server-side');
  await asUser(other);
  assert.equal(await visible('creator_chapters', 'chapter_id', p.chapter_id), false, 'another account cannot read it either');
  assert.equal(await visible('creator_chapter_replies', 'reply_id', r.reply_id), false);
  await asUser(writer);
  assert.equal(await visible('creator_chapters', 'chapter_id', p.chapter_id), true, 'the writer reads their own post');
  assert.equal(await visible('creator_chapter_replies', 'reply_id', r.reply_id), true, 'and their own reply');
  await asOwner();

  // Its thread is open: another person replies to the anonymous post through their own session.
  const answer = await reply(other, p.chapter_id, 'Same here.', false);
  assert.equal(answer.held, false);
  await asAnon();
  assert.equal(await visible('creator_chapter_replies', 'reply_id', answer.reply_id), true, 'a named reply under an anonymous post is public');
  await asOwner();
});

test('3 · an anonymous comment that names a supplier is held, files one report, and only its writer sees it', async () => {
  const byName = await reply(writer, thread.chapter_id, 'Okay naman ang tala studio, pero late sila.', true, base.reply_id);
  assert.equal(byName.held, true, 'naming the shop (any case) holds it');
  const byLink = await reply(writer, thread.chapter_id, 'See setnayan.com/tala-studio before you book.', true, base.reply_id);
  assert.equal(byLink.held, true, 'its setnayan.com link holds it');
  const otherLink = await reply(writer, thread.chapter_id, 'Try setnayan.com/tala-studios-manila instead.', true, base.reply_id);
  assert.equal(otherLink.held, false, 'a different address that only starts the same is not that shop');
  const named = await reply(other, thread.chapter_id, 'Tala Studio was on time for us.', false, base.reply_id);
  assert.equal(named.held, false, 'a named comment is never held — the name stands behind it');

  assert.deepEqual(await reportsFor(byName.reply_id), [{ reason: 'names_a_supplier', status: 'open', reporter: null }],
    'one open report, filed by Setnayan itself');
  assert.deepEqual(await reportsFor(named.reply_id), []);

  await asUser(other);
  assert.equal(await visible('creator_chapter_replies', 'reply_id', byName.reply_id), false);
  await asUser(writer);
  assert.equal(await visible('creator_chapter_replies', 'reply_id', byName.reply_id), true, 'its writer sees it, with the reason');
  await asOwner();

  const heldPost = await post(writer, 'Tala Studio — worth it?', 'Asking for a friend.', true);
  assert.equal(heldPost.held, true, 'a post that names a supplier in its title is held too');
  assert.deepEqual((await reportsFor(heldPost.public_id)).map((r) => r.reason), ['names_a_supplier']);
  const closed = await refusal(() => reply(other, heldPost.chapter_id, 'Hello?', false));
  assert.notEqual(closed, null, 'a held post takes no replies until it is shown');
});

test('4 · show it with my posting name lifts the hold and closes the report; nothing lifts it anonymously', async () => {
  const held = await reply(writer, thread.chapter_id, 'Tala Studio forgot our album.', true, base.reply_id);
  assert.equal(held.held, true);

  // Refused outright (no column grant) or ignored by the guard — either way the hold stands.
  await refusal(async () => {
    await asUser(writer);
    await db.query(`UPDATE public.creator_chapter_replies SET held_at = NULL WHERE reply_id = $1`, [held.reply_id]);
  });
  const still = (await db.query<{ h: boolean }>(`SELECT held_at IS NOT NULL AS h FROM public.creator_chapter_replies WHERE reply_id = $1`, [held.reply_id])).rows[0]!;
  assert.equal(still.h, true, 'the writer cannot lift a hold and stay anonymous');

  await asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET posted_anonymously = FALSE WHERE reply_id = $1`, [held.reply_id]);
  await asOwner();
  const shown = (await db.query<{ h: boolean; a: boolean }>(
    `SELECT held_at IS NOT NULL AS h, posted_anonymously AS a FROM public.creator_chapter_replies WHERE reply_id = $1`, [held.reply_id])).rows[0]!;
  assert.deepEqual(shown, { h: false, a: false }, 'shown under the posting name, at once');
  assert.deepEqual((await reportsFor(held.reply_id)).map((r) => r.status), ['dismissed'], 'the desk no longer waits on it');
  await asAnon();
  assert.equal(await visible('creator_chapter_replies', 'reply_id', held.reply_id), true, 'readers see it now, named');
  await asOwner();

  const named = await reply(writer, thread.chapter_id, 'Named words stay named.', false, base.reply_id);
  await asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET posted_anonymously = TRUE WHERE reply_id = $1`, [named.reply_id]);
  await asOwner();
  const back = (await db.query<{ a: boolean }>(`SELECT posted_anonymously AS a FROM public.creator_chapter_replies WHERE reply_id = $1`, [named.reply_id])).rows[0]!;
  assert.equal(back.a, false, 'named never becomes anonymous: readers already saw the name');

  const quiet = await reply(writer, thread.chapter_id, 'Nothing to hold here.', true, base.reply_id);
  await asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Actually it was Tala Studio.' WHERE reply_id = $1`, [quiet.reply_id]);
  await asOwner();
  const edited = (await db.query<{ h: boolean }>(`SELECT held_at IS NOT NULL AS h FROM public.creator_chapter_replies WHERE reply_id = $1`, [quiet.reply_id])).rows[0]!;
  assert.equal(edited.h, true, 'an edit that names a supplier is held like a new comment');
});

test('5 · the post limit fails closed while unset, refuses over the owner’s number, and leaves drafts and Setnayan alone', async () => {
  const person = await signUp('quick@test.local', 'customer');
  await asOwner();
  await db.query(`UPDATE public.users SET posting_name = 'quick.one' WHERE user_id = $1`, [person]);

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = NULL, articles_limit_window_minutes = NULL WHERE id = 1`);
  assert.match((await refusal(() => post(person, 'First', 'Hello.', false))) ?? '', /articles_limit_not_set/, 'not set → refused, never unlimited');
  const hi = await reply(person, thread.chapter_id, 'Hi.', false);
  assert.ok(hi.reply_id, 'a comment is not counted: it waits for an answer instead');
  const draft = await post(person, 'A draft', 'Not public yet.', false, 'draft');
  assert.ok(draft.chapter_id, 'a draft is not a public post');

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 2, articles_limit_window_minutes = 60 WHERE id = 1`);
  await post(person, 'One', 'a', false);
  await post(person, 'Two', 'b', false);
  assert.match((await refusal(() => post(person, 'Three', 'c', false))) ?? '', /articles_slow_down/);
  for (const [i, anon] of [[1, false], [2, true], [3, false], [4, false]] as const) {
    await reply(person, thread.chapter_id, String(i), anon, hi.reply_id);
  }

  // Only ever the caller's own count: another account asking about `person` (now over the limit) learns nothing.
  const nosy = await signUp('nosy@test.local', 'customer');
  await asUser(nosy);
  const other = (await db.query<{ a: string }>(`SELECT public.article_rate_limit_check($1, 'post') AS a`, [person])).rows[0]!;
  assert.equal(other.a, 'ok', 'a signed-in account cannot learn whether another account posted recently');
  await asUser(person);
  const own = (await db.query<{ a: string }>(`SELECT public.article_rate_limit_check($1, 'post') AS a`, [person])).rows[0]!;
  assert.equal(own.a, 'slow_down', 'its own count still answers');
  const replies = (await db.query<{ a: string }>(`SELECT public.article_rate_limit_check($1, 'reply') AS a`, [person])).rows[0]!;
  assert.equal(replies.a, 'ok', 'replies are never counted');

  // Setnayan's own writers (service role, imports, a moderator's fix) are never limited.
  await asOwner();
  await db.query(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body) VALUES ($1, $2, 'From Setnayan')`,
    [thread.chapter_id, person],
  );
  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 1000, articles_limit_window_minutes = 60 WHERE id = 1`);
});

// 🕶 OWNER 23 Dec 2026, "yes to all": the limit is 3 posts per 1440 minutes (a day) — set by migration
// 20271391366874, filling only what is unset. Before that ruling the two shipped NULL (this test said so).
const DEFAULT_MIGRATION = '../../../../supabase/migrations/20271391366874_articles_post_limit_default_three_a_day.sql';

test('6 · as migrated, the limit is the owner’s 3 posts per 1440 minutes (23 Dec 2026)', async () => {
  const fresh = await createReplayedDb({ articleLimitsAsMigrated: true });
  try {
    const row = (await fresh.db.query<Record<string, number | null>>(
      `SELECT articles_posts_per_window AS p, articles_limit_window_minutes AS w
         FROM public.platform_settings WHERE id = 1`)).rows[0]!;
    assert.deepEqual(row, { p: 3, w: 1440 });
  } finally {
    await fresh.db.close();
  }
});

test('6b · the default never overwrites a number the admin typed, and the admin can still change it', async () => {
  const fresh = await createReplayedDb({ articleLimitsAsMigrated: true });
  try {
    const sql = readFileSync(join(__dirname, DEFAULT_MIGRATION), 'utf8');
    await fresh.db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 5, articles_limit_window_minutes = 60 WHERE id = 1`);
    await fresh.db.exec(sql); // re-applied: idempotent, and the admin's numbers stand
    const kept = (await fresh.db.query<Record<string, number | null>>(
      `SELECT articles_posts_per_window AS p, articles_limit_window_minutes AS w FROM public.platform_settings WHERE id = 1`)).rows[0]!;
    assert.deepEqual(kept, { p: 5, w: 60 });
    await fresh.db.query(`UPDATE public.platform_settings SET articles_posts_per_window = NULL, articles_limit_window_minutes = NULL WHERE id = 1`);
    await fresh.db.exec(sql); // unset again → the owner's default fills it
    const filled = (await fresh.db.query<Record<string, number | null>>(
      `SELECT articles_posts_per_window AS p, articles_limit_window_minutes AS w FROM public.platform_settings WHERE id = 1`)).rows[0]!;
    assert.deepEqual(filled, { p: 3, w: 1440 });
  } finally {
    await fresh.db.close();
  }
});

test('7 · the moderator’s Show it, as the service role: the hold lifts, it stays Anonymous, the report is actioned', async () => {
  // The exact writes of `resolveReport` (app/admin/user-reports/actions.ts, action `show`) through the admin client.
  const action = readFileSync(join(__dirname, '../../app/admin/user-reports/actions.ts'), 'utf8');
  assert.match(action, /from\('creator_chapters'\)\s*\.update\(\{ held_at: null \}\)\s*\.eq\('public_id', report\.target_id/);
  assert.match(action, /from\('creator_chapter_replies'\)\s*\.update\(\{ held_at: null \}\)\s*\.eq\('reply_id', report\.target_id/);
  assert.match(action, /show: 'actioned'/);
  const show = async (targetType: 'chapter' | 'chapter_reply', targetId: string) => {
    await db.exec('SET ROLE service_role');
    const target =
      targetType === 'chapter'
        ? await db.query(`UPDATE public.creator_chapters SET held_at = NULL WHERE public_id = $1 RETURNING 1`, [targetId])
        : await db.query(`UPDATE public.creator_chapter_replies SET held_at = NULL WHERE reply_id = $1 RETURNING 1`, [targetId]);
    assert.equal(target.rows.length, 1, 'the target row is found and written');
    const stamped = await db.query(
      `UPDATE public.user_reports SET status = 'actioned', action_taken = 'Shown after a quick look by a Setnayan moderator.',
              reviewed_at = now() WHERE target_id = $1 AND reason = 'names_a_supplier' RETURNING 1`,
      [targetId],
    );
    assert.equal(stamped.rows.length, 1, 'its one report is stamped');
    await asOwner();
  };

  const held = await reply(writer, thread.chapter_id, 'Tala Studio, sakto ang oras nila.', true, base.reply_id);
  assert.equal(held.held, true);
  await show('chapter_reply', held.reply_id);
  const r = (await db.query<{ h: boolean; a: boolean; removed: boolean }>(
    `SELECT held_at IS NOT NULL AS h, posted_anonymously AS a, removed_at IS NOT NULL AS removed
       FROM public.creator_chapter_replies WHERE reply_id = $1`, [held.reply_id])).rows[0]!;
  assert.deepEqual(r, { h: false, a: true, removed: false }, 'shown, and still Anonymous: the moderator never names the writer');
  assert.deepEqual((await reportsFor(held.reply_id)).map((x) => x.status), ['actioned']);
  await asUser(other);
  assert.equal(await visible('creator_chapter_replies', 'reply_id', held.reply_id), false,
    'still never handed to another session raw: the app reads it server-side, without the account');
  await asOwner();

  const heldPost = await post(writer, 'Tala Studio for a garden wedding?', 'Kumusta sila sa ulan?', true);
  assert.equal(heldPost.held, true);
  await show('chapter', heldPost.public_id);
  const open = (await db.query<{ o: boolean }>(`SELECT public.article_is_open($1) AS o`, [heldPost.chapter_id])).rows[0]!.o;
  assert.equal(open, true, 'a shown post is open to replies');
  assert.equal((await refusal(() => reply(other, heldPost.chapter_id, 'Maayos sila sa amin.', false))), null, 'and takes one');
});

test('8 · a draft turned public is a post: counted when it goes out, refused while the limit is unset', async () => {
  const person = await signUp('drafter@test.local', 'customer');
  await asOwner();
  await db.query(`UPDATE public.users SET posting_name = 'drafter.one' WHERE user_id = $1`, [person]);
  // `setChapterAudience` (app/dashboard/(account)/creator/actions.ts): the browser's own UPDATE of a draft's status.
  const goPublic = (chapterId: string, publishedAt = 'now()') => async () => {
    await asUser(person);
    await db.query(
      `UPDATE public.creator_chapters SET status = 'published', published_at = ${publishedAt} WHERE chapter_id = $1`,
      [chapterId],
    );
  };

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = NULL, articles_limit_window_minutes = NULL WHERE id = 1`);
  const quiet = await post(person, 'Quiet draft', 'Not yet.', false, 'draft');
  assert.match((await refusal(goPublic(quiet.chapter_id))) ?? '', /articles_limit_not_set/,
    'unset → the draft cannot go public either (fails closed, never unlimited)');

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 2, articles_limit_window_minutes = 60 WHERE id = 1`);
  const drafts = [];
  for (const t of ['D1', 'D2', 'D3']) drafts.push(await post(person, t, 'x', false, 'draft'));
  assert.equal(await refusal(goPublic(drafts[0]!.chapter_id)), null);
  // A typed past date does not hide a post from the count: the database stamps the time it went out.
  assert.equal(await refusal(goPublic(drafts[1]!.chapter_id, `now() - interval '3 days'`)), null);
  const stamped = (await db.query<{ recent: boolean }>(
    `SELECT published_at > now() - interval '1 minute' AS recent FROM public.creator_chapters WHERE chapter_id = $1`,
    [drafts[1]!.chapter_id],
  )).rows[0]!;
  assert.equal(stamped.recent, true, 'published_at is the database’s clock, not the typed one');
  assert.match((await refusal(goPublic(drafts[2]!.chapter_id))) ?? '', /articles_slow_down/, 'the third goes over the owner’s number');
  assert.match((await refusal(() => post(person, 'Straight out', 'y', false))) ?? '', /articles_slow_down/, 'and a direct post counts the same two');

  // Once out, the time it was counted by never moves: an edit of a published post is not a new post.
  await asUser(person);
  await db.query(`UPDATE public.creator_chapters SET body = 'edited', published_at = now() - interval '9 days' WHERE chapter_id = $1`, [drafts[0]!.chapter_id]);
  await asOwner();
  const kept = (await db.query<{ recent: boolean }>(
    `SELECT published_at > now() - interval '1 minute' AS recent FROM public.creator_chapters WHERE chapter_id = $1`,
    [drafts[0]!.chapter_id],
  )).rows[0]!;
  assert.equal(kept.recent, true, 'a published post cannot be back-dated out of the window');
  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 1000, articles_limit_window_minutes = 60 WHERE id = 1`);
});

test('9 · a shop is named on word edges, only while it is live, and the browser never gets a shop id', async () => {
  const names = async (text: string): Promise<string | null> =>
    (await db.query<{ id: string | null }>(`SELECT public.article_names_a_supplier($1) AS id`, [text])).rows[0]!.id;
  const shop = (await db.query<{ id: string }>(`SELECT vendor_profile_id AS id FROM public.vendor_profiles WHERE user_id = $1`, [supplier])).rows[0]!.id;

  await asOwner();
  assert.equal(await names('Okay naman ang Tala Studio.'), shop);
  assert.equal(await names('tala studio!'), shop, 'any case, punctuation is an edge');
  assert.equal(await names('We went to Talastudio Manila.'), null, 'inside another word is not the shop');
  assert.equal(await names('Our photographer was from Tala Studios.'), null, 'a longer word is not the shop');

  // A common word as a shop name: a substring match would "name" it in every comment holding that word.
  const common = await signUp('common@test.local', 'vendor');
  await asOwner();
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Sound', business_slug = 'sound-ph',
            public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`,
    [common],
  );
  const soundId = (await db.query<{ id: string }>(`SELECT vendor_profile_id AS id FROM public.vendor_profiles WHERE user_id = $1`, [common])).rows[0]!.id;
  assert.equal(await names('The soundtrack was soundless and the soundcheck ran late.'), null, 'no edge, no name');
  assert.equal(await names('Who did your sound?'), soundId, 'the word itself, on its edges, is the shop');
  const quiet = await reply(writer, thread.chapter_id, 'The soundtrack made me cry.', true, base.reply_id);
  assert.equal(quiet.held, false, 'an anonymous comment with the word inside another is not held');

  // A shop that is not live is never matched, so nothing here tells anyone a hidden shop exists.
  const hiddenShop = await signUp('hidden@test.local', 'vendor');
  await asOwner();
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Lihim Events', business_slug = 'lihim-events',
            public_visibility = 'hidden', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`,
    [hiddenShop],
  );
  assert.equal(await names('Lihim Events, anyone?'), null, 'a hidden shop’s name is not matched');
  assert.equal(await names('setnayan.com/lihim-events'), null, 'nor its address');

  // Two live shops in one text: the older one answers, every time.
  assert.equal(await names('Sound and Tala Studio both came.'), shop, 'the older shop, deterministically');

  // The browser: yes or no about live shops only, never an id.
  await asUser(other);
  assert.ok(await refusal(() => db.query(`SELECT public.article_names_a_supplier('Tala Studio')`)), 'no shop id for a browser');
  await asUser(other);
  const yes = (await db.query<{ y: boolean }>(`SELECT public.article_text_names_a_supplier('Tala Studio') AS y`)).rows[0]!.y;
  await asUser(other);
  const no = (await db.query<{ y: boolean }>(`SELECT public.article_text_names_a_supplier('Lihim Events') AS y`)).rows[0]!.y;
  await asOwner();
  assert.deepEqual([yes, no], [true, false], 'a public name answers yes; a hidden shop answers like no shop at all');
  await asAnon();
  assert.ok(await refusal(() => db.query(`SELECT public.article_text_names_a_supplier('Tala Studio')`)), 'signed out: not at all');
});

test('10 · an Anonymous post whose poll names a supplier is held and files the one report', async () => {
  const addPoll = (uid: string, chapterId: string, question: string | null, choices: string[]) => async () => {
    await asUser(uid);
    await db.query(`INSERT INTO public.article_polls (chapter_id, question, choices) VALUES ($1, $2, $3)`, [chapterId, question, choices]);
  };
  const isHeld = async (chapterId: string) =>
    (await db.query<{ h: boolean }>(`SELECT held_at IS NOT NULL AS h FROM public.creator_chapters WHERE chapter_id = $1`, [chapterId])).rows[0]!.h;

  const asked = await post(writer, 'Quick poll for photographers', 'Help us pick.', true);
  assert.equal(asked.held, false, 'its words name nobody');
  assert.equal(await refusal(addPoll(writer, asked.chapter_id, 'Is Tala Studio a scam?', ['Yes', 'No'])), null);
  assert.equal(await isHeld(asked.chapter_id), true, 'the poll question names a supplier: held, like its title would be');
  assert.deepEqual((await reportsFor(asked.public_id)).map((r) => [r.reason, r.status]), [['names_a_supplier', 'open']], 'one report on the desk');
  await asAnon();
  assert.equal((await db.query<{ o: boolean }>(`SELECT public.article_is_open($1) AS o`, [asked.chapter_id])).rows[0]!.o, false, 'no reader sees it');
  await asOwner();

  const byChoice = await post(writer, 'Which one for the debut?', 'Two good ones.', true);
  assert.equal(await refusal(addPoll(writer, byChoice.chapter_id, null, ['Tala Studio', 'Someone else'])), null);
  assert.equal(await isHeld(byChoice.chapter_id), true, 'a choice that names a supplier holds it too');

  const plain = await post(writer, 'Garden or hall?', 'Rainy season.', true);
  assert.equal(await refusal(addPoll(writer, plain.chapter_id, 'Garden or hall?', ['Garden', 'Hall'])), null);
  assert.equal(await isHeld(plain.chapter_id), false, 'a poll that names nobody holds nothing');

  const named = await post(writer, 'Named poll', 'Under my name.', false);
  assert.equal(await refusal(addPoll(writer, named.chapter_id, 'Was Tala Studio on time?', ['Yes', 'No'])), null);
  assert.equal(await isHeld(named.chapter_id), false, 'a named post is never held: the name stands behind it');
});
