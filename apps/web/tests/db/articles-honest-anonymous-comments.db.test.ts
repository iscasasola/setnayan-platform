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
 *   5. The rate limit: NULL settings refuse every post and reply (fail closed); over the owner's number refuses
 *      with `articles_slow_down`; a draft is not a post; Setnayan's own writers are not limited. Asked about another account, the check answers nothing.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
}
async function asUser(uid: string): Promise<void> {
  await asOwner();
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
}
async function asAnon(): Promise<void> {
  await asOwner();
  await db.query(`SELECT set_config('request.jwt.claim.role', 'anon', false)`);
  await db.exec(`SET ROLE anon`);
}
async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
  await asOwner();
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
    [email, accountType],
  );
  return r.rows[0]!.id;
}
/** The database's own refusal text, or null when the statement went through. */
async function refusal(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (e) {
    return (e as Error).message;
  } finally {
    await asOwner();
  }
}

type Post = { chapter_id: string; public_id: string; held: boolean };
async function post(uid: string, title: string, body: string, anonymous: boolean, status = 'published'): Promise<Post> {
  await asUser(uid);
  const r = await db.query<Post>(
    `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, posted_anonymously)
     VALUES ($1, $2, 'wedding', $3, $4, now() - interval '1 minute', $5)
     RETURNING chapter_id, public_id, held_at IS NOT NULL AS held`,
    [uid, title, body, status, anonymous],
  );
  await asOwner();
  return r.rows[0]!;
}
type Reply = { reply_id: string; held: boolean };
async function reply(uid: string, chapterId: string, body: string, anonymous: boolean): Promise<Reply> {
  await asUser(uid);
  const r = await db.query<Reply>(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, posted_anonymously)
     VALUES ($1, $2, $3, $4) RETURNING reply_id, held_at IS NOT NULL AS held`,
    [chapterId, uid, body, anonymous],
  );
  await asOwner();
  return r.rows[0]!;
}
async function visible(table: 'creator_chapters' | 'creator_chapter_replies', idCol: string, id: string): Promise<boolean> {
  const r = await db.query(`SELECT 1 FROM public.${table} WHERE ${idCol} = $1`, [id]);
  return r.rows.length === 1;
}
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

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec(`SET TIME ZONE 'UTC'`);
  writer = await signUp('writer@test.local', 'customer');
  other = await signUp('other@test.local', 'customer');
  supplier = await signUp('shop@test.local', 'vendor');
  await asOwner();
  await db.query(`UPDATE public.vendor_profiles SET business_name = 'Tala Studio', business_slug = 'tala-studio' WHERE user_id = $1`, [supplier]);
  await db.query(`UPDATE public.users SET posting_name = 'maria.plans', public_profile_enabled = TRUE WHERE user_id = $1`, [writer]);
  await db.query(`UPDATE public.users SET posting_name = 'other.one' WHERE user_id = $1`, [other]);
  thread = await post(other, 'Garden or church in Tagaytay for 150 guests?', 'Half our guests are seniors.', false);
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
  const byName = await reply(writer, thread.chapter_id, 'Okay naman ang tala studio, pero late sila.', true);
  assert.equal(byName.held, true, 'naming the shop (any case) holds it');
  const byLink = await reply(writer, thread.chapter_id, 'See setnayan.com/tala-studio before you book.', true);
  assert.equal(byLink.held, true, 'its setnayan.com link holds it');
  const otherLink = await reply(writer, thread.chapter_id, 'Try setnayan.com/tala-studios-manila instead.', true);
  assert.equal(otherLink.held, false, 'a different address that only starts the same is not that shop');
  const named = await reply(other, thread.chapter_id, 'Tala Studio was on time for us.', false);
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
  const held = await reply(writer, thread.chapter_id, 'Tala Studio forgot our album.', true);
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

  const named = await reply(writer, thread.chapter_id, 'Named words stay named.', false);
  await asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET posted_anonymously = TRUE WHERE reply_id = $1`, [named.reply_id]);
  await asOwner();
  const back = (await db.query<{ a: boolean }>(`SELECT posted_anonymously AS a FROM public.creator_chapter_replies WHERE reply_id = $1`, [named.reply_id])).rows[0]!;
  assert.equal(back.a, false, 'named never becomes anonymous: readers already saw the name');

  const quiet = await reply(writer, thread.chapter_id, 'Nothing to hold here.', true);
  await asUser(writer);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Actually it was Tala Studio.' WHERE reply_id = $1`, [quiet.reply_id]);
  await asOwner();
  const edited = (await db.query<{ h: boolean }>(`SELECT held_at IS NOT NULL AS h FROM public.creator_chapter_replies WHERE reply_id = $1`, [quiet.reply_id])).rows[0]!;
  assert.equal(edited.h, true, 'an edit that names a supplier is held like a new comment');
});

