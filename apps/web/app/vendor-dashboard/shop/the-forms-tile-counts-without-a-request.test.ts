/**
 * the-forms-tile-counts-without-a-request.test.ts — Shop › Makers › Forms Maker says "N saved" (Build 2 leftover, owner
 * 9 Nov "finish it"), and the count costs NO new request: it rides the Shop page's existing own-row select as an embed.
 *
 * It was left off once because a separate count read would have run on every Shop load. These checks hold both halves:
 * the count is in the ONE own-row select (retired forms filtered out), and the tile says an unread count as
 * "Couldn't load" — never "None yet" (a refused read is not an empty library).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const here = dirname(fileURLToPath(import.meta.url));
const page = stripComments(readFileSync(join(here, 'page.tsx'), 'utf8'));
const makers = stripComments(readFileSync(join(here, '_components', 'shop-makers.tsx'), 'utf8'));

test('the Shop face reads no forms of its own (the Templates left the face, five tabs 1 Dec 2026)', () => {
  // RE-AIMED: the Templates tile (and its Chat forms count) moved with the service list to the Services tab. The page that
  // draws it again must ride the count on a select it already makes — never a new request (handed over to that page).
  assert.doesNotMatch(page, /\.from\('vendor_forms'\)|vendor_forms!/, 'the Shop face reads vendor_forms again');
  assert.doesNotMatch(page, /<ShopMakers\b|formsSaved/, 'the Templates tile is back on the Shop face');
});

test('the tile says the count honestly', () => {
  const fn = makers.slice(makers.indexOf('export function formsSub('));
  assert.match(fn, /saved === null\) return 'Couldn’t load'/, 'an unread count must say so');
  assert.match(fn, /saved === 0 \? 'None yet' : `\$\{formatCount\(saved\)\} saved`/);
  // Store drawing v10 (owner 23 Nov 2026): the Forms Maker's tile is "Chat forms" under Templates — the same count.
  assert.match(makers, /title: 'Chat forms', sub: formsSub\(formsSaved\)/, 'the Forms tile no longer says the count');
});
