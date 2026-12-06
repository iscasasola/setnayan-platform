/**
 * 📰 ARTICLES · STAGE 5a — the rules that live in code (the database half is
 * tests/db/articles-answers-polls-right-of-reply.db.test.ts). Drawing 5 Dec 2026, screens 27 · 30 · 31 · 33 · 34.
 *
 *   1. A poll shows percent only, and only once the viewer voted, the poll closed, or the viewer wrote it.
 *   2. "This answered it", a vote and Close go through the person's own session — no new server action.
 *   3. The shop's "Reply as …" door asks the database's own rule, never a second copy of it.
 *   4. A poll that will not save takes its post back with it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');
const ART = 'app/(shell)/articles/_components';

test('1 · a poll shows percent only, and only after a vote, a close or to its writer', () => {
  const src = read('lib/articles.server.ts');
  const fn = src.slice(src.indexOf('async function readPoll('));
  assert.match(fn, /const show = myVote !== null \|\| closed \|\| isWriter;/, 'results could show before the viewer voted');
  assert.match(fn, /percents: show \? pollPercents\(/);
  const type = src.slice(src.indexOf('export type ArticlePoll = {'), src.indexOf('};', src.indexOf('export type ArticlePoll = {')));
  assert.doesNotMatch(type, /count|votes|voters|userId/i, 'a poll must never send a count or who voted');
  const card = read(`${ART}/poll-card.tsx`);
  assert.doesNotMatch(card, /\.length\b|\.reduce\(|Math\.round/, 'the card counts votes itself');
});

test('2 · the answer, a vote and Close are written through the person’s own session', () => {
  const answer = read(`${ART}/answer-button.tsx`);
  assert.match(answer, /^'use client';/);
  assert.match(answer, /supabase\.from\('article_answers'\)\.upsert\(/);
  assert.match(answer, /supabase\.from\('article_answers'\)\.delete\(\)/);
  const card = read(`${ART}/poll-card.tsx`);
  assert.match(card, /supabase\.from\('article_poll_votes'\)\.insert\(/);
  assert.match(card, /supabase\.from\('article_polls'\)\.update\(\{ closed_at:/);
  for (const f of [answer, card]) assert.doesNotMatch(f, /'use server'|createAdminClient/);
  // Only the post's writer gets the button, and never on a shop's pinned reply.
  const thread = read('app/(shell)/articles/[slug]/reply-thread.tsx');
  assert.match(thread, /answerable && !r\.mine && !pinned \? <AnswerButton/);
  assert.match(read('app/(shell)/articles/[slug]/article-view.tsx'), /answerable=\{a\.viewerIsAuthor && !a\.isJournal\}/);
});

test('3 · "Reply as …" asks the database’s own rule', () => {
  const src = read('lib/articles.server.ts');
  assert.match(src, /supabase\.rpc\('article_replies_naming_my_shop', \{ p_chapter_id: article\.chapter_id \}\)/);
  assert.doesNotMatch(src, /business_name[^\n]*\.includes\(|toLowerCase\(\)\.includes\(/, 'a second copy of "names the shop" in code');
  assert.match(read('app/(shell)/articles/[slug]/reply-thread.tsx'), /r\.namesYourShop && writer\.shopName/);
});

test('4 · a poll that will not save takes its post back', () => {
  const src = read('app/dashboard/(account)/creator/actions.ts');
  const fn = src.slice(src.indexOf('async function postArticle('), src.indexOf('function readArticlePoll('));
  assert.match(fn, /\.from\('article_polls'\)\s*\.insert\(/);
  assert.match(fn, /if \(pollError\) \{\s*const \{ error: undoError \} = await supabase\.from\('creator_chapters'\)\.delete\(\)\.eq\('chapter_id', data\.chapter_id as string\)\.eq\('user_id', userId\);/);
  // If the post cannot be taken back, the writer is told it is up — never "nothing was posted".
  assert.match(fn, /if \(undoError\) \{[\s\S]*?fail\('Your post is up, but its poll didn’t save\.', WRITE_SHEET\);/);
});
