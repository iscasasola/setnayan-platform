/**
 * 📰 ARTICLES · STAGE 4 — the rules that live in code (the database half is tests/db/articles-replies-to-you.db.test.ts).
 * Drawing 5 Dec 2026, screens 07 · 08 · 14 · 24 (Setnayan-specs PR #74, owner "approve all").
 *
 *   1. A posting name's page lists only what was posted under the name: never an anonymous, held, Journal or shop row,
 *      and the Anonymous list is read for its own writer alone.
 *   2. A posting name and a shop in a byline open their pages; "Anonymous" and an unnamed member open nothing.
 *   3. "Email me too": /api/notify hands the database's call to the one sender, and only while the switch is still on.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');

function body(src: string, name: string): string {
  const at = src.indexOf(`export async function ${name}(`);
  assert.ok(at > -1, `${name} is gone`);
  const next = src.indexOf('\nexport ', at + 1);
  return src.slice(at, next === -1 ? undefined : next);
}

test('1 · a posting name’s page shows only what was posted under the name', () => {
  const fn = body(read('lib/articles.server.ts'), 'articlesBy');
  // The two public lists: named, shown, never the Journal, never a shop on a person's page.
  const posts = fn.slice(fn.indexOf('let posts ='), fn.indexOf('let replies ='));
  assert.match(posts, /onlyPublicArticles\(/, 'the posts list skips the "public, now" rule');
  assert.match(posts, /\.eq\('posted_anonymously', false\)/, 'an anonymous post could show on a name’s page');
  assert.match(posts, /\.is\('held_at', null\)/, 'a held post could show on a name’s page');
  assert.match(posts, /\.eq\('is_journal', false\)/);
  const replies = fn.slice(fn.indexOf('let replies ='), fn.indexOf('if (shopId)'));
  assert.match(replies, /\.eq\('posted_anonymously', false\)/, 'an anonymous reply could show on a name’s page');
  assert.match(replies, /\.is\('held_at', null\)/);
  assert.match(replies, /\.is\('removed_at', null\)/);
  assert.match(fn, /posts = posts\.eq\('user_id', uid!\)\.is\('posted_as_vendor_id', null\)/, 'a shop’s post could show on its owner’s posting-name page');
  // The Anonymous list and the switch: read only when the page is the viewer's own.
  assert.match(fn, /const isMe = head\.kind === 'person' && head\.isMe;/);
  assert.equal((fn.match(/\n {4}isMe\n {6}\? /g) ?? []).length, 2, 'an anonymous list is read for someone other than its writer');
  assert.match(fn, /anonymous: ArticleAnonymousListed\[\] \| null = isMe/);
  // No account id leaves the reader.
  assert.doesNotMatch(read('lib/articles.server.ts').slice(read('lib/articles.server.ts').indexOf('export type ArticlesBy')), /\buserId\b|\buser_id: string;/);
});

test('2 · a posting name and a shop in a byline open their pages', () => {
  const bits = read('app/(shell)/articles/_components/article-bits.tsx');
  assert.match(bits, /byline\.kind === 'person' && byline\.name !== UNNAMED_MEMBER\s*\?\s*postingNameHref\(byline\.name\)/);
  assert.match(bits, /byline\.kind === 'shop' && byline\.slug\s*\?\s*shopArticlesHref\(byline\.slug\)/);
  // The two pages exist and use the one builder each.
  assert.ok(fs.existsSync(path.join(WEB, 'app/(shell)/articles/by/[name]/page.tsx')));
  assert.ok(fs.existsSync(path.join(WEB, 'app/(shell)/articles/shop/[slug]/page.tsx')));
  // Your own page has a door from the feed.
  assert.match(read('app/(shell)/articles/_components/feed-view.tsx'), /href=\{MY_ARTICLES_HREF\}/);
});

test('3 · "Email me too" goes through the one sender, only while the switch is on', () => {
  const route = read('app/api/notify/route.ts');
  assert.match(route, /articleReply\.kind === 'article_reply'[\s\S]{0,400}emailArticleReply\(id\)/, '/api/notify no longer sends the reply email');
  const sender = body(read('lib/article-replies-to-you.server.ts'), 'emailArticleReply');
  assert.match(sender, /\.eq\('type', 'article_reply'\)/, 'any bell row could be emailed through this door');
  assert.match(sender, /\.from\('article_reply_email_optins'\)/, 'the switch is not re-read before sending');
  assert.match(sender, /if \(!optin\) return 'skipped';/, 'a switch turned off still emails');
  assert.match(sender, /await sendNoticeEmail\(\{/, 'a second email path — use sendNoticeEmail');
  assert.doesNotMatch(sender, /sendEmail\(/);
  // Never on the allowlist: the database decides when (once per post a day), not every bell row.
  assert.doesNotMatch(read('lib/notification-emit.ts').slice(0, read('lib/notification-emit.ts').indexOf('const MARKETING_GATED')), /'article_reply'/);
});
