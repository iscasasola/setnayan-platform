/**
 * 🎉 A PER-HEAD SERVICE COUNTS ONLY THE GUESTS GOING TO THE PARTS IT SERVES (owner 30 Nov 2026, "Yes, follow parts";
 * migration 20271370951016; SQL half: tests/db/a-supplier-counts-the-parts-it-serves.db.test.ts).
 *   1. no part named = today's count, exactly (the rule sheet and the supplier read the same arithmetic);
 *   2. naming parts leaves out a guest who counts for none of them — and counts anyone who counts for any;
 *   3. a guest whose parts were not read is never left out (a refused read can never shrink a quote);
 *   4. the parts ride beside roles and groups: ticks round-trip, "Everyone attending" keeps them;
 *   5. the save writes `chapter_ids` and nothing about a price; the supplier is told part NAMES.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_ATTENDING, countFor, isOutsideParts, keysOfRule, ruleOfKeys, servesWords, type RosterEntry } from './supplier-count';
import { stripComments } from './strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));
const roster: RosterEntry[] = [
  { r: ['guest'], g: [], t: [], c: ['cer', 'rec'] },
  { r: ['guest'], g: [], t: [], c: ['cer'] }, // said no to the reception
  { r: ['guest'], g: [], t: [], c: ['rec'] },
  { r: ['guest'], g: [], t: [] }, // parts not read
];

test('1-3 · parts narrow the count; no parts is today’s; an unread guest is never left out', () => {
  assert.deepEqual(countFor(roster, ALL_ATTENDING, 'x'), { attending: 4, notCounted: 0, outsideRule: 0, counted: 4 });
  const reception = ruleOfKeys('all', ['p:rec']);
  assert.deepEqual(countFor(roster, reception, 'x'), { attending: 4, notCounted: 0, outsideRule: 1, counted: 3 });
  assert.equal(countFor(roster, ruleOfKeys('all', ['p:cer', 'p:rec']), 'x').counted, 4, 'either part counts a guest once');
  assert.equal(isOutsideParts(reception, undefined), false);
});

test('4 · parts ride beside roles and groups', () => {
  const rule = ruleOfKeys('only', ['r:principal_sponsors', 'g:abc', 'p:rec']);
  assert.deepEqual(rule.chapterIds, ['rec']);
  assert.deepEqual(keysOfRule(rule).filter((k) => k.startsWith('p:')), ['p:rec']);
  assert.deepEqual(ruleOfKeys('all', ['r:principal_sponsors']), ALL_ATTENDING, 'no parts: the old rule, byte for byte');
  assert.deepEqual(ruleOfKeys('all', ['p:rec']).chapterIds, ['rec'], '"Everyone attending" keeps the parts the service serves');
  assert.equal(servesWords(['Cocktails', 'Reception']), 'Cocktails and Reception');
});

test('5 · the save writes the parts, no price; the supplier’s tile names the parts', () => {
  const action = read('app/dashboard/[eventId]/vendors/_actions/count-rule.ts');
  assert.match(action, /chapter_ids: rule\.chapterIds \?\? \[\]/);
  assert.doesNotMatch(action, /centavos|price_php|total_cost|amount/i);
  const tile = read('app/vendor-dashboard/clients/[eventId]/_components/supplier-count-tile.tsx');
  assert.match(tile, /Parts you serve/);
  assert.match(read('lib/supplier-count.server.ts'), /chapters: \(d\.chapters as string\[\] \| undefined\) \?\? \[\]/);
  const sheet = read('app/dashboard/[eventId]/vendors/_components/booked-count-rule.tsx');
  assert.match(sheet, /keys: mode === 'all' \? keys\.filter\(\(k\) => k\.startsWith\('p:'\)\) : keys/, '“Everyone attending” would drop the parts');
});
