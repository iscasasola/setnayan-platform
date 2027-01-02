import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { callTimeStillAhead } from './call-time-still-ahead';
import { ownPartsAhead } from './day-program-tiles';
import type { RunOfShowBlock, RunState } from './run-of-show';
import { stripComments } from './strip-comments';
import { resolveModules } from './vendor-dayof-modules';

const src = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
const part = (block_id: string, at: string, run_state: RunState) => ({ block_id, label: block_id, start_at: `2027-01-02T${at}:00+00:00`, run_state, sort_order: 1, parent_block_id: null }) as RunOfShowBlock;

test('a suggested call time is offered only while it can be kept: a wall clock at the venue', () => {
  const three = '2027-01-02T15:00:00.000Z'; // three in the afternoon, Manila
  assert.equal(callTimeStillAhead(three, Date.parse('2027-01-02T06:59:00Z')), true);
  assert.equal(callTimeStillAhead(three, Date.parse('2027-01-02T07:00:00Z')), false);
  assert.equal(callTimeStillAhead('soon', 0), false);
  assert.match(src('app/vendor-dashboard/clients/[eventId]/page.tsx'), /!supplierPart\.timesBy && callTimeStillAhead\(callTime\.call_time\) \?/);
});

test('the day page names the shop’s own part: the one that runs, else the next to come', () => {
  const program = [part('cake', '19:30', 'upcoming'), part('merienda', '15:00', 'done'), part('dinner', '18:00', 'upcoming'), part('rite', '16:30', 'live')];
  assert.deepEqual(ownPartsAhead(program, ['cake', 'dinner', 'merienda']).map((b) => b.label), ['dinner', 'cake']);
  assert.deepEqual(ownPartsAhead(program, ['rite']).map((b) => b.label), ['rite']);
  assert.deepEqual(ownPartsAhead(program, []), []);
  assert.deepEqual(ownPartsAhead(program, null), [], 'not read: nothing is said');
});

test('the tool list starts with the shop’s own trade, and no tool is taken away', () => {
  const caterer = resolveModules(['catering'], null, null);
  const own = caterer.filter((m) => m.ownTrade).map((m) => m.id);
  assert.ok(own.includes('run_of_show') && own.includes('pax_headcount'));
  assert.ok(caterer.some((m) => !m.ownTrade), 'nothing is folded');
  assert.ok(caterer.filter((m) => !m.ownTrade).every((m) => m.alwaysAvailable && !m.defaultOn));
  const list = src('app/vendor-dashboard/on-the-day/_components/module-configurator.tsx');
  assert.match(list, /modules\.filter\(\(m\) => !folded\.has\(m\.id\)\)\.map\(row\)/);
  assert.match(list, /modules\.filter\(\(m\) => folded\.has\(m\.id\)\)\.map\(row\)/);
  assert.match(list, /m\.ownTrade === false && !m\.enabled/, 'a tool that is on stands above the fold');
});

test('the card says Today on the day, and the chat’s words fit every event', () => {
  const card = src('app/_components/vendor-event-day-prep-cta.tsx');
  assert.match(card, /today \? 'Today' : 'Event day soon'/);
  for (const f of ['app/_components/vendor-event-day-prep-cta.tsx', 'lib/payment-history.ts']) assert.doesNotMatch(src(f), /this couple|[Tt]he couple has/);
});

test('the page reads whose part it is for the shop it opened for, and hands it on', () => {
  const page = src('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx');
  assert.match(page, /readOwnParts\(createAdminClient\(\), eventId, profile\.vendor_profile_id\)/);
  assert.match(page, /ownParts=\{ownParts\}/);
  assert.ok(page.indexOf('if (!booking) redirect(notYet);') < page.indexOf('readOwnParts('), 'the booking is asked first');
});
