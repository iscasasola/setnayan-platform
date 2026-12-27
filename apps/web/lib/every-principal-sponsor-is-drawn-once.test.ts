/** Every principal sponsor is drawn on the Sponsors page, once: in a walk, or under the walks with a way into one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseWalk, placeSponsors, walksFor } from './sponsor-walks';

type S = { id: string; pair_index: number | null; side: 'groom' | 'bride' | 'neutral' };
const s = (id: string, pair_index: number | null, side: S['side']): S => ({ id, pair_index, side });
const names = (w: { groom: S | null; bride: S | null } | undefined) => [w?.groom?.id ?? null, w?.bride?.id ?? null];

test('each sponsor stands in one place, or waits; nobody is left out', () => {
  const all = [s('either', 1, 'neutral'), s('ana', 1, 'groom'), s('ben', 2, 'bride'), s('second', 2, 'bride'), s('none', null, 'bride'), s('third', 1, 'neutral'), s('far', 40, 'groom')];
  const { walks, waiting } = placeSponsors(all, 4);
  assert.deepEqual(names(walks.get(1)), ['ana', 'either'], 'a side goes first, whoever has none takes what is left');
  assert.deepEqual(names(walks.get(2)), [null, 'ben']);
  assert.deepEqual(waiting.map((x) => x.id), ['second', 'none', 'third', 'far'], 'in the order they came');
  const drawn = [...walks.values()].flatMap((w) => [w.groom, w.bride]).filter(Boolean).length + waiting.length;
  assert.equal(drawn, all.length);
});

test('a sponsor is offered the walks with a place for them, and their own', () => {
  const all = [s('ana', 1, 'groom'), s('ben', 1, 'bride'), s('cy', 2, 'groom')];
  const { walks } = placeSponsors(all, 3);
  assert.deepEqual(walksFor(s('new', null, 'groom'), walks), [3]);
  assert.deepEqual(walksFor(s('new', null, 'bride'), walks), [2, 3]);
  assert.deepEqual(walksFor(s('new', null, 'neutral'), walks), [2, 3]);
  assert.deepEqual(walksFor(all[0]!, walks), [1, 3], 'the walk they stand in stays on the list');
});

test('a posted walk is a number, "none", or refused', () => {
  assert.equal(parseWalk('3'), 3);
  assert.equal(parseWalk('none'), null);
  for (const bad of ['', '0', '-1', '1.5', '100', 'x', null]) assert.equal(parseWalk(bad), undefined, String(bad));
});

test('the page counts what it draws in a slot, and says how many are not in a walk', () => {
  const page = readFileSync(join(__dirname, '../app/dashboard/[eventId]/sponsors/page.tsx'), 'utf8');
  assert.match(page, /const filledCount = sponsors\.length - waiting\.length;/);
  assert.match(page, /waiting\.map\(\(s\) => \(\s*<SponsorCard/);
});
