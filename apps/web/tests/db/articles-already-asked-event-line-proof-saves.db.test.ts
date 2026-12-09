/**
 * ✅ ARTICLES · STAGE 5b — "ALREADY ASKED?", THE EVENT LINE, PROOF MARKS, THE SHORT VERSION'S STORE AND SAVE TO MY
 * EVENT, asserted against the DATABASE through real sessions (migration 20271383194147; drawing: Setnayan-specs
 * PR #74, screens 25 · 28 · 29 · 32 · 33 · 35 · 36).
 *
 *   1. "Already asked?" finds open posts by their title's words, up to three, and never a held or a removed one.
 *   2. The event line is stamped from the writer's OWN event — a typed part takes the event's true value, a left-out
 *      part stays empty, a shop gets none, an Anonymous post gets none — and it never changes after posting.
 *   3. Proof marks: none until the person switches them on; "hosted" from an event that has passed; "booked" only on a
 *      comment that names a supplier booked for it; never on an Anonymous post or reply (it could unmask the writer to
 *      that supplier). The browser cannot ask for anyone's marks.
 *   4. The short version is the server's alone: no browser reads or writes it. A failed try is a row with no lines.
 *   5. A saved task carries only an /articles/ way back.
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
let shopUser = '';
let shop = '';
let pastEvent = '';

const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<{ v: T }>(sql, params)).rows[0]!.v;

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  maria = await s.signUp('maria@test.local', 'customer');
  jose = await s.signUp('jose@test.local', 'customer');
  shopUser = await s.signUp('shop@test.local', 'vendor');
  await s.asOwner();
  shop = await one<string>(`SELECT vendor_profile_id AS v FROM public.vendor_profiles WHERE user_id = $1`, [shopUser]);
  // A live shop (only a live shop is ever "named", 20271379713767 § 3).
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Lutong Bahay Catering', business_slug = 'lutong-bahay',
            public_visibility = 'verified', verification_state = 'verified', last_verified_at = now()
      WHERE vendor_profile_id = $1`,
    [shop],
  );
  // Maria hosts a wedding next March (about 150 guests, CALABARZON) and hosted a debut last year, catered by the shop.
  const next = await one<string>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, event_date, estimated_pax, region)
     VALUES ('Maria & Paolo', 'wedding', 'catholic', (date_trunc('year', current_date) + interval '1 year 2 months 13 days')::date, 142, 'IV-A')
     RETURNING event_id AS v`,
  );
  pastEvent = await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Bea at 18', 'debut', current_date - 200) RETURNING event_id AS v`,
  );
  for (const e of [next, pastEvent]) {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [e, maria]);
  }
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'catering', 'Lutong Bahay Catering', 'complete', $2)`,
    [pastEvent, shop],
  );
});

after(async () => {
  await db?.close();
});

test('1 · "Already asked?" finds open posts by their words, up to three', async () => {
  await s.post(jose, 'Garden or church in Tagaytay for 150 guests?', 'Seniors.', true);
  await s.post(jose, 'Tagaytay garden reception rain plan', 'Ulan.', true);
  const held = await s.post(jose, 'Tagaytay garden: Lutong Bahay Catering sulit?', 'Held for naming a shop.', true);
  assert.equal(held.held, true);
  await s.post(jose, 'First look: sulit ba?', 'Photos.', true);

  await s.asUser(maria);
  const found = (await db.query<{ title: string; replies: number }>(
    `SELECT title, replies FROM public.article_similar_posts('Garden wedding sa Tagaytay, sulit ba?')`,
  )).rows;
  await s.asOwner();
  assert.deepEqual(found.map((r) => r.title).sort(), ['Garden or church in Tagaytay for 150 guests?', 'Tagaytay garden reception rain plan']);
  assert.ok(found.every((r) => r.replies === 0));

  await s.asUser(maria);
  const none = (await db.query(`SELECT * FROM public.article_similar_posts('ok ba?')`)).rows;
  await s.asOwner();
  assert.equal(none.length, 0, 'a title with no real words suggests nothing');
  await s.asAnon();
  assert.ok(await s.refusal(() => db.query(`SELECT * FROM public.article_similar_posts('Tagaytay garden')`)), 'signed out asks nothing');
});

test('2 · the event line is the writer’s own event, never typed, and fixed at posting', async () => {
  const line = async (
    uid: string,
    parts: { type: string; pax: number | null; region: string | null; month: number | null },
    anonymous = false,
  ) => {
    await s.asUser(uid);
    const r = await db.query<{ t: string | null; p: number | null; r: string | null; m: number | null; id: string }>(
      `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, posted_anonymously,
         event_line_type, event_line_pax, event_line_region, event_line_month)
       VALUES ($1, 'Line', 'wedding', 'x', 'published', now(), $6, $2, $3, $4, $5)
       RETURNING event_line_type AS t, event_line_pax AS p, event_line_region AS r, event_line_month AS m, chapter_id AS id`,
      [uid, parts.type, parts.pax, parts.region, parts.month, anonymous],
    );
    await s.asOwner();
    return r.rows[0]!;
  };
  // Typed lies are replaced by the event's truth; a left-out part stays out.
  const mine = await line(maria, { type: 'corporate', pax: 9999, region: 'NCR', month: null });
  assert.deepEqual([mine.t, mine.p, mine.r, mine.m], ['wedding', 150, 'IV-A', null]);
  // 🕶 An Anonymous post never carries one: "Wedding · about 150 guests · IV-A" could tell a supplier who wrote it.
  const hidden = await line(maria, { type: 'wedding', pax: 150, region: 'IV-A', month: 3 }, true);
  assert.deepEqual([hidden.t, hidden.p, hidden.r, hidden.m], [null, null, null, null], 'no event line on an Anonymous post');
  // Someone with no event of their own gets no line at all.
  const theirs = await line(jose, { type: 'wedding', pax: 150, region: 'IV-A', month: 3 });
  assert.deepEqual([theirs.t, theirs.p, theirs.r, theirs.m], [null, null, null, null]);
  // A shop never carries a line.
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [pastEvent, shopUser]);
  await s.asUser(shopUser);
  const shopLine = await one<string | null>(
    `INSERT INTO public.creator_chapters (user_id, title, kind, body, status, published_at, event_line_type)
     VALUES ($1, 'Shop', 'wedding', 'x', 'published', now(), 'debut') RETURNING event_line_type AS v`,
    [shopUser],
  );
  await s.asOwner();
  assert.equal(shopLine, null);
  // Fixed at posting.
  await s.asUser(maria);
  await db.query(`UPDATE public.creator_chapters SET event_line_type = NULL, event_line_pax = 10 WHERE chapter_id = $1`, [mine.id]);
  await s.asOwner();
  const still = (await db.query<{ t: string; p: number }>(`SELECT event_line_type AS t, event_line_pax AS p FROM public.creator_chapters WHERE chapter_id = $1`, [mine.id])).rows[0]!;
  assert.deepEqual([still.t, still.p], ['wedding', 150]);
  // The Write sheet asks only for the asker's own line.
  await s.asUser(maria);
  const offered = (await db.query<{ event_type: string }>(`SELECT event_type FROM public.article_my_event_line()`)).rows;
  await s.asOwner();
  assert.deepEqual(offered.map((r) => r.event_type), ['wedding']);
  assert.ok(await s.refusal(async () => {
    await s.asUser(jose);
    await db.query(`SELECT * FROM public.article_my_event($1)`, [maria]);
  }), 'nobody reads another person’s event line');
});

test('3 · proof marks: off by default, hosted from a past event, booked only where the supplier is named', async () => {
  const thread = await s.post(jose, 'Caterer for a debut?', 'Sino ang maganda?', true);
  const plain = await s.reply(maria, thread.chapter_id, 'Book early.', false);
  // The owner's comment rule (6 Dec 2026): maria comments again once someone else has answered her first comment.
  const answer = await s.reply(jose, thread.chapter_id, 'Gaano kaaga?', false, plain.reply_id);
  const named = await s.reply(maria, thread.chapter_id, 'Lutong Bahay Catering. Sakto ang serving.', false);
  // The same words, Anonymous: a "Booked this supplier" mark here would tell the caterer who wrote it.
  const masked = await s.reply(maria, thread.chapter_id, 'Lutong Bahay Catering, sakto talaga.', true, answer.reply_id);
  const hiddenPost = await s.post(maria, 'Anonymous: caterer regrets', 'Hindi ko na uulitin.', true);
  const marks = async () =>
    (await db.query<{ reply_id: string | null; mark: string; event_type: string }>(
      `SELECT reply_id, mark, event_type FROM public.article_proof_marks($1)`,
      [thread.chapter_id],
    )).rows;
  assert.deepEqual(await marks(), [], 'no mark until the person switches it on');

  await s.asUser(maria);
  await db.query(`UPDATE public.users SET article_proof_marks = TRUE WHERE user_id = $1`, [maria]);
  await s.asOwner();
  const got = await marks();
  const by = new Map(got.map((m) => [m.reply_id, m]));
  assert.equal(by.get(named.reply_id)?.mark, 'booked', 'naming the supplier she booked earns "Booked this supplier · completed"');
  assert.equal(by.get(plain.reply_id)?.mark, 'hosted');
  assert.equal(by.get(plain.reply_id)?.event_type, 'debut', 'the event that has passed, not the one ahead');
  assert.equal(got.length, 2, 'jose hosted nothing: no mark on his post');
  assert.equal(by.has(masked.reply_id), false, 'no mark at all on her Anonymous reply, though the switch is on');
  const onHidden = (await db.query(`SELECT * FROM public.article_proof_marks($1)`, [hiddenPost.chapter_id])).rows;
  assert.deepEqual(onHidden, [], 'nor on her Anonymous post');

  for (const who of [maria, jose]) {
    assert.ok(await s.refusal(async () => {
      await s.asUser(who);
      await db.query(`SELECT * FROM public.article_proof_marks($1)`, [thread.chapter_id]);
    }), 'the browser cannot ask for marks');
  }
  await s.asUser(jose);
  await db.query(`UPDATE public.users SET article_proof_marks = TRUE WHERE user_id = $1`, [maria]).catch(() => undefined);
  await s.asOwner();
});

test('4 · the short version is the server’s alone', async () => {
  const thread = await s.post(jose, 'Short version home', 'x', true);
  await db.query(`INSERT INTO public.article_short_versions (chapter_id, lines, reply_count) VALUES ($1, '[{"text":"a","replies":[]}]', 5)`, [thread.chapter_id]);
  for (const who of [maria, null]) {
    if (who) await s.asUser(who);
    else await s.asAnon();
    assert.ok(await s.refusal(() => db.query(`SELECT * FROM public.article_short_versions`)), 'no browser reads it');
  }
  assert.ok(await s.refusal(async () => {
    await s.asUser(maria);
    await db.query(`INSERT INTO public.article_short_versions (chapter_id, lines, reply_count) VALUES ($1, '[{"text":"x","replies":[]}]', 9)`, [thread.chapter_id]);
  }), 'no browser writes it');
  // A try is recorded before the model is asked; a failed one is a row with no lines (it waits for the thread to grow).
  const tried = await s.post(jose, 'Short version tried', 'x', true);
  await db.query(
    `INSERT INTO public.article_short_versions (chapter_id, lines, reply_count, made_at, tried_reply_count) VALUES ($1, NULL, NULL, NULL, 5)`,
    [tried.chapter_id],
  );
  assert.ok(await s.refusal(() => db.query(
    `UPDATE public.article_short_versions SET lines = '[{"text":"x","replies":[]}]' WHERE chapter_id = $1`, [tried.chapter_id],
  )), 'lines never stand without the reply count they were made over');
});

test('5 · a saved task carries only an /articles/ way back', async () => {
  const add = (href: string) => async () => {
    await s.asUser(maria);
    await db.query(
      `INSERT INTO public.event_checklist_items (event_id, title, source_href) VALUES ($1, 'Mga 45 minutes.', $2)`,
      [pastEvent, href],
    );
  };
  assert.equal(await s.refusal(add('/articles/garden-or-church#reply-0b7e2f0e-1c33-4a51-9f1a-1a2b3c4d5e6f')), null);
  assert.ok(await s.refusal(add('https://evil.example/articles/x')), 'only our own address');
  assert.ok(await s.refusal(add('/dashboard/x')), 'only an Articles address');
});
