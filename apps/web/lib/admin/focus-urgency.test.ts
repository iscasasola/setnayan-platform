/**
 * focus-urgency.test.ts — admin Focus by urgency (Today v3 part 4, owner 19 Nov 2026 "this applies to admin and
 * supplier's today"). SABOTAGE (each seen red once): `due-soon` given no level → 1 red · the red check dropped from
 * `splitFocusPutOffs` → 3 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { focusItemDue, focusLevel, orderFocusRows, splitFocusPutOffs } from './focus-urgency';
import { readFileSync } from 'node:fs';

test('1 · a level only from the queue clock, always with a word', () => {
  assert.deepEqual(focusLevel('overdue'), { level: 'red', word: 'Overdue' });
  assert.deepEqual(focusLevel('due-soon'), { level: 'amber', word: 'Soon' });
  for (const s of ['ok', 'clear', 'unknown'] as const) assert.equal(focusLevel(s), null);
});

test('2 · one list: red, then amber, then the rest, stable', () => {
  const r = (key: string, l: 'red' | 'amber' | null) => ({ key, level: l ? focusLevel(l === 'red' ? 'overdue' : 'due-soon') : null });
  assert.deepEqual(orderFocusRows([r('a', null), r('b', 'amber'), r('c', 'red'), r('d', null), r('e', 'red')]).map((x) => x.key), ['c', 'e', 'b', 'a', 'd']);
});

test('3 · put off for this admin — never a red one; unread holds nothing off', () => {
  const rows = [{ key: 'p:1', level: focusLevel('overdue') }, { key: 'p:2', level: null }];
  const s = splitFocusPutOffs(rows, new Set(['p:1', 'p:2']));
  assert.deepEqual(s.now.map((x) => x.key), ['p:1'], 'an overdue item was hidden');
  assert.deepEqual(s.tomorrow.map((x) => x.key), ['p:2']);
  assert.equal(splitFocusPutOffs(rows, null).tomorrow.length, 0);
});

test('4 · an item in a late list is held to the clock from its own arrival (admin walk, 24 Dec 2026)', () => {
  const now = Date.parse('2026-12-24T01:00:00Z');
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  assert.equal(focusItemDue(hoursAgo(0.4), 24, 'overdue', now), 'ok', 'a message 22 minutes old was called Overdue');
  assert.equal(focusItemDue(hoursAgo(20), 24, 'overdue', now), 'due-soon');
  assert.equal(focusItemDue(hoursAgo(25), 24, 'overdue', now), 'overdue');
  assert.equal(focusItemDue(hoursAgo(900), null, 'ok', now), 'ok', 'a list with no clock is never late');
  // No time on record: the list's own word stands, so nothing late is made to look calm.
  assert.equal(focusItemDue(null, 24, 'overdue', now), 'overdue');
  assert.equal(focusItemDue('not a date', 24, 'overdue', now), 'overdue');
});

test('5 · a shop is late from when it sent its papers, not from its first upload', () => {
  const src = readFileSync(new URL('./queue-counts.ts', import.meta.url), 'utf8');
  const verify = src.slice(src.indexOf("key: 'verify'"), src.indexOf("key: 'payments'"));
  assert.match(verify, /tsCol: 'submitted_at'/);
});
