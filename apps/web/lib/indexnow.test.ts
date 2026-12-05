/**
 * IndexNow (lib/indexnow.ts) — Bing hears about a changed page right after the deploy that changed it.
 *
 *   1 · the key is a valid IndexNow key and the key file serves exactly it
 *   2 · robots.txt does not block the key file
 *   3 · sitemaps and sitemap indexes are read, entities unescaped
 *   4 · only our own pages with a lastmod at or after `since` are sent; undated pages never are
 *   5 · hand-named pages: paths become our URLs, other hosts are dropped
 *   6 · a POST carries host, key and keyLocation, and never more than 10,000 pages
 *   7 · the workflow runs after deploy-prod, only on success, and runs this sender
 *   8 · a Journal article written ahead is dated by the day it went public, so the sender sees it
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INDEXNOW_KEY,
  INDEXNOW_KEY_PATH,
  INDEXNOW_MAX_URLS,
  changedSince,
  indexNowBodies,
  ownUrls,
  readSitemapEntries,
} from './indexnow';
import { articlesSitemapUrls } from './articles-index';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · the key is valid and the key file serves it', async () => {
  assert.match(INDEXNOW_KEY, /^[a-zA-Z0-9-]{8,128}$/);
  assert.equal(INDEXNOW_KEY_PATH, '/indexnow-key.txt');
  const { GET } = await import('../app/indexnow-key.txt/route');
  const res = GET();
  assert.equal(await res.text(), INDEXNOW_KEY);
  assert.match(res.headers.get('Content-Type') ?? '', /^text\/plain/);
});

test('2 · robots.txt does not block the key file', async () => {
  const robots = (await import('../app/robots')).default();
  const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
  const star = rules.find((r) => r.userAgent === '*');
  assert.ok(star, 'robots has a * rule');
  const disallow = ([] as string[]).concat(star.disallow ?? []);
  for (const d of disallow) {
    if (d.includes('*')) continue;
    assert.ok(!INDEXNOW_KEY_PATH.startsWith(d), `robots disallows ${d}, which covers the key file`);
  }
});

test('3 · reads a sitemap and a sitemap index', () => {
  const index = `<?xml version="1.0"?><sitemapindex><sitemap><loc>https://www.setnayan.com/sitemap-static.xml</loc><lastmod>2026-12-05T00:00:00Z</lastmod></sitemap></sitemapindex>`;
  assert.deepEqual(readSitemapEntries(index), [{ loc: 'https://www.setnayan.com/sitemap-static.xml', lastmod: '2026-12-05T00:00:00Z' }]);
  const set = `<urlset><url><loc>https://www.setnayan.com/a?x=1&amp;y=2</loc></url><url><loc> https://www.setnayan.com/b </loc><lastmod>2026-12-01</lastmod></url></urlset>`;
  assert.deepEqual(readSitemapEntries(set), [
    { loc: 'https://www.setnayan.com/a?x=1&y=2', lastmod: null },
    { loc: 'https://www.setnayan.com/b', lastmod: '2026-12-01' },
  ]);
});

test('4 · only our pages changed since the last send', () => {
  const since = new Date('2026-12-04T00:00:00Z');
  const picked = changedSince(
    [
      { loc: 'https://www.setnayan.com/new', lastmod: '2026-12-05T01:00:00Z' },
      { loc: 'https://www.setnayan.com/exact', lastmod: '2026-12-04T00:00:00Z' },
      { loc: 'https://www.setnayan.com/old', lastmod: '2026-11-01' },
      { loc: 'https://www.setnayan.com/undated', lastmod: null },
      { loc: 'https://www.setnayan.com/garbled', lastmod: 'yesterday' },
      { loc: 'https://evil.example/new', lastmod: '2026-12-05' },
      { loc: 'https://www.setnayan.com/new', lastmod: '2026-12-05T02:00:00Z' },
    ],
    since,
  );
  assert.deepEqual(picked, ['https://www.setnayan.com/new', 'https://www.setnayan.com/exact']);
});

test('5 · hand-named pages', () => {
  assert.deepEqual(ownUrls(['/our-story', ' https://www.setnayan.com/about ', 'https://other.com/x', '', 'not a url']), [
    'https://www.setnayan.com/our-story',
    'https://www.setnayan.com/about',
  ]);
});

test('6 · one POST names the site and its key, and stays under the cap', () => {
  const urls = Array.from({ length: INDEXNOW_MAX_URLS + 5 }, (_, i) => `https://www.setnayan.com/p${i}`);
  const [first, second] = indexNowBodies(urls);
  assert.ok(first && second);
  assert.equal(indexNowBodies(urls).length, 2);
  assert.equal(first.urlList.length, INDEXNOW_MAX_URLS);
  assert.equal(second.urlList.length, 5);
  assert.equal(first.host, 'www.setnayan.com');
  assert.equal(first.key, INDEXNOW_KEY);
  assert.equal(first.keyLocation, `https://www.setnayan.com${INDEXNOW_KEY_PATH}`);
  assert.deepEqual(indexNowBodies([]), []);
});

test('7 · the workflow sends after a successful production deploy', () => {
  const wf = read('../../.github/workflows/indexnow.yml');
  assert.match(wf, /workflow_run:\s*\n\s*workflows: \['deploy-prod'\]/);
  assert.match(wf, /workflow_run\.conclusion == 'success'/);
  assert.match(wf, /scripts\/indexnow-submit\.ts/);
  assert.match(wf, /apps\/web\/lib\/indexnow\.ts/, 'the sparse checkout must include the lib the sender imports');
  assert.match(read('scripts/indexnow-submit.ts'), /from '\.\.\/lib\/indexnow'/);
});

test('8 · an article written ahead is dated by the day it went public', () => {
  // Live 2026-12-05: the 4 Dec Journal article sat in the sitemap dated 28 Nov (its load), so no "changed since" saw it.
  const xml = articlesSitemapUrls(
    [
      { slug: 'went-public-later', updatedAt: '2026-11-28T14:54:08.102Z', publishedAt: '2026-12-04T00:00:00Z' },
      { slug: 'edited-after', updatedAt: '2026-12-03T09:00:00Z', publishedAt: '2026-11-20T00:00:00Z' },
      { slug: 'edit-only', updatedAt: '2026-11-01T00:00:00Z', publishedAt: null },
    ],
    'https://www.setnayan.com',
  );
  const picked = changedSince(readSitemapEntries(`<urlset>${xml}</urlset>`), new Date('2026-12-02T00:00:00Z'));
  assert.deepEqual(picked, ['https://www.setnayan.com/articles/went-public-later', 'https://www.setnayan.com/articles/edited-after']);
  assert.match(xml, /went-public-later<\/loc>\s*<lastmod>2026-12-04T00:00:00\.000Z/);
});

test('8b · the sitemap read carries published_at', () => {
  const reads = read('lib/articles.server.ts');
  assert.match(reads, /select\('slug, updated_at, published_at, is_journal'\)/);
});
