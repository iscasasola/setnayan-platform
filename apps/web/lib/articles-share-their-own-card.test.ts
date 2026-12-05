/**
 * Every article — and the /articles feed — shares ITS OWN card, not the homepage's (live 2026-12-05: all 82
 * articles carried og:title "Setnayan · The home of every Filipino celebration" and og:url the homepage, so a
 * link posted to Facebook previewed as the homepage). And a search result shows its description whole.
 *
 *   1 · the article page names its own og type/url/title/description, the brand picture, and a twitter card
 *   2 · the feed names its own share card
 *   3 · the description is cut at a word, at most 155 characters + the ellipsis
 *   4 · a Journal article joins the site's one Organization (@id) and carries an image
 *   5 · the feed is in the static sitemap
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './strip-comments';
import { articleMetaDescription, articleStructuredData } from './articles-index';
import { JOURNAL_BYLINE } from './journal-move';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the article page shares its own card', () => {
  const page = src('app/(shell)/articles/[slug]/page.tsx');
  assert.match(page, /openGraph:\s*\{[\s\S]*?type:\s*'article'/);
  assert.match(page, /openGraph:\s*\{[\s\S]*?url,/);
  assert.match(page, /openGraph:\s*\{[\s\S]*?title:\s*a\.title/);
  assert.match(page, /openGraph:\s*\{[\s\S]*?images:\s*BRAND_OG_IMAGES/, 'a page openGraph replaces the layout one — name the picture again');
  assert.match(page, /twitter:\s*\{[\s\S]*?title:\s*a\.title[\s\S]*?images:\s*BRAND_TWITTER_IMAGES/);
  assert.match(page, /description\s*=\s*articleMetaDescription\(/);
});

test('2 · the feed shares its own card', () => {
  const page = src('app/(shell)/articles/(list)/page.tsx');
  assert.match(page, /openGraph:\s*\{[\s\S]*?url:\s*'\/articles'[\s\S]*?images:\s*BRAND_OG_IMAGES/);
  assert.match(page, /twitter:\s*\{[\s\S]*?images:\s*BRAND_TWITTER_IMAGES/);
});

test('3 · the description is cut at a word near 155', () => {
  const long = 'You did the math, and the list is too long.\n\nAlmost every couple reaches this exact moment — the venue comfortably seats 150, and the names have crept past 200. Trimming a Filipino guest list is delicate.';
  const d = articleMetaDescription(long);
  assert.ok(d.length <= 156, `${d.length}: ${d}`);
  assert.ok(d.endsWith('…'));
  assert.doesNotMatch(d, /\n/);
  assert.ok(long.replace(/\s+/g, ' ').startsWith(d.slice(0, -1)), 'cut mid-word or reworded');
  assert.equal(articleMetaDescription('Short and whole.'), 'Short and whole.');
  assert.equal(articleMetaDescription(''), '');
});

test('4 · a Journal article joins the one Organization and has an image', () => {
  const art = articleStructuredData(
    { slug: 'the-money-dance', title: 'The money dance', byline: { kind: 'journal', name: JOURNAL_BYLINE }, publishedAt: null, updatedAt: null, summary: 'Where it came from.' },
    'https://www.setnayan.com/',
  );
  assert.equal((art.publisher as Record<string, unknown>)['@id'], 'https://www.setnayan.com/#organization');
  assert.equal(art.image, 'https://www.setnayan.com/brand/og-card-2026-11.png');
  assert.equal(art.description, 'Where it came from.');
});

test('5 · the feed is in the static sitemap', () => {
  assert.match(src('app/sitemap-static.xml/route.ts'), /path:\s*'\/articles'/);
});
