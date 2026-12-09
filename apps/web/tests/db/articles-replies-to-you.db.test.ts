/**
 * 🔔 ARTICLES · STAGE 4 — REPLIES TO YOU, asserted against the DATABASE through real sessions
 * (migrations 20271382187779 + 20271382571649; drawing: Setnayan-specs PR #74, screen 14, owner "approve all").
 *
 *   1. A shown reply rings the post's writer, and the answered reply's writer, once each — never the replier.
 *      An anonymous replier stays "Anonymous" in the bell.
 *   2. A held reply rings nobody until its hold lifts; then it rings once.
 *   3. "Email me too" is a person's own switch, and the email is asked for at most once per post in 24 hours.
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

type Bell = { user_id: string; title: string; body: string; related_url: string };
async function bells(uid: string): Promise<Bell[]> {
  await s.asOwner();
  return (
    await db.query<Bell>(
      `SELECT user_id, title, body, related_url FROM public.notifications WHERE user_id = $1 AND type = 'article_reply' ORDER BY created_at, title`,
      [uid],
    )
  ).rows;
}
async function emailCalls(): Promise<number> {
  await s.asOwner();
  const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM net._http_calls WHERE body->>'kind' = 'article_reply'`);
  return r.rows[0]!.n;
}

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
  await db.query(`INSERT INTO vault.secrets (name, secret) VALUES ('notify_webhook_secret', 'test-secret')`);
  thread = await s.post(maria, 'First look: sulit ba?', 'Our first look photos.', false);
});

after(async () => {
  await db?.close();
});

test('1 · a shown reply rings the post’s writer and the answered writer, once each, never the replier', async () => {
  const r1 = await s.reply(bea, thread.chapter_id, 'Ang ganda!', false);
  let m = await bells(maria);
  assert.equal(m.length, 1, 'the post’s writer hears of the reply');
  assert.equal(m[0]!.title, 'ninang.bea replied to your post');
  assert.equal(m[0]!.body, '“First look: sulit ba?”');
  assert.match(m[0]!.related_url, new RegExp(`^/articles/[a-z0-9-]+#reply-${r1.reply_id}$`), 'the row opens the reply');
  assert.equal((await bells(bea)).length, 0, 'the replier is never told of their own reply');

  // Jose answers Bea anonymously: Bea hears "your reply", Maria "your post", and neither learns who.
  await s.reply(jose, thread.chapter_id, 'Saan kayo nag-shoot?', true, r1.reply_id);
  const b = await bells(bea);
  assert.deepEqual(b.map((n) => n.title), ['Anonymous replied to your reply']);
  m = await bells(maria);
  assert.deepEqual(m.map((n) => n.title), ['ninang.bea replied to your post', 'Anonymous replied to your post']);

  // Maria answering on her own post tells Bea once — and Maria not at all.
  await s.reply(maria, thread.chapter_id, 'Salamat!', false, r1.reply_id);
  assert.equal((await bells(maria)).length, 2, 'the writer is not told of their own answer');
  assert.deepEqual((await bells(bea)).map((n) => n.title), ['Anonymous replied to your reply', 'maria.plans replied to your reply']);

  // A shop speaks as the shop.
  await s.asUser(shop);
  await db.query(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, posted_anonymously, posted_as_vendor_id)
     SELECT $1, $2, 'Salamat sa tiwala!', FALSE, vendor_profile_id FROM public.vendor_profiles WHERE user_id = $2`,
    [thread.chapter_id, shop],
  );
  assert.equal((await bells(maria)).at(-1)!.title, 'Tala Studio replied to your post', 'a shop is named as the shop');
});

test('2 · a held reply rings nobody until its hold lifts, then once', async () => {
  const before = (await bells(maria)).length;
  const held = await s.reply(jose, thread.chapter_id, 'Okay naman ang Tala Studio, pero late sila.', true);
  assert.equal(held.held, true, 'an anonymous reply naming a supplier is held');
  assert.equal((await bells(maria)).length, before, 'nobody is told of a reply nobody can see');

  // "Show it now with my posting name" — Jose picks a name and shows it under it.
  await s.asOwner();
  await db.query(`UPDATE public.users SET posting_name = 'jose.and.maria' WHERE user_id = $1`, [jose]);
  await s.asUser(jose);
  await db.query(`UPDATE public.creator_chapter_replies SET posted_anonymously = FALSE WHERE reply_id = $1`, [held.reply_id]);
  const after = await bells(maria);
  assert.equal(after.length, before + 1, 'the hold lifting rings once');
  assert.equal(after.at(-1)!.title, 'jose.and.maria replied to your post');

  await s.asUser(jose);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Okay naman ang Tala Studio.' WHERE reply_id = $1`, [held.reply_id]);
  assert.equal((await bells(maria)).length, before + 1, 'an edit never rings again');
});

test('3 · "Email me too" is a person’s own, and emails at most once per post a day', async () => {
  assert.equal(await emailCalls(), 0, 'nobody switched it on, so no email was asked for');

  await s.asUser(maria);
  await db.query(`INSERT INTO public.article_reply_email_optins (user_id) VALUES ($1)`, [maria]);
  assert.ok(
    await s.refusal(async () => {
      await s.asUser(jose);
      await db.query(`INSERT INTO public.article_reply_email_optins (user_id) VALUES ($1)`, [bea]);
    }),
    'nobody switches it on for someone else',
  );
  await s.asUser(jose);
  assert.equal((await db.query(`SELECT 1 FROM public.article_reply_email_optins`)).rows.length, 0, 'a person reads only their own switch');

  // Maria's post already rang today, so the next reply stays in the bell only.
  await s.reply(bea, thread.chapter_id, 'Isa pa!', false);
  assert.equal(await emailCalls(), 0, 'the post already rang in the last 24 hours');

  // A new post's first reply emails once; the second does not.
  const fresh = await s.post(maria, 'Garden or church?', 'Half our guests are seniors.', false);
  await s.reply(bea, fresh.chapter_id, 'Garden!', false);
  assert.equal(await emailCalls(), 1, 'the first reply of the day asks for the email');
  await s.reply(jose, fresh.chapter_id, 'Church!', false);
  assert.equal(await emailCalls(), 1, 'at most one email per post a day');

  await s.asOwner();
  const call = (await db.query<{ url: string; secret: string; id: string }>(
    `SELECT url, headers->>'x-webhook-secret' AS secret, body->>'notification_id' AS id FROM net._http_calls WHERE body->>'kind' = 'article_reply'`,
  )).rows[0]!;
  assert.equal(call.secret, 'test-secret');
  assert.match(call.url, /\/api\/notify$/);
  const owner = (await db.query<{ user_id: string }>(`SELECT user_id FROM public.notifications WHERE notification_id = $1`, [call.id])).rows[0]!;
  assert.equal(owner.user_id, maria, 'the call names the bell row it emails');

  await s.asUser(maria);
  const off = await db.query(`DELETE FROM public.article_reply_email_optins`);
  assert.equal(off.affectedRows, 1, 'a person switches it off for themselves');
  await s.asAnon();
  assert.ok(await s.refusal(() => db.query(`SELECT * FROM public.article_reply_email_optins`)), 'anon reads nothing');
  await s.asOwner();
});
