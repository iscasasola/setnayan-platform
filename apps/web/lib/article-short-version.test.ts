import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkShortVersion, shortVersionDue, SHORT_VERSION_REST_MS } from './article-short-version';

const ids = ['r1', 'r2', 'r3', 'r4', 'r5'];

test('the short version is made on five shown replies, and again only when the thread grew and rested', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  assert.equal(shortVersionDue(null, 4, now), false);
  assert.equal(shortVersionDue(null, 5, now), true);
  const fresh = { reply_count: 5, made_at: new Date(now.getTime() - 60_000).toISOString() };
  const old = { reply_count: 5, made_at: new Date(now.getTime() - SHORT_VERSION_REST_MS).toISOString() };
  assert.equal(shortVersionDue(fresh, 9, now), false, 'it rests');
  assert.equal(shortVersionDue(old, 7, now), false, 'two more replies is not enough');
  assert.equal(shortVersionDue(old, 8, now), true);
});

test('a line names real replies, and never carries a price or a link', () => {
  assert.deepEqual(checkShortVersion({ lines: [{ text: 'Keep the money on food and photos.', from: [2, 4, 2] }] }, ids), [
    { text: 'Keep the money on food and photos.', replies: ['r2', 'r4'] },
  ]);
  for (const bad of [
    { lines: [] },
    { lines: [{ text: 'Nice.', from: [] }] },
    { lines: [{ text: 'Nice.', from: [9] }] },
    { lines: [{ text: 'Budget ₱50,000 for food.', from: [1] }] },
    { lines: [{ text: 'Around 50k lang.', from: [1] }] },
    { lines: [{ text: 'See setnayan.com/x', from: [1] }] },
    'not json',
  ]) {
    assert.equal(checkShortVersion(bad, ids), null, JSON.stringify(bad));
  }
});
