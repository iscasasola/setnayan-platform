import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkShortVersion, shortVersionClaimBounds, shortVersionDue, SHORT_VERSION_REST_MS } from './article-short-version';

const ids = ['r1', 'r2', 'r3', 'r4', 'r5'];

test('the short version is made on five shown replies, and again only when the thread grew and rested', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  assert.equal(shortVersionDue(null, 4, now), false);
  assert.equal(shortVersionDue(null, 5, now), true);
  const fresh = { tried_reply_count: 5, tried_at: new Date(now.getTime() - 60_000).toISOString() };
  const old = { tried_reply_count: 5, tried_at: new Date(now.getTime() - SHORT_VERSION_REST_MS).toISOString() };
  assert.equal(shortVersionDue(fresh, 9, now), false, 'it rests');
  assert.equal(shortVersionDue(old, 7, now), false, 'two more replies is not enough');
  assert.equal(shortVersionDue(old, 8, now), true);
});

test('a FAILED try counts like a made one: the next page view does not ask the model again (review of #8815)', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  // The model's answer failed its check a minute ago on a thread of 5: no lines were stored, but the try was.
  const failed = { tried_reply_count: 5, tried_at: new Date(now.getTime() - 60_000).toISOString() };
  for (const shown of [5, 6, 50]) assert.equal(shortVersionDue(failed, shown, now), false, `${shown} replies, just tried: wait`);
  const later = new Date(now.getTime() + SHORT_VERSION_REST_MS);
  assert.equal(shortVersionDue(failed, 7, later), false, 'rested, but the thread has not grown enough');
  assert.equal(shortVersionDue(failed, 8, later), true, 'grown and rested: one more try');
});

test('the claim’s two bounds are the due rule, so the write that claims a try agrees with the page that asked', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  for (const shown of [5, 8, 13]) {
    const { triedBefore, triedCountAtMost } = shortVersionClaimBounds(shown, now);
    for (const ageMs of [0, SHORT_VERSION_REST_MS - 1, SHORT_VERSION_REST_MS, SHORT_VERSION_REST_MS * 3]) {
      for (const count of [shown - 4, shown - 3, shown - 2, shown]) {
        const tried_at = new Date(now.getTime() - ageMs).toISOString();
        const claimable = tried_at <= triedBefore && count <= triedCountAtMost;
        assert.equal(claimable, shortVersionDue({ tried_at, tried_reply_count: count }, shown, now), `${shown}/${ageMs}/${count}`);
      }
    }
  }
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
