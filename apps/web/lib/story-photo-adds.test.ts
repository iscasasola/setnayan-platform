/**
 * A BOOKED SUPPLIER ADDS TO THE STORY FOR 30 DAYS AFTER THE EVENT (owner 20 Dec 2026: "…and adding photos will work for
 * 30 days after the event"). The days are the guests' own gate (`afterTheDayAdds`); page, client card and save ask it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { afterTheDayAdds } from './after-the-day-adds';
import { stripComments } from './strip-comments';
import { storyAdds, storyAddsClosedWords, storyAddsOpensWords, storyAddsRefusal, storyAddsUntilWords } from './story-photo-adds';

const NOW = Date.parse('2027-01-05T00:00:00+08:00');
const gate = (todayISO: string, o: { end?: string; date?: string | null; archived?: boolean } = {}) =>
  afterTheDayAdds({ eventDate: o.date === undefined ? '2026-12-18' : o.date, eventDatePrecision: 'day', eventEndDate: o.end, archived: o.archived, todayISO });
const ask = (g: ReturnType<typeof gate>, o: Partial<{ booked: boolean; confirmed: boolean; disputed: boolean }> = {}) =>
  storyAdds({ gate: g, booked: true, confirmed: false, disputed: false, ...o });

test('open from the day after the event to day 30, without waiting to be marked complete', () => {
  assert.equal(ask(gate('2026-12-18')), 'early');
  assert.equal(ask(gate('2026-12-19')), 'open');
  assert.equal(ask(gate('2027-01-17')), 'open');
  assert.equal(ask(gate('2027-01-18')), 'closed');
  assert.equal(ask(gate('2027-01-18'), { confirmed: true }), 'closed');
});

test('counted from the last day of an event of several days', () => {
  assert.equal(ask(gate('2026-12-19', { end: '2026-12-20' })), 'early');
  assert.equal(ask(gate('2026-12-21', { end: '2026-12-20' })), 'open');
  assert.equal(ask(gate('2027-01-19', { end: '2026-12-20' })), 'open');
  assert.equal(ask(gate('2027-01-20', { end: '2026-12-20' })), 'closed');
});

test('only a booking opens it; a reported problem freezes it; before the day a confirmed service still opens it', () => {
  assert.equal(ask(gate('2026-12-20'), { booked: false }), 'early');
  assert.equal(ask(gate('2026-12-20'), { disputed: true, confirmed: true }), 'frozen');
  assert.equal(ask(gate('2026-12-10'), { confirmed: true }), 'open');
  assert.equal(ask(gate('2026-12-20', { archived: true }), { confirmed: true }), 'closed');
  assert.equal(ask(gate('2026-12-20', { date: null })), 'early');
  assert.equal(ask(gate('2026-12-20', { date: null }), { confirmed: true }), 'open');
});

test('the words name the last day, and say it has closed after it', () => {
  assert.equal(storyAddsUntilWords(gate('2026-12-20'), NOW), 'You can add until Sunday, 17 January.');
  assert.equal(storyAddsClosedWords(gate('2027-01-18'), NOW), 'Adding closed on Sunday, 17 January.');
  assert.equal(storyAddsClosedWords(gate('2026-12-20', { archived: true }), NOW), 'Photos and clips can no longer be added.');
  assert.match(String(storyAddsOpensWords(gate('2026-12-10'), NOW)), /once the event is over, for 30 days after Friday, 18 December/);
  assert.equal(storyAddsOpensWords(gate('2026-12-20', { date: null })), null);
  assert.match(storyAddsRefusal('closed', gate('2027-01-18')), /^Adding closed on /);
});

test('the save, the page and the client card ask the same answer; removing is never closed', () => {
  const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
  const dir = 'app/vendor-dashboard/clients/[eventId]/editorial-media/';
  const actions = read(`${dir}actions.ts`);
  const [submit, remove] = actions.split('export async function deleteVendorEditorialMedia');
  assert.match(submit!, /if \(adds !== 'open'\) return \{ ok: false, error: storyAddsRefusal\(adds, gate\) \};[\s\S]*\.insert\(payload\)/);
  assert.doesNotMatch(remove!, /adds|getEditorialEligibility/);
  // A booking, or the hosts' accepted credit ("They worked our event"), and in both cases only while the days say so.
  assert.match(read(`${dir}page.tsx`), /const mayUse = \(adds === 'open' \|\| adds === 'closed'\) && Boolean\(eligibility\.eventVendorId \?\? eligibility\.creditId\);/);
  assert.match(submit!, /if \(!eventVendorId && !creditId\) \{\s*return \{\s*ok: false/);
  const client = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(client, /editorialEligibility\.isRecommendedPick && editorialEligibility\.adds === 'open' \?/);
  assert.doesNotMatch(client, /editorialEligibility\.eligible/);
  assert.match(read('lib/editorial-vendor-media.ts'), /\.select\(AFTER_THE_DAY_ADD_COLUMNS\)/);
});
