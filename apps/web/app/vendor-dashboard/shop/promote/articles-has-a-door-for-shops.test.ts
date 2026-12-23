/**
 * 📰 ARTICLES HAS A DOOR FOR SHOPS (23 Dec 2026). A shop may post in Articles as itself, but no supplier screen led there.
 *   1 · Shop › Promote holds one plain door row to the public Articles page;
 *   2 · the supplier's bottom bar gained no tab for it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ARTICLES_SEE_ALL_HREF } from '@/lib/discover-six-parts';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, rel), 'utf8'));

test('1 · Promote links to Articles once', () => {
  const rows = read('_components/promote-rows.tsx');
  const doors = rows.match(/<DatesRow data="promote-articles"[^\n]*/g) ?? [];
  assert.equal(doors.length, 1);
  assert.ok(doors[0]!.includes(`href="${ARTICLES_SEE_ALL_HREF}"`), 'the door does not open Articles');
});

test('2 · it is not a tab', () => {
  assert.doesNotMatch(read('../../_components/vendor-nav-destinations.ts'), /articles/i);
});
