/**
 * "Anonymous 1", "Anonymous 2" (Articles Stage 1, drawing 5 Dec 2026): one number per person inside one post, in the
 * order they first wrote anonymously, the post's writer first; a fresh count in every post. And the refusals a
 * reply or post can meet are said in a person's words, keeping theirs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anonymousNumbers, bylineFor } from './article-byline';
import { articleRefusal, articleRefusalLine } from './article-refusals';

const names = { shops: new Map([['shop-1', 'Tala Studio']]), people: new Map<string, string | null>([['u-named', 'maria.plans']]) };

test('numbers follow first anonymous appearance; one person keeps one number; named writers take none', () => {
  const n = anonymousNumbers([
    { userId: 'writer', anonymous: true, at: '2026-12-05T01:00:00Z' },
    { userId: 'b', anonymous: true, at: '2026-12-05T03:00:00Z' },
    { userId: 'u-named', anonymous: false, at: '2026-12-05T02:00:00Z' },
    { userId: 'c', anonymous: true, at: '2026-12-05T02:30:00Z' },
    { userId: 'writer', anonymous: true, at: '2026-12-05T04:00:00Z' },
    { userId: 'b', anonymous: true, at: '2026-12-05T05:00:00Z' },
  ]);
  assert.deepEqual([...n.entries()], [['writer', 1], ['c', 2], ['b', 3]]);
});

test('a fresh post starts again from 1: nobody can be followed from post to post', () => {
  const other = anonymousNumbers([
    { userId: 'b', anonymous: true, at: '2026-12-06T00:00:00Z' },
    { userId: 'writer', anonymous: true, at: '2026-12-06T01:00:00Z' },
  ]);
  assert.equal(other.get('b'), 1);
  assert.equal(other.get('writer'), 2);
});

test('the byline: anonymous reads "Anonymous N"; named and shop rows are unchanged', () => {
  const n = new Map([['u-x', 4]]);
  assert.deepEqual(bylineFor({ is_journal: false, posted_as_vendor_id: null, user_id: 'u-x', posted_anonymously: true }, names, n), {
    kind: 'anonymous',
    name: 'Anonymous 4',
  });
  assert.deepEqual(bylineFor({ is_journal: false, posted_as_vendor_id: null, user_id: 'u-named', posted_anonymously: false }, names, n), {
    kind: 'person',
    name: 'maria.plans',
  });
  // A shop never posts anonymously (refused by the database); its row always reads as the shop.
  assert.deepEqual(bylineFor({ is_journal: false, posted_as_vendor_id: 'shop-1', user_id: 'u-x', posted_anonymously: true }, names, n), {
    kind: 'shop',
    name: 'Tala Studio',
  });
});

test('refusals are named, never a number, and always keep the words', () => {
  const slow = articleRefusal('new row violates: articles_slow_down');
  assert.equal(slow?.lead, 'Slow down a little.');
  assert.match(slow!.rest, /Your words are kept/);
  assert.doesNotMatch(`${slow!.lead} ${slow!.rest}`, /\d/, 'no limit number is typed in the words');
  assert.match(articleRefusalLine('articles_limit_not_set') ?? '', /Your words are kept/);
  assert.match(articleRefusalLine('article_shop_speaks_as_shop') ?? '', /cannot post as Anonymous/);
  assert.equal(articleRefusal('some other database error'), null, 'anything else stays the general "That didn’t post"');
});

test('a service-role read that shows a writer’s name never serves their anonymous or held posts', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const here = path.dirname(new URL(import.meta.url).pathname);
  // Each named read: the public profile's list, its chapter page, its share card, and the two Storytellers shelves.
  for (const [file, reads] of [['creator-public.ts', 3], ['storytellers.ts', 2]] as const) {
    const src = fs.readFileSync(path.join(here, file), 'utf8');
    const guarded = src.match(/\.eq\('posted_anonymously', false\)[^\n]*\n\s*\.is\('held_at', null\)/g) ?? [];
    assert.equal(guarded.length, reads, `${file}: every name-bearing chapter read must drop anonymous and held posts`);
  }
});
