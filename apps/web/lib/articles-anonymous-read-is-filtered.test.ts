/**
 * 🕶 ARTICLES · STAGE 1 — the anonymous read is filtered, numbered, honest and never carries the account
 * (owner 2026-12-05 "honest and true"; migration 20271378851984; drawing "Articles like Reddit").
 *
 * An anonymous post or reply is NOT readable through the public policies, so lib/articles.server.ts reads it with the
 * service role. That makes this file the boundary, and each claim below is a way it could leak or lie:
 *   1. Every service-role read of `creator_chapters` there goes through `onlyPublicAnonymousArticles` (published · has
 *      an address · not taken down · its day has come · anonymous · not held). A read without it would serve drafts,
 *      removed or held posts to everyone.
 *   2. The service-role reply read drops removed replies, and a held reply reaches only the person who wrote it.
 *   3. Nothing that leaves the server carries a user_id: `ArticleReply` and `ArticleCard` have no account field.
 *   4. A refused read is a refused read (the house rule, lib/guests-read-is-honest.test.ts): the new reads turn an
 *      error into `{ ok: false }`, never an empty feed or an empty thread — and the admin desk says it couldn't read
 *      the account instead of a blank.
 *   5. "Anonymous 1", "Anonymous 2": one number per person in a post, the post first, shops and the Journal never
 *      numbered, and a fresh count in every post.
 *   6. A refusal is named in words and keeps the words: slow down, posting paused (limit not set), didn't post.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { ANONYMOUS, anonymousNumbersFor, bylineFor } from '@/lib/article-byline';
import { onlyPublicAnonymousArticles, onlyPublicArticles } from '@/lib/public-articles';
import { DID_NOT_POST, POSTING_PAUSED, SLOW_DOWN, writeRefusalFor } from '@/lib/article-write-refusals';

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(here, '..', rel), 'utf8'));
const server = read('lib/articles.server.ts');

/** A recording query builder: every filter is written down, so the clauses can be checked, not assumed. */
function recorder() {
  const calls: string[] = [];
  const q: Record<string, (...a: unknown[]) => unknown> = {};
  for (const m of ['eq', 'is', 'not', 'lte']) q[m] = (...a: unknown[]) => (calls.push(`${m}:${a.map(String).join(',')}`), q);
  return { q, calls };
}

test('1 · the anonymous filter is the four public clauses + anonymous + not held', () => {
  const { q, calls } = recorder();
  onlyPublicAnonymousArticles(q as never, new Date('2026-12-05T00:00:00Z'));
  assert.deepEqual(calls, [
    'eq:status,published',
    'is:removed_at,null',
    'not:slug,is,null',
    'lte:published_at,2026-12-05T00:00:00.000Z',
    'eq:is_anonymous,true',
    'is:held_at,null',
  ]);
  const plain = recorder();
  onlyPublicArticles(plain.q as never, new Date('2026-12-05T00:00:00Z'));
  assert.equal(plain.calls.length, 4, 'the shared public filter itself is unchanged');
});

