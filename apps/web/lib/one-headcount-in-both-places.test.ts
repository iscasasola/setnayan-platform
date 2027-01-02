import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agreedRows } from './agreed-now';
import { sheetCountWords } from './headcount-words';
import { stripComments } from './strip-comments';
import { SEATS_NOT_SHARED, partReadOutcome } from './vendor-part-read';
import { ruleCount, type Metrics, type PortionRule } from '../app/vendor-dashboard/clients/[eventId]/production-sheet/production-sheet-model';

const M: Metrics = {
  as_of: null,
  event_date: null,
  finality: { is_provisional: false, responded_pct: 0.7, pending: 5, maybe: 3 },
  headcount_scenarios: { confirmed: 15, expected: 18, ceiling: 23 },
  invited: 23,
  declined: 0,
  meal_counts: { beef: 9, fish: 6 },
  per_block_headcount: { reception: { confirmed: 14, expected: 16, ceiling: 20 } },
  dietary_restriction_count: 0,
};
const rule = (o: Partial<PortionRule>): PortionRule => ({
  rule_id: 'r', label: 'Rice', unit: 'kg', qty_per_guest: 0.2, applies_to_meals: null, applies_to_block: null, headcount_basis: 'confirmed', waste_factor_pct: 0, ...o,
});
const words = (o: Partial<Parameters<typeof sheetCountWords>[0]>) => sheetCountWords({ locked: null, saidYes: 15, stillAnswering: false, pending: 5, maybe: 3, ...o });

test('a locked count and the yeses so far are named for what they are, on the sheet and in the chat', () => {
  assert.deepEqual(words({ locked: 40 }), { words: '40 locked · 15 said yes so far', settled: true });
  const row = (finalPax: number | null, saidYes: number | null) =>
    agreedRows({
      viewerUserId: 'u', quotes: [], changes: null, meetings: [], names: new Map(), booking: { isBooked: true, declined: false }, quoteBy: '', perGuest: null,
      event: { eventDate: null, estimatedPax: 50, finalPax, saidYes },
    } as never).find((r) => r.key === 'guest_count')!;
  assert.deepEqual([row(40, 15).label, row(40, 15).value], ['Guest count · locked', words({ locked: 40 }).words]);
  assert.equal(row(40, null).value, '40 locked');
  assert.deepEqual([row(null, null).label, row(null, null).value], ['Guest count · estimate', '50 guests']);
});

test('a list that is not locked is never called final, and an unread lock is not called open', () => {
  assert.deepEqual(words({}), { words: '15 said yes so far · the hosts haven’t locked the list yet', settled: false });
  assert.equal(words({ locked: undefined }).words, '15 said yes so far');
  assert.match(words({ stillAnswering: true }).words, /^Provisional/);
  for (const w of [words({}), words({ locked: undefined }), words({ locked: 40 }), words({ stillAnswering: true })]) assert.doesNotMatch(w.words, /final/i);
});

test('every portion rule keeps the count it was set to; only its line says what it counts', () => {
  const all = (['confirmed', 'expected', 'ceiling'] as const).map((headcount_basis) => ruleCount(rule({ headcount_basis }), M));
  assert.deepEqual(all.map((r) => r.count), [15, 18, 23]);
  assert.deepEqual(all.map((r) => r.basisNote), ['All guests · said yes', 'All guests · said yes + maybe', 'All guests · said yes + maybe + no answer yet']);
  const part = (['confirmed', 'expected', 'ceiling'] as const).map((headcount_basis) => ruleCount(rule({ headcount_basis, applies_to_block: 'reception' }), M).count);
  assert.deepEqual(part, [14, 16, 20]);
  const meals = ruleCount(rule({ headcount_basis: 'ceiling', applies_to_meals: ['beef', 'fish'] }), M);
  assert.deepEqual([meals.count, meals.basisNote], [15, 'Beef + Fish · said yes']);
});

test('the seats page says in place that the seats are not shared yet, and only that refusal stays on the page', () => {
  const page = stripComments(readFileSync(new URL('../app/vendor-dashboard/clients/[eventId]/seat-plan/page.tsx', import.meta.url), 'utf8'));
  const said = page.indexOf('if (error?.message === SEATS_NOT_SHARED) return <SeatPlanNotShared');
  const bounce = page.indexOf("if (outcome === 'gate') redirect(");
  assert.ok(said > 0 && bounce > said);
  assert.equal(SEATS_NOT_SHARED, 'not_published');
  assert.equal(partReadOutcome({ code: '42501' }, null), 'gate');
});
