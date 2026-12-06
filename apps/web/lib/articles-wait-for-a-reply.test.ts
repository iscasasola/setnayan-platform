/**
 * 💬 THE OWNER'S COMMENT RULE (6 Dec 2026, verbatim: "you cannot comment again until someone else comments under your
 * comment. replies can be unlimited. you can edit your comment on the first 5 minutes."), the half that lives in code.
 * The database half is tests/db/articles-wait-for-a-reply.db.test.ts.
 *
 *   1. One rule, read twice: the page asks `article_may_comment`, the insert guard asks the same function.
 *   2. The 5 minutes are one number: `REPLY_EDIT_MINUTES` here, `interval '5 minutes'` in the trigger.
 *   3. An edit goes through the writer's own session as an update of `body`, never a new server action.
 *   4. The page says the wait in place of the box; it never hides Reply under a comment.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPLY_EDIT_MINUTES, replyEditableUntil } from './article-thread';

const WEB = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');
const MIGRATION = fs
  .readdirSync(path.join(WEB, '../../supabase/migrations'))
  .find((f) => f.endsWith('_articles_wait_for_a_reply_and_five_minute_edits.sql'));

test('1 · the page and the insert guard ask the one rule', () => {
  assert.ok(MIGRATION, 'the comment-rule migration is missing');
  const sql = read(`../../supabase/migrations/${MIGRATION}`);
  assert.match(sql, /AND NOT public\.article_may_comment\(NEW\.chapter_id\) THEN\s*RAISE EXCEPTION 'articles_wait_for_a_reply'/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.article_may_comment\(UUID\) TO authenticated;/);
  const src = read('lib/articles.server.ts');
  assert.match(src, /supabase\.rpc\('article_may_comment', \{ p_chapter_id: article\.chapter_id \}\)/);
  assert.match(src, /viewer && !mayRes\.error && typeof mayRes\.data === 'boolean' \? mayRes\.data : null/, 'a failed read must not read as "may not"');
});

test('2 · the 5 minutes are one number in code and in the trigger', () => {
  const sql = read(`../../supabase/migrations/${MIGRATION}`);
  assert.match(sql, new RegExp(`OLD\\.created_at < now\\(\\) - interval '${REPLY_EDIT_MINUTES} minutes'`));
  const now = new Date('2026-12-06T10:00:00Z');
  assert.equal(replyEditableUntil('2026-12-06T09:58:00Z', now), '2026-12-06T10:03:00.000Z');
  assert.equal(replyEditableUntil('2026-12-06T09:54:00Z', now), null);
  const src = read('lib/articles.server.ts');
  assert.match(src, /editableUntil: !takenDown && viewer === r\.user_id \? replyEditableUntil\(r\.created_at, now\) : null/);
});

test('3 · an edit is an update of the words through the writer’s own session', () => {
  const box = read('app/(shell)/articles/_components/reply-box.tsx');
  assert.match(box, /^'use client';/);
  assert.match(box, /\.from\('creator_chapter_replies'\)\s*\.update\(\{ body: text \}\)\s*\.eq\('reply_id', editing\.replyId\)/);
  assert.doesNotMatch(box, /'use server'|createAdminClient/);
  const thread = read('app/(shell)/articles/[slug]/reply-thread.tsx');
  assert.match(thread, /editing=\{\{ replyId: r\.replyId, body: r\.body \}\}/);
  assert.match(thread, /const editable = \(r: ArticleReply\) => r\.editableUntil !== null && Date\.parse\(r\.editableUntil\) > now;/);
});

test('4 · the wait is said in place of the comment box; Reply under a comment stays', () => {
  const view = read('app/(shell)/articles/[slug]/article-view.tsx');
  assert.match(view, /\{a\.viewerMayComment === false \? \(\s*<p[^>]*data-comment-waits>/);
  assert.match(view, /COMMENT_WAITS\.lead/);
  const thread = read('app/(shell)/articles/[slug]/reply-thread.tsx');
  assert.doesNotMatch(thread, /viewerMayComment/, 'the wait must never close Reply under a comment');
});
