import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { coverMoment, fromTheDay, guestsArriveSource, guestsArriveTime, guestsArriveWrite, type ArriveBlock } from './guests-arrive';

/** 📅 A part planned for an earlier day never lends its time to the event's own date (reported from a lab, 2 Jan 2027). */
const DAY = '2026-12-19';
const block = (block_id: string, label: string, start_at: string, block_type = 'ceremony'): ArriveBlock => ({
  block_id, label, start_at, block_type, end_at: null, is_public: true, sort_order: 10, parent_block_id: null, audience: null, visibility: null, time_tba: false,
});
const portraits = block('p', 'Family portraits', '2026-12-18T01:00:00.000Z', 'pre_ceremony');
const arrive = block('a', 'Guests arrive', '2026-12-19T13:00:00.000Z', 'pre_ceremony');
const ceremony = block('c', 'Ceremony', '2026-12-19T14:00:00.000Z');
const ALL = [portraits, arrive, ceremony];

test('the cover and the guests’ arrival skip a part of an earlier day', () => {
  assert.equal(coverMoment(ALL)?.label, 'Family portraits', 'precondition: without the rule the earlier part leads');
  const day = fromTheDay(ALL, DAY);
  assert.equal(coverMoment(day)?.label, 'Guests arrive');
  assert.equal(guestsArriveTime(day), '1:00 PM');
  assert.equal(guestsArriveSource(fromTheDay([portraits, ceremony], DAY))?.moment.label, 'Ceremony');
});

test('setting the guests’ time never moves the rehearsal', () => {
  const w = guestsArriveWrite({ blocks: fromTheDay(ALL, DAY), hhmm: '13:30', eventDate: DAY });
  assert.ok(w.kind === 'update' && w.fields.block_id === 'a' && w.fields.start_at === `${DAY}T13:30`);
});

test('a later day of the event counts; no known day, or nothing on it yet, leaves the programme alone', () => {
  const dayTwo = block('d', 'Day two', '2026-12-20T09:00:00.000Z');
  assert.deepEqual(fromTheDay([portraits, dayTwo], DAY), [dayTwo]);
  assert.equal(fromTheDay(ALL, null), ALL);
  assert.equal(fromTheDay(ALL, '2027-03-01'), ALL, 'the date moved first: the times stay until the schedule follows');
});

test('every reader of the guests’ time asks for the day’s own programme', () => {
  for (const p of [
    'app/[slug]/_components/site-body.tsx', 'app/[slug]/page.tsx', 'app/[slug]/find-seat/page.tsx', 'lib/guest-reminder-emails.ts',
    'lib/pass-card.server.ts', 'app/dashboard/[eventId]/details/page.tsx', 'app/dashboard/[eventId]/schedule/page.tsx',
    'app/dashboard/[eventId]/studio/mood-board/_components/mood-board-editor.tsx',
  ]) assert.match(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), /\bfromTheDay\(/, p);
});
