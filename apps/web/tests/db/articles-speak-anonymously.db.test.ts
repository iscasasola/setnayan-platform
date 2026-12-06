/**
 * 🕶 ARTICLES · STAGE 1 · HONEST ANONYMOUS COMMENTS — asserted against the DATABASE, through real sessions
 * (migration 20271378851984; owner 2026-12-05 "honest and true", drawing "Articles like Reddit").
 *
 * The browser writes these tables directly (PostgREST + a public key), so each rule is proven at the policy and the
 * trigger, never at the screen:
 *   1. A shop speaks as the shop: an account tied to a shop cannot be anonymous, whatever it sends; and the pair is
 *      impossible even for a privileged writer (CHECK).
 *   2. Anonymous to readers: an anonymous post or reply is NOT readable through the public policies (its user_id
 *      would let anyone follow a person between posts), but its writer reads it, and people can reply to it.
 *   3. An anonymous comment that names a supplier (its name or its setnayan.com link) is held: unreadable by anyone
 *      but the writer, and ONE open report lands on the desk with reason 'names_a_supplier' and no reporter. The
 *      same words under a posting name are not held.
 *   4. The writer cannot release a hold, but can "Show it now with my posting name": the hold clears and its report
 *      closes. Once shown under a name, a row never goes back behind the mask.
 *   5. The rate limit: while the owner has not set it, a signed-in post and reply are REFUSED
 *      (articles_rate_limit_unset); once set, the next one over the limit says articles_slow_down.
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

let person = '';
let other = '';
let supplier = '';
let shop = '';

async function post(uid: string, title: string, body: string, anonymous: boolean) {
  await asUser(uid);
  const r = await db.query<{ chapter_id: string; public_id: string; is_anonymous: boolean; held_at: string | null; held_vendor_id: string | null; posted_as_vendor_id: string | null }>(
    `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, is_anonymous)
     VALUES ($1, $2, 'lifestyle', $3, 'published', now() - interval '1 minute', $4)
     RETURNING chapter_id, public_id, is_anonymous, held_at, held_vendor_id, posted_as_vendor_id`,
    [uid, title, body, anonymous],
  );
  return r.rows[0]!;
}
async function reply(uid: string, chapterId: string, body: string, anonymous: boolean) {
  await asUser(uid);
  const r = await db.query<{ reply_id: string; is_anonymous: boolean; held_at: string | null; held_vendor_id: string | null; posted_as_vendor_id: string | null }>(
    `INSERT INTO public.creator_chapter_replies (chapter_id, user_id, body, is_anonymous)
     VALUES ($1, $2, $3, $4)
     RETURNING reply_id, is_anonymous, held_at, held_vendor_id, posted_as_vendor_id`,
    [chapterId, uid, body, anonymous],
  );
  return r.rows[0]!;
}
async function heldReports(targetId: string): Promise<{ status: string; reporter_user_id: string | null }[]> {
  await asOwner();
  return (await db.query<{ status: string; reporter_user_id: string | null }>(
    `SELECT status, reporter_user_id FROM public.user_reports WHERE target_id = $1 AND reason = 'names_a_supplier'`,
    [targetId],
  )).rows;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  person = await signUp('maria@test.local', 'customer');
  other = await signUp('trisha@test.local', 'customer');
  supplier = await signUp('lutong@test.local', 'vendor');
  await asOwner();
  shop = (await db.query<{ v: string }>(`SELECT vendor_profile_id AS v FROM public.vendor_profiles WHERE user_id = $1`, [supplier])).rows[0]!.v;
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Lutong Bahay Catering', business_slug = 'lutong-bahay-catering'
      WHERE vendor_profile_id = $1`,
    [shop],
  );
  await db.query(`UPDATE public.users SET posting_name = 'maria.plans' WHERE user_id = $1`, [person]);
});

after(async () => {
  await db?.close();
});

test('1 · a shop speaks as the shop: no Anonymous, whatever the browser sends', async () => {
  const p = await post(supplier, 'Our December menu', 'Tasting dates are open.', true);
  assert.equal(p.posted_as_vendor_id, shop);
  assert.equal(p.is_anonymous, false, 'a shop post asked as anonymous lands under the shop');
  const open = await post(person, 'Garden or church in Tagaytay?', 'Half our guests are seniors.', false);
  const r = await reply(supplier, open.chapter_id, 'Happy to help.', true);
  assert.equal(r.posted_as_vendor_id, shop);
  assert.equal(r.is_anonymous, false, 'a shop reply asked as anonymous lands under the shop');

  await asOwner();
  await assert.rejects(
    db.query(`UPDATE public.creator_chapter_replies SET is_anonymous = TRUE WHERE reply_id = $1`, [r.reply_id]),
    /a_shop_is_never_anonymous/,
    'even a privileged writer cannot make a shop anonymous',
  );
});

test('2 · anonymous to readers: no public read returns the row (or its account); the writer reads it; people reply', async () => {
  const p = await post(other, 'Is a weekday wedding worth it?', 'Thinking of a Tuesday.', true);
  assert.equal(p.is_anonymous, true);
  assert.equal(p.held_at, null);

  await asAnon();
  assert.equal((await db.query(`SELECT user_id FROM public.creator_chapters WHERE chapter_id = $1`, [p.chapter_id])).rows.length, 0,
    'anon cannot read an anonymous post (its user_id would follow the person)');
  await asUser(person);
  assert.equal((await db.query(`SELECT user_id FROM public.creator_chapters WHERE chapter_id = $1`, [p.chapter_id])).rows.length, 0,
    'nor can another signed-in person');
  await asUser(other);
  assert.equal((await db.query(`SELECT 1 FROM public.creator_chapters WHERE chapter_id = $1`, [p.chapter_id])).rows.length, 1,
    'the writer reads their own');

  const r = await reply(person, p.chapter_id, 'We did a Tuesday. Cheaper and calmer.', true);
  assert.equal(r.is_anonymous, true, 'replying to an anonymous post works');
  await asAnon();
  assert.equal((await db.query(`SELECT 1 FROM public.creator_chapter_replies WHERE reply_id = $1`, [r.reply_id])).rows.length, 0,
    'an anonymous reply is not publicly readable either');
  const named = await reply(other, p.chapter_id, 'Thank you!', false);
  await asAnon();
  assert.equal((await db.query(`SELECT 1 FROM public.creator_chapter_replies WHERE reply_id = $1`, [named.reply_id])).rows.length, 1,
    'a named reply on an anonymous post stays public');
});

test('3 · an anonymous comment that names a supplier is held, and reaches the desk once', async () => {
  const open = await post(person, 'Caterers for 150?', 'Who did you book?', false);
  const byName = await reply(other, open.chapter_id, 'Okay naman ang Lutong Bahay Catering, pero kulang ang serving.', true);
  assert.ok(byName.held_at, 'the shop name holds it');
  assert.equal(byName.held_vendor_id, shop);
  const byLink = await reply(other, open.chapter_id, 'See https://setnayan.com/lutong-bahay-catering for the menu.', true);
  assert.ok(byLink.held_at, 'the setnayan.com link holds it');
  const notIt = await reply(other, open.chapter_id, 'Lutong bahay is what we wanted, homestyle.', true);
  assert.equal(notIt.held_at, null, 'part of a name is not the name');
  const underName = await reply(person, open.chapter_id, 'We booked Lutong Bahay Catering too.', false);
  assert.equal(underName.held_at, null, 'under a posting name the same words are not held');

  await asAnon();
  assert.equal((await db.query(`SELECT 1 FROM public.creator_chapter_replies WHERE reply_id = $1`, [byName.reply_id])).rows.length, 0);
  await asUser(other);
  assert.equal((await db.query(`SELECT 1 FROM public.creator_chapter_replies WHERE reply_id = $1`, [byName.reply_id])).rows.length, 1,
    'the writer sees their held reply');

  const reports = await heldReports(byName.reply_id);
  assert.equal(reports.length, 1, 'one report on the desk');
  assert.equal(reports[0]!.status, 'open');
  assert.equal(reports[0]!.reporter_user_id, null, 'Setnayan filed it, nobody reported it');

  const heldPost = await post(other, 'Tala Studio or Lutong Bahay Catering?', 'Comparing.', true);
  assert.ok(heldPost.held_at, 'an anonymous POST that names a supplier is held too');
  assert.equal((await heldReports(heldPost.public_id)).length, 1);
  await asOwner();
  assert.equal(
    (await db.query<{ ok: boolean }>(`SELECT public.article_is_open($1) AS ok`, [heldPost.chapter_id])).rows[0]!.ok,
    false,
    'nobody can reply to a held post',
  );
});

test('4 · the writer cannot release a hold, but can show it with their posting name; no way back behind the mask', async () => {
  const open = await post(person, 'Venues in Batangas?', 'Beach or garden.', false);
  const r = await reply(other, open.chapter_id, 'Iwasan ang Lutong Bahay Catering.', true);
  assert.ok(r.held_at);

  await asUser(other);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Iwasan ang Lutong Bahay Catering!' WHERE reply_id = $1`, [r.reply_id]);
  await asOwner();
  assert.ok((await db.query<{ held_at: string | null }>(`SELECT held_at FROM public.creator_chapter_replies WHERE reply_id = $1`, [r.reply_id])).rows[0]!.held_at,
    'an edit does not release it');

  await asUser(other);
  await db.query(`UPDATE public.creator_chapter_replies SET is_anonymous = FALSE WHERE reply_id = $1`, [r.reply_id]);
  await asOwner();
  const shown = (await db.query<{ held_at: string | null; is_anonymous: boolean }>(
    `SELECT held_at, is_anonymous FROM public.creator_chapter_replies WHERE reply_id = $1`, [r.reply_id])).rows[0]!;
  assert.equal(shown.is_anonymous, false);
  assert.equal(shown.held_at, null, 'shown with a name: nothing to hold');
  assert.equal((await heldReports(r.reply_id))[0]!.status, 'dismissed', 'its report closes');

  await asUser(other);
  await db.query(`UPDATE public.creator_chapter_replies SET is_anonymous = TRUE WHERE reply_id = $1`, [r.reply_id]);
  await asOwner();
  assert.equal((await db.query<{ a: boolean }>(`SELECT is_anonymous AS a FROM public.creator_chapter_replies WHERE reply_id = $1`, [r.reply_id])).rows[0]!.a,
    false, 'a row read under a name never goes back behind the mask');

  // A released anonymous reply that is edited to name a shop is held again.
  const fresh = await reply(other, open.chapter_id, 'Ang ganda ng venue.', true);
  await asUser(other);
  await db.query(`UPDATE public.creator_chapter_replies SET body = 'Ang ganda, pero ang Lutong Bahay Catering...' WHERE reply_id = $1`, [fresh.reply_id]);
  await asOwner();
  assert.ok((await db.query<{ held_at: string | null }>(`SELECT held_at FROM public.creator_chapter_replies WHERE reply_id = $1`, [fresh.reply_id])).rows[0]!.held_at,
    'an edit cannot slip a supplier name in');
});

test('5 · the rate limit is the owner’s: refused while unset, slow down over it', async () => {
  const fresh = await createReplayedDb({ articleRateAsMigrated: true });
  const saved = db;
  db = fresh.db;
  try {
    const u = await signUp('fast@test.local', 'customer');
    await asOwner();
    await db.query(`UPDATE public.users SET posting_name = 'fast.one' WHERE user_id = $1`, [u]);
    const unset = (await db.query<{ l: number | null; w: number | null }>(
      `SELECT article_write_limit AS l, article_write_window_minutes AS w FROM public.platform_settings WHERE id = 1`)).rows[0]!;
    assert.deepEqual(unset, { l: null, w: null }, 'the migrations leave the numbers to the owner');
    await assert.rejects(post(u, 'First post', 'Hello.', false), /articles_rate_limit_unset/, 'unset → refused, never unlimited');

    await asOwner();
    await db.query(`UPDATE public.platform_settings SET article_write_limit = 2, article_write_window_minutes = 60 WHERE id = 1`);
    const p = await post(u, 'First post', 'Hello.', false);
    await reply(u, p.chapter_id, 'Adding a detail.', true);
    await assert.rejects(reply(u, p.chapter_id, 'And another.', true), /articles_slow_down/, 'over the limit → slow down');
    await assert.rejects(post(u, 'Second post', 'Again.', false), /articles_slow_down/, 'posts and replies share one budget');

    // The gate answers only about the caller: asking about another account is refused, so it is no activity probe.
    const other = await signUp('watcher@test.local', 'customer');
    await asUser(other);
    await assert.rejects(db.query(`SELECT public.article_write_gate($1)`, [u]), /articles_rate_gate_self_only/,
      'a signed-in person cannot ask whether someone else posted lately');

    // The Journal import (privileged) is never limited.
    await asOwner();
    await db.query(
      `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at) VALUES ($1, 'Imported', 'lifestyle', 'x', 'published', now())`,
      [u],
    );
  } finally {
    await db.close();
    db = saved;
  }
});
