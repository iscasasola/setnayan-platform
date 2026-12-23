/**
 * 📰 THE FIRST REAL POSTS GO SMOOTHLY (supplier walk 4, 23 Dec 2026).
 *
 * Owner, 23 Dec 2026: "yes to all" — 3 posts per shop per day on Articles (DECISION_LOG "ARTICLES POSTING LIMIT"). Until
 * that day every post was refused, so these paths had never been used by a real shop.
 *
 *   1. At the limit the writer reads how many went out and WHEN the next can, on Manila's clock: before typing, and if a
 *      Post is refused. Both numbers are the stored setting's.
 *   2. The wait repeats the database's own count (`article_rate_limit_check`): rolling window, by the time a post went out.
 *   3. A refusal is said by the Post button at the top of the sheet, not under the form.
 *   4. A writer edits and deletes their own post on the post itself, and nobody else is offered it.
 *   5. "Your posts" lists what a shop posted (it read "No posts under this name yet" to a shop that had just posted).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { opensWords, postingWait, postingWaitWords, windowWords } from './article-posting-limit';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const T = (s: string) => new Date(s);

test('1 · 2 · the wait: the Nth newest post leaving the window opens a place', () => {
  const now = T('2026-12-24T02:00:00Z'); // 10:00 AM in Manila
  const three = ['2026-12-23T07:39:30Z', '2026-12-23T09:00:00Z', '2026-12-24T01:00:00Z'];
  assert.equal(postingWait(three.slice(1), 3, 1440, now), null, 'two of three used: may post');
  assert.equal(postingWait(['2026-12-22T01:00:00Z', ...three.slice(1)], 3, 1440, now), null, 'an older post no longer counts');
  const w = postingWait(three, 3, 1440, now)!;
  assert.equal(w.opensAt.toISOString(), '2026-12-24T07:40:00.000Z', 'the next whole minute, never too early');
  assert.deepEqual(postingWaitWords(w, now), {
    lead: 'You’ve posted 3 times in the last 24 hours.',
    rest: 'You can post again today at 3:40 PM. Replies stay open.',
  });
  // The admin raised, lowered or blanked it: the words follow the setting.
  assert.equal(postingWait(three, 4, 1440, now), null);
  assert.equal(postingWait(three, 2, 1440, now)!.opensAt.toISOString(), '2026-12-24T09:01:00.000Z');
  assert.equal(postingWait(three, null, 1440, now), null, 'unset: the database says "paused", not this');
});

test('1 · the time is Manila’s, with today and tomorrow named', () => {
  // 11 PM in Manila is still 3 PM in UTC: 1 AM Manila is tomorrow there, today on a UTC server.
  assert.equal(opensWords(T('2026-12-23T17:00:00Z'), T('2026-12-23T15:00:00Z')).replace(/\s/g, ' '), 'tomorrow at 1:00 AM');
  assert.equal(opensWords(T('2026-12-26T01:05:00Z'), T('2026-12-23T15:00:00Z')).replace(/\s/g, ' '), 'on Dec 26, 2026 at 9:05 AM');
  assert.deepEqual([1440, 60, 120, 45, 2880].map(windowWords), ['24 hours', 'hour', '2 hours', '45 minutes', '2 days']);
});

test('2 · the count is the database’s: public posts of the account, by published_at, inside the window', () => {
  const dir = join(WEB, '../../supabase/migrations');
  const last = readdirSync(dir).sort().filter((f) => readFileSync(join(dir, f), 'utf8').includes('FUNCTION public.article_rate_limit_check(p_user_id')).pop()!;
  assert.match(readFileSync(join(dir, last), 'utf8'), /WHERE user_id = p_user_id AND status = 'published' AND published_at > now\(\) - make_interval\(mins => v_minutes\)/, 'the database’s rule changed: change the wait with it');
  const read = src('lib/article-posting-limit.server.ts');
  assert.match(read, /\.eq\('user_id', userId\)\s*\.eq\('status', 'published'\)\s*\.gt\('published_at', /);
  assert.match(read, /fetchArticlesPostLimit\(supabase\)/, 'the numbers are the stored setting');
});

test('1 · 3 · said before typing, and beside Post when refused', () => {
  const page = src('app/(shell)/articles/write/page.tsx');
  assert.match(page, /wait=\{wait \? postingWaitWords\(wait\) : null\}/);
  const sheet = src('app/(shell)/articles/_components/write-sheet.tsx');
  assert.match(sheet, /if \(wait\) \{\s*return \(/, 'at the limit the form is not offered');
  assert.match(sheet, /<StayForm door="accCreator\.createChapter"[^>]*refusalFirst/);
  const form = src('app/_components/stay-form.tsx');
  assert.match(form, /\{refusalFirst \? stay\.refusal : null\}\s*<form/);
  const action = src('app/dashboard/(account)/creator/actions.ts');
  assert.match(action, /includes\('articles_slow_down'\)\) \{\s*const wait = await myPostingWait\(supabase, userId\);/);
});

test('4 · Edit and Delete on the post, for its writer alone', () => {
  const article = src('app/(shell)/articles/[slug]/article-view.tsx');
  assert.match(article, /\{a\.viewerIsAuthor && !a\.isJournal \? <OwnPost /);
  const own = src('app/(shell)/articles/_components/own-post.tsx');
  assert.match(own, /<StayForm door="accCreator\.updateChapter"/);
  assert.match(own, /<StayConfirmForm\s+door="accCreator\.deleteChapter"/, 'Delete asks first');
  const action = src('app/dashboard/(account)/creator/actions.ts');
  const edit = action.slice(action.indexOf('async function editArticle('), action.indexOf('function revalidateArticles('));
  assert.match(edit, /\.update\(\{ title, body, updated_at: new Date\(\)\.toISOString\(\) \}\)\s*\.eq\('chapter_id', chapterId\)\s*\.eq\('user_id', userId\)/, 'the writer’s own row, title and words only');
  assert.match(edit, /if \(error \|\| !data\?\.length\)/, 'a save that changed nothing is never "saved"');
  assert.match(action, /revalidateArticles\(\);\s*redirect\('\/articles'\);/, 'the deleted post’s page is left');
});

test('5 · “Your posts” lists a shop’s own posts, and speaks to a shop', () => {
  const by = src('lib/articles.server.ts');
  const mine = by.slice(by.indexOf("} else if (who.kind === 'me') {\n"), by.indexOf("posts = posts.eq('user_id', uid!).is('posted_as_vendor_id', null)"));
  assert.match(mine, /posts = posts\.eq\('user_id', uid!\);\s*replies = replies\.eq\('user_id', uid!\);/, 'your own page leaves nothing of yours out');
  assert.match(by, /if \(shop\.data\) head\.shopName = /);
  const view = src('app/(shell)/articles/_components/person-view.tsx');
  assert.match(view, /myShop \?\? head\.name \?\? 'You'/);
});
