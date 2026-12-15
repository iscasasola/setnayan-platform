/**
 * 🧵 How a thread and the feed are ordered (lib/article-thread.ts; Articles like Reddit · Stage 2, drawing 5 Dec 2026).
 *
 *   1 · the feed: New is newest first, Top is most Helpful (newest among equals), Hot weighs activity by age
 *   2 · the address word: old `newest`/`replies` links still open; anything else is the default
 *   3 · a thread: each reply followed by its answers; Best = most Helpful then oldest; New = newest
 *   4 · three levels drawn: a deeper answer draws at the third level; `answers` counts every answer under a reply
 *   5 · a reply whose parent is not served answers the post; a loop never hangs
 *   6 · a taken-down reply stays only as a marker over shown answers
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedSortOf, hotScore, MAX_DEPTH, pollPercents, sortFeed, takenDownToKeep, threadOrder, threadSortOf } from './article-thread';

const NOW = new Date('2026-12-06T12:00:00Z');
const at = (hoursAgo: number) => new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString();
const post = (id: string, helpful: number, replyCount: number, hoursAgo: number) => ({ id, helpful, replyCount, publishedAt: at(hoursAgo) });

test('1 · the feed: New, Top and Hot', () => {
  const rows = [post('old-loved', 40, 10, 72), post('fresh', 1, 0, 0.5), post('busy-today', 8, 6, 3), post('tie-older', 40, 0, 96)];
  assert.deepEqual(sortFeed(rows, 'new', NOW).map((r) => r.id), ['fresh', 'busy-today', 'old-loved', 'tie-older']);
  assert.deepEqual(sortFeed(rows, 'top', NOW).map((r) => r.id), ['old-loved', 'tie-older', 'busy-today', 'fresh']);
  assert.equal(sortFeed(rows, 'hot', NOW)[0]!.id, 'busy-today', 'busy right now beats loved three days ago');
  assert.ok(hotScore(rows[1]!, NOW) > 0, 'a brand-new post is never 0');
  assert.ok(hotScore({ helpful: 5, replyCount: 0, publishedAt: null }, NOW) < hotScore(rows[1]!, NOW), 'no date sinks');
  assert.deepEqual(rows.map((r) => r.id), ['old-loved', 'fresh', 'busy-today', 'tie-older'], 'the input is not reordered');
});

test('2 · the address word', () => {
  assert.equal(feedSortOf(undefined), 'hot');
  assert.equal(feedSortOf('newest'), 'new', 'an old shared link still opens as New');
  assert.equal(feedSortOf('replies'), 'hot');
  assert.equal(feedSortOf('top'), 'top');
  assert.equal(threadSortOf('new'), 'new');
  assert.equal(threadSortOf('nonsense'), 'best');
});

const r = (replyId: string, parentReplyId: string | null, helpful: number, hoursAgo: number) => ({
  replyId,
  parentReplyId,
  helpful,
  createdAt: at(hoursAgo),
});

test('3 · a thread reads each reply then its answers, in Best or New', () => {
  const replies = [r('a', null, 2, 5), r('b', null, 9, 4), r('a1', 'a', 0, 3), r('a2', 'a', 3, 2), r('b1', 'b', 0, 1)];
  assert.deepEqual(threadOrder(replies, 'best').map((p) => p.reply.replyId), ['b', 'b1', 'a', 'a2', 'a1']);
  assert.deepEqual(threadOrder(replies, 'new').map((p) => p.reply.replyId), ['b', 'b1', 'a', 'a2', 'a1']);
  const tie = [r('x', null, 1, 5), r('y', null, 1, 4)];
  assert.deepEqual(threadOrder(tie, 'best').map((p) => p.reply.replyId), ['x', 'y'], 'Best: oldest first among equals');
  assert.deepEqual(threadOrder(tie, 'new').map((p) => p.reply.replyId), ['y', 'x']);
});

test('4 · three levels drawn, and every answer counted', () => {
  const chain = [r('l0', null, 0, 6), r('l1', 'l0', 0, 5), r('l2', 'l1', 0, 4), r('l3', 'l2', 0, 3), r('l4', 'l3', 0, 2)];
  const placed = threadOrder(chain, 'best');
  assert.equal(MAX_DEPTH, 2);
  assert.deepEqual(placed.map((p) => p.depth), [0, 1, 2, 2, 2]);
  assert.deepEqual(placed.map((p) => p.answers), [4, 3, 2, 1, 0]);
});

test('5 · an answer whose parent is not served answers the post; a loop never hangs', () => {
  const placed = threadOrder([r('o', 'held-from-you', 0, 2), r('p', null, 0, 3)], 'best');
  assert.deepEqual(placed.map((p) => [p.reply.replyId, p.depth]), [['p', 0], ['o', 0]]);
  const self = threadOrder([r('s', 's', 0, 1)], 'best');
  assert.deepEqual(self.map((p) => p.reply.replyId), ['s']);
  const loop = threadOrder([r('m', 'n', 0, 1), r('n', 'm', 0, 2)], 'best');
  assert.equal(loop.length, 0, 'a loop has no way in from the post; it draws nothing rather than spinning');
});

test('6 · a taken-down reply stays only over shown answers', () => {
  const keep = takenDownToKeep([
    { replyId: 'gone-with-answers', parentReplyId: null, removed: true },
    { replyId: 'kept-answer', parentReplyId: 'gone-with-answers', removed: false },
    { replyId: 'gone-alone', parentReplyId: null, removed: true },
    { replyId: 'gone-over-gone', parentReplyId: null, removed: true },
    { replyId: 'gone-child', parentReplyId: 'gone-over-gone', removed: true },
  ]);
  assert.deepEqual([...keep].sort(), ['gone-with-answers']);
});

test('Stage 5 · the answer lifts its whole thread to the top; a right of reply sits first under its comment', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 5, h)).toISOString();
  const rows = [
    { replyId: 'a', parentReplyId: null, helpful: 9, createdAt: at(1) },
    { replyId: 'b', parentReplyId: null, helpful: 1, createdAt: at(2) },
    { replyId: 'b1', parentReplyId: 'b', helpful: 0, createdAt: at(3) },
    { replyId: 'b2', parentReplyId: 'b', helpful: 5, createdAt: at(4) },
    { replyId: 'shop', parentReplyId: 'b', helpful: 0, createdAt: at(5), rightOfReply: true },
  ];
  assert.deepEqual(threadOrder(rows, 'best').map((p) => p.reply.replyId), ['a', 'b', 'shop', 'b2', 'b1']);
  // The writer marked a nested reply: its top-level thread comes first, in Best and in New.
  assert.deepEqual(threadOrder(rows, 'best', 'b1').map((p) => p.reply.replyId), ['b', 'shop', 'b2', 'b1', 'a']);
  assert.equal(threadOrder(rows, 'new', 'b1')[0]!.reply.replyId, 'b');
  // An answer that is not in the list (taken down) changes nothing.
  assert.deepEqual(threadOrder(rows, 'best', 'gone').map((p) => p.reply.replyId), ['a', 'b', 'shop', 'b2', 'b1']);
});

test('Stage 5 · poll percents are whole, sum to 100, and are zero with no votes', () => {
  assert.deepEqual(pollPercents(3, []), [0, 0, 0]);
  assert.deepEqual(pollPercents(3, [{ choice: 0 }, { choice: 1 }, { choice: 2 }]), [34, 33, 33]);
  assert.deepEqual(pollPercents(2, [{ choice: 0 }, { choice: 0 }, { choice: 0 }, { choice: 1 }]), [75, 25]);
  assert.deepEqual(pollPercents(2, [{ choice: 5 }, { choice: 1 }]), [0, 100], 'a choice the poll does not have counts for nothing');
});
