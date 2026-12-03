/**
 * lib/photo-select.test.ts — ✋ the select machine's pure rules (owner 3 Dec 2026, long-press select): a run picks in
 * reading order and dragging back unpicks, a tap toggles, the counts say "all 8" / "6 of 8", and the one line above
 * the bar says why the rest are left alone — or nothing when nothing is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_SLOP_PX, PHOTO_HOLD_MS, countWords, pickedInOrder, rangeIds, toggled, whyLine, withRun } from './photo-select';

const ORDER = ['a', 'b', 'c', 'd', 'e', 'f'];

test('the hold is half a second and a 10 px move is a scroll — the approved figures', () => {
  assert.equal(PHOTO_HOLD_MS, 500);
  assert.equal(HOLD_SLOP_PX, 10);
});

test('a run is every photo between the two ends, in reading order, either direction', () => {
  assert.deepEqual(rangeIds(ORDER, 'b', 'e'), ['b', 'c', 'd', 'e']);
  assert.deepEqual(rangeIds(ORDER, 'e', 'b'), ['b', 'c', 'd', 'e']);
  assert.deepEqual(rangeIds(ORDER, 'c', 'c'), ['c']);
  assert.deepEqual(rangeIds(ORDER, 'c', 'zz'), [], 'an end that is not on the grid picks nothing');
});

test('a run adds over what was picked, and a run started on a picked photo takes them off', () => {
  const base = new Set(['a']);
  assert.deepEqual([...withRun(base, ['c', 'd'], true)].sort(), ['a', 'c', 'd']);
  assert.deepEqual([...withRun(new Set(['a', 'c', 'd']), ['c', 'd'], false)].sort(), ['a']);
  assert.deepEqual([...base], ['a'], 'the base is never changed in place');
});

test('a tap toggles one; the picks read in the grid order', () => {
  assert.deepEqual([...toggled(new Set(['a']), 'b')].sort(), ['a', 'b']);
  assert.deepEqual([...toggled(new Set(['a', 'b']), 'a')], ['b']);
  assert.deepEqual(pickedInOrder(ORDER, new Set(['e', 'a', 'c'])), ['a', 'c', 'e']);
});

test('each button counts what it really changes', () => {
  assert.equal(countWords(8, 8), 'all 8');
  assert.equal(countWords(6, 8), '6 of 8');
  assert.equal(countWords(0, 8), '0 of 8');
});

type P = { id: string; why: string };
const reason = (p: P) => ({ key: p.why, words: (n: number) => `${n} ${p.why}` });
const items: P[] = [
  { id: '1', why: 'ok' },
  { id: '2', why: 'Event Hub file' },
  { id: '3', why: 'hidden' },
];

test('the line: nothing when every button takes every photo', () => {
  const all = [{ key: 'save', label: 'Save', can: items, total: 3 }, { key: 'delete', label: 'Delete', can: items, total: 3 }];
  assert.equal(whyLine(items, all, (p) => p.id, reason), null);
});

test('the line: "can only be saved" when Save is the only button that takes the rest', () => {
  const acts = [
    { key: 'save', label: 'Save', can: items, total: 3 },
    { key: 'delete', label: 'Delete', can: [items[0]!], total: 3 },
  ];
  assert.equal(whyLine(items, acts, (p) => p.id, reason), '2 can only be saved: 1 Event Hub file, 1 hidden.');
});

test('the line: "left alone by some buttons" otherwise; one button (the wall) gives the reasons alone', () => {
  const acts = [
    { key: 'save', label: 'Save', can: [items[0]!, items[1]!], total: 3 },
    { key: 'delete', label: 'Delete', can: [items[0]!], total: 3 },
  ];
  assert.equal(whyLine(items, acts, (p) => p.id, reason), '2 are left alone by some buttons: 1 Event Hub file, 1 hidden.');
  assert.equal(whyLine(items, [{ key: 'save', label: 'Save', can: [items[0]!], total: 3 }], (p) => p.id, reason), '1 Event Hub file, 1 hidden.');
});