test('1 · every service-role read of creator_chapters in articles.server.ts goes through the anonymous filter', () => {
  const adminChapterReads = server.match(/createAdminClient\(\)\s*\.from\('creator_chapters'\)/g) ?? [];
  const filtered = server.match(/onlyPublicAnonymousArticles\(createAdminClient\(\)\.from\('creator_chapters'\)/g) ?? [];
  assert.ok(filtered.length >= 3, 'the feed, the sitemap list and the article page each read anonymous posts');
  assert.equal(adminChapterReads.length, filtered.length, 'no service-role chapter read without the filter');
  // The session reads of named posts exclude anonymous ones, so a writer's own anonymous post never lists under a name.
  assert.equal((server.match(/\.eq\('is_anonymous', false\)/g) ?? []).length, 2, 'the feed and the sitemap named reads');
});

test('2 · the service-role reply read drops removed replies and shows a held one only to its writer', () => {
  const replyRead = server.slice(server.indexOf("createAdminClient()\n    .from('creator_chapter_replies')\n    .select('reply_id"));
  assert.ok(replyRead.length > 0, 'the article page reads replies with the service role');
  assert.match(replyRead.slice(0, 400), /\.is\('removed_at', null\)/);
  assert.match(server, /allReplies\.filter\(\(r\) => !r\.held_at \|\| r\.user_id === viewer\)/);
  assert.match(server, /held: Boolean\(r\.held_at\) && viewer === r\.user_id/);
  assert.match(server, /if \(row\.held_at && viewer !== row\.user_id\) return \{ ok: true, data: null \}/,
    'a held post reaches nobody but its writer');
  const counts = server.slice(server.indexOf('async function replyCounts'), server.indexOf('function toCard'));
  assert.match(counts, /\.is\('removed_at', null\)\s*\.is\('held_at', null\)/, 'the feed counts only what a reader sees');
});

test('3 · nothing that leaves the server carries the account', () => {
  for (const type of ['ArticleReply', 'ArticleCard']) {
    const body = server.slice(server.indexOf(`export type ${type} = {`));
    const end = body.indexOf('};');
    assert.doesNotMatch(body.slice(0, end), /user_?[iI]d/, `${type} has no account field`);
  }
});

test('4 · the new reads are honest: an error is { ok: false }, never an empty list', () => {
  assert.match(server, /if \(namedRes\.error \|\| anonymousRes\.error\) \{\s*logQueryError\('articles\.listArticles'[^]*?return \{ ok: false \};/);
  assert.match(server, /if \(namedRes\.error \|\| anonymousRes\.error\) \{\s*logQueryError\('articles\.listPublicArticleAddresses'[^]*?return \{ ok: false \};/);
  assert.match(server, /if \(own\.error \|\| anon\.error\) \{\s*logQueryError\('articles\.articleBySlug'[^]*?return \{ ok: false \};/);
  assert.match(server, /const replies: ArticleRead<ArticleReply\[\]> = replyError\s*\? \{ ok: false \}/);
  const desk = read('app/admin/user-reports/page.tsx');
  assert.match(desk, /accountsRes\.error \? 'Couldn’t read the account'/, 'the desk says it could not read the account');
  assert.match(desk, /heldShopsRes\.error \? 'Couldn’t read the shop'/);
});

test('5 · one number per person in a post; the post first; shops and the Journal never numbered', () => {
  const rows = [
    { user_id: 'writer', is_anonymous: true, posted_as_vendor_id: null },
    { user_id: 'b', is_anonymous: true, posted_as_vendor_id: null },
    { user_id: 'shop-owner', is_anonymous: false, posted_as_vendor_id: 'shop' },
    { user_id: 'writer', is_anonymous: true, posted_as_vendor_id: null },
    { user_id: 'named', is_anonymous: false, posted_as_vendor_id: null },
    { user_id: 'c', is_anonymous: true, posted_as_vendor_id: null },
  ];
  const n = anonymousNumbersFor(rows);
  assert.deepEqual([...n.entries()], [['writer', 1], ['b', 2], ['c', 3]]);
  const names = { shops: new Map([['shop', 'Tala Studio']]), people: new Map([['named', 'maria.plans'], ['b', 'secret.name']]) };
  assert.deepEqual(bylineFor({ ...rows[1]!, is_journal: false }, names, n), { kind: 'anonymous', name: 'Anonymous 2' },
    'a posting name is never shown on an anonymous row');
  assert.deepEqual(bylineFor({ ...rows[1]!, is_journal: false }, names), { kind: 'anonymous', name: ANONYMOUS },
    'outside a thread (the feed) there is no number to follow');
  assert.deepEqual(bylineFor({ user_id: 'x', is_anonymous: true, posted_as_vendor_id: 'shop', is_journal: false }, names, n),
    { kind: 'shop', name: 'Tala Studio' }, 'a shop is never masked');
  // A fresh count in the next post: the same person is numbered by where they appear THERE.
  assert.equal(anonymousNumbersFor([{ user_id: 'c', is_anonymous: true, posted_as_vendor_id: null }]).get('c'), 1);
});

test('6 · a refusal is named in words and keeps the words', () => {
  assert.equal(writeRefusalFor('new row violates: articles_slow_down'), SLOW_DOWN);
  assert.equal(writeRefusalFor('articles_rate_limit_unset'), POSTING_PAUSED);
  assert.equal(writeRefusalFor('anything else'), DID_NOT_POST);
  assert.equal(writeRefusalFor(undefined), DID_NOT_POST);
  for (const r of [SLOW_DOWN, POSTING_PAUSED, DID_NOT_POST]) {
    assert.match(r.rest, /words are kept/, `${r.kind} tells the person their words are kept`);
    assert.doesNotMatch(`${r.lead} ${r.rest}`, /\d/, 'no number is typed: the limit is the owner’s setting');
  }
  const box = read('app/(shell)/articles/_components/reply-box.tsx');
  // The box is cleared only after a reply that landed: setBody('') comes after the refusal return, once.
  assert.equal((box.match(/setBody\(''\)/g) ?? []).length, 1);
  assert.ok(box.indexOf("return setRefusal(writeRefusalFor(") < box.indexOf("setBody('')"));
});
