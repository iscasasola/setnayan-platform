/**
 * 📰 THE ARTICLES DESK, asserted against the replayed database (owner 8 Dec 2026, "Approve all picks").
 *   1. Every column the desk reads or writes exists: a misspelt one would only ever show as "Couldn't load".
 *   2. A take-down hides an article or a comment from readers, and a put-back shows it again. An anonymous row that was
 *      held comes back shown, not held a second time by its own trigger.
 *   3. The Admin log takes the desk's four actions with their reason.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { articleSessions } from './article-sessions';

let db: PGlite;
let s: ReturnType<typeof articleSessions>;
let writer = '';
let admin = '';

before(async () => {
  db = (await createReplayedDb()).db;
  s = articleSessions(db);
  writer = await s.signUp('writer@test.local', 'customer');
  admin = await s.signUp('team@test.local', 'customer');
  await s.asOwner();
  await db.query(`UPDATE public.users SET posting_name = 'sample.writer', public_profile_enabled = TRUE WHERE user_id = $1`, [writer]);
});
after(async () => {
  await db?.close();
});

test('1 · every column the desk names exists', async () => {
  const columns = new Set((await db.query<{ c: string }>(`SELECT table_name || '.' || column_name AS c FROM information_schema.columns WHERE table_schema = 'public'`)).rows.map((r) => r.c));
  let seen = 0;
  for (const file of ['lib/articles-desk.server.ts', 'lib/article-take-down.server.ts', 'lib/articles-own.server.ts']) {
    const src = readFileSync(join(__dirname, '..', '..', file), 'utf8');
    for (const q of src.split(/\.from\('/).slice(1)) {
      const table = q.slice(0, q.indexOf("'"));
      const list = /\.select\(\s*'([^']+)'/.exec(q)?.[1] ?? '';
      const embeds = [...list.matchAll(/(\w+)(?:!\w+)?\s*\(([^)]*)\)/g)];
      const want = [
        ...list.replace(/\w+(?:!\w+)?\s*\([^)]*\)/g, '').split(',').map((c) => `${table}.${c.trim()}`),
        ...embeds.flatMap((m) => m[2]!.split(',').map((c) => `${m[1]}.${c.trim()}`)),
        ...[...q.matchAll(/\.(?:eq|in|is|not|lt|gte|order)\('(\w+)'/g)].map((m) => `${table}.${m[1]}`),
      ].filter((c) => !c.endsWith('.') && !c.endsWith('.*'));
      for (const c of want) assert.ok(columns.has(c), `${file} names ${c}, which is not in the database`);
      seen += want.length;
    }
  }
  assert.ok(seen > 40, `only ${seen} columns were found in the source: this test lost its target`);
});

test('2 · down hides it, back shows it', async () => {
  const p = await s.post(writer, 'How long did it take?', 'Six weeks.', false);
  const c = await s.reply(writer, p.chapter_id, 'Ours was quicker.', false);
  const seen = async () => {
    await s.asAnon();
    const r = [await s.visible('creator_chapters', 'chapter_id', p.chapter_id), await s.visible('creator_chapter_replies', 'reply_id', c.reply_id)];
    const open = (await db.query<{ o: boolean }>(`SELECT public.article_is_open($1) AS o`, [p.chapter_id])).rows[0]!.o;
    await s.asOwner();
    return [...r, open];
  };
  assert.deepEqual(await seen(), [true, true, true]);
  await db.query(`UPDATE public.creator_chapter_replies SET removed_at = now() WHERE reply_id = $1`, [c.reply_id]);
  assert.equal((await seen())[1], false, 'a comment taken down is not handed to a reader');
  await db.query(`UPDATE public.creator_chapter_replies SET removed_at = NULL, held_at = NULL WHERE reply_id = $1`, [c.reply_id]);
  assert.equal((await seen())[1], true);
  await db.query(`UPDATE public.creator_chapters SET removed_at = now() WHERE chapter_id = $1`, [p.chapter_id]);
  assert.equal((await seen())[2], false, 'an article taken down is closed');
  await db.query(`UPDATE public.creator_chapters SET removed_at = NULL, held_at = NULL WHERE chapter_id = $1`, [p.chapter_id]);
  assert.deepEqual(await seen(), [true, true, true]);
});

test('2b · a held one that was taken down comes back shown', async () => {
  const shop = await s.signUp('shop@test.local', 'vendor');
  await s.asOwner();
  await db.query(
    `UPDATE public.vendor_profiles SET business_name = 'Sample Studio', business_slug = 'sample-studio',
            public_visibility = 'verified', verification_state = 'verified', last_verified_at = now() WHERE user_id = $1`,
    [shop],
  );
  const p = await s.post(writer, 'Is it worth it?', 'We asked Sample Studio.', true);
  assert.equal(p.held, true);
  await db.query(`UPDATE public.creator_chapters SET removed_at = now() WHERE chapter_id = $1`, [p.chapter_id]);
  const r = await db.query<{ held: boolean }>(
    `UPDATE public.creator_chapters SET removed_at = NULL, held_at = NULL WHERE chapter_id = $1 RETURNING held_at IS NOT NULL AS held`,
    [p.chapter_id],
  );
  assert.equal(r.rows[0]!.held, false, 'the hold came back by itself');
});

test('3 · the Admin log takes the desk’s actions', async () => {
  for (const [action, table] of [['article_taken_down', 'creator_chapters'], ['article_put_back', 'creator_chapters'], ['comment_taken_down', 'creator_chapter_replies'], ['comment_put_back', 'creator_chapter_replies']]) {
    await db.query(`INSERT INTO public.admin_audit_log (action, target_table, target_id, actor_user_id, reason) VALUES ($1, $2, 'S89C-0000000001', $3, 'spam')`, [action, table, admin]);
  }
});

test('4 · an article the team writes: its row is taken as sent, gets an address, and the same form never posts twice', async () => {
  await db.query(`UPDATE public.users SET is_internal = TRUE WHERE user_id = $1`, [admin]);
  const write = () =>
    db.query<{ public_id: string; slug: string; updated_at: string }>(
      `INSERT INTO public.creator_chapters (chapter_id, user_id, kind, is_journal, status, title, body, tags, space_key, published_at)
       VALUES ('11111111-1111-4111-8111-111111111111', $1, 'wedding', TRUE, 'published', 'What to ask first', 'Words.', '{venues}', 'budget', now() + interval '3 days')
       RETURNING public_id, slug, updated_at`,
      [admin],
    );
  const row = (await write()).rows[0]!;
  assert.match(row.slug, /^what-to-ask-first/);
  const twice = await s.refusal(write);
  assert.match(twice ?? '', /chapter_id/, 'the refusal the action reads as "already saved"');
  const edit = await db.query(`UPDATE public.creator_chapters SET title = 'New words', updated_at = now() WHERE public_id = $1 AND is_journal AND updated_at = $2 RETURNING slug`, [row.public_id, row.updated_at]);
  assert.deepEqual(edit.rows, [{ slug: row.slug }], 'an edit keeps the address');
});