test('5 · the rate limit fails closed while unset, refuses over the owner’s number, and leaves drafts and Setnayan alone', async () => {
  const person = await signUp('quick@test.local', 'customer');
  await asOwner();
  await db.query(`UPDATE public.users SET posting_name = 'quick.one' WHERE user_id = $1`, [person]);

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = NULL, articles_replies_per_window = NULL, articles_limit_window_minutes = NULL WHERE id = 1`);
  assert.match((await refusal(() => post(person, 'First', 'Hello.', false))) ?? '', /articles_limit_not_set/, 'not set → refused, never unlimited');
  assert.match((await refusal(() => reply(person, thread.chapter_id, 'Hi.', false))) ?? '', /articles_limit_not_set/);
  const draft = await post(person, 'A draft', 'Not public yet.', false, 'draft');
  assert.ok(draft.chapter_id, 'a draft is not a public post');

  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 2, articles_replies_per_window = 3, articles_limit_window_minutes = 60 WHERE id = 1`);
  await post(person, 'One', 'a', false);
  await post(person, 'Two', 'b', false);
  assert.match((await refusal(() => post(person, 'Three', 'c', false))) ?? '', /articles_slow_down/);
  await reply(person, thread.chapter_id, '1', false);
  await reply(person, thread.chapter_id, '2', true);
  await reply(person, thread.chapter_id, '3', false);
  assert.match((await refusal(() => reply(person, thread.chapter_id, '4', false))) ?? '', /articles_slow_down/, 'anonymous replies count too');

  // Only ever the caller's own count: another account asking about `person` (now over the limit) learns nothing.
  const nosy = await signUp('nosy@test.local', 'customer');
  await asUser(nosy);
  const other = (await db.query<{ a: string }>(`SELECT public.article_rate_limit_check($1, 'reply') AS a`, [person])).rows[0]!;
  assert.equal(other.a, 'ok', 'a signed-in account cannot learn whether another account posted recently');
  await asUser(person);
  const own = (await db.query<{ a: string }>(`SELECT public.article_rate_limit_check($1, 'reply') AS a`, [person])).rows[0]!;
  assert.equal(own.a, 'slow_down', 'its own count still answers');

  // Setnayan's own writers (service role, imports, a moderator's fix) are never limited.
  await asOwner();
  await db.query(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body) VALUES ($1, $2, 'From Setnayan')`,
    [thread.chapter_id, person],
  );
  await db.query(`UPDATE public.platform_settings SET articles_posts_per_window = 1000, articles_replies_per_window = 1000, articles_limit_window_minutes = 60 WHERE id = 1`);
});

test('6 · as migrated, the three limits are NULL: no number is typed in the migration', async () => {
  const fresh = await createReplayedDb({ articleLimitsAsMigrated: true });
  try {
    const row = (await fresh.db.query<Record<string, number | null>>(
      `SELECT articles_posts_per_window AS p, articles_replies_per_window AS r, articles_limit_window_minutes AS w
         FROM public.platform_settings WHERE id = 1`)).rows[0]!;
    assert.deepEqual(row, { p: null, r: null, w: null });
  } finally {
    await fresh.db.close();
  }
});
