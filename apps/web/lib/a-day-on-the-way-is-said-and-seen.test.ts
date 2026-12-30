/**
 * a-day-on-the-way-is-said-and-seen.test.ts — a couple who starts with only a month and picks the day on the way:
 *   1 · a day the seat would refuse (full, closed, held) is never ranked as free, for a booked supplier and for any other;
 *   2 · every door that ranks days asks that one question, never the blocked days alone;
 *   3 · Home says the month it knows, and asks for the day;
 *   4 · the day's calendar opens at the event's month;
 *   5 · a refused pick is brought into view;
 *   6 · a sheet stands on the phone's keyboard and may fill what is still seen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { buildScheduleMatrix } from './schedule-matrix';
import { composeHomeControl, countdownTile } from '../app/dashboard/[eventId]/_components/home-control-faces';
import { helpMonthOf } from './help-me-choose';
import { eventTodayNumbers } from './event-today';
import { fixtureControl } from './home-control-fixture';
import { CalendarGrid } from '../app/_components/calendar';

(globalThis as unknown as { React: unknown }).React = React;
const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const D = 'app/dashboard/[eventId]/';

test('1 · a booked supplier is asked by its seat, any other by its calendar — a full day is "booked" for both', async () => {
  const pick = (key: string, confirmed: boolean) => ({ key, category: key, name: key, marketplaceVendorId: `p-${key}`, rank: 1, confirmed });
  const m = await buildScheduleMatrix(
    { admin: {} as SupabaseClient, eventDate: '2027-07-01', precision: 'month', picks: [pick('booked', true), pick('priced', false)] },
    {
      // The shop's calendar refuses the 3rd for both; the booked line's own seat is refused on the 10th only.
      truth: async () => new Map(['p-booked', 'p-priced'].map((id) => [id, { set: true, refused: new Set(['2027-07-03']) }])),
      refusedLines: async () => new Map([['booked', new Set(['2027-07-10'])]]),
    },
  );
  const state = (day: string, key: string) => m.dates.find((d) => d.dateKey === day)!.categories.flatMap((c) => c.vendors).find((v) => v.key === key)!.state;
  assert.equal(state('2027-07-03', 'priced'), 'booked');
  assert.equal(state('2027-07-10', 'priced'), 'open');
  assert.equal(state('2027-07-03', 'booked'), 'open', 'a booked supplier was judged by the shop’s calendar, which counts this event’s own seat');
  assert.equal(state('2027-07-10', 'booked'), 'booked');
});

test('2 · every door that ranks days asks the seat’s question', () => {
  for (const f of [`${D}vendors/_actions/fact-sheet.ts`, `${D}find-date/page.tsx`, `${D}launch/_components/details-your-event-load.tsx`]) {
    const src = code(f);
    assert.match(src, /withoutWhoSaidNo\(supabase, eventId, vendors\)[\s\S]*buildScheduleMatrix\([\s\S]{0,200}askTheirDays\(admin, eventId, (asked|vendors)\)/, `${f} ranks days by the blocked ones only`);
  }
  const candidates = code(`${D}date-selection/page.tsx`);
  assert.match(candidates, /readTheirDays\(admin, eventId, vendors,/);
  assert.doesNotMatch(candidates, /getBatchVendorAvailableDays/);
  // Unread is "to confirm", never "free".
  assert.match(candidates, /read \? stateOnDay\(v, dateKey, read\) : 'unknown'/);
  const one = code('lib/picks-on-days.server.ts');
  assert.match(one, /linesRefusedOn\(admin, eventId, vendors\.filter\(isBooked\), days\)/);
  assert.match(one, /readCalendarTruth\(\{ admin, supplierIds: ids, days \}\)/);
});

test('3 · Home says the month it knows and asks for the day; with no date at all it still says so', () => {
  const control = (eventDate: string | null, precision: string | null, months: string[] | null = null) =>
    composeHomeControl({
      eventId: 'e1', next: fixtureControl('e1').next, days: { value: '—', label: 'no date yet' }, daysN: null, eventDate, precision, months,
      venueName: null, needs: { guestList: true, suppliers: true }, roster: null, money: 'hidden', ledger: null, hub: null, suppliers: null, checklist: null,
    });
  const month = control('2027-07-01', 'month');
  assert.equal(countdownTile(month, { target: 'count' } as never).faces[0]!.big, 'July 2027');
  assert.equal(countdownTile(month, { target: 'count' } as never).faces[0]!.action!.label, 'Pick the day');
  const days = eventTodayNumbers(month).find((x) => x.key === 'days')!;
  assert.deepEqual([days.value, days.label, days.short], ['Jul 2027', 'pick the day', 'Jul 2027']);
  assert.equal(days.words, 'July 2027', 'the wide line says it whole');
  const none = control(null, null);
  assert.equal(countdownTile(none, { target: 'count' } as never).faces[0]!.big, 'No date yet');
  assert.equal(eventTodayNumbers(none).find((x) => x.key === 'days')!.value, 'No date');
  // A third of a 360 px phone: two months by name, more by their number.
  const tile = (months: string[]) => { const x = eventTodayNumbers(control(null, 'year', months)).find((d) => d.key === 'days')!; return [x.value, x.label]; };
  assert.deepEqual(tile(['2027-09-01']), ['Sep 2027', 'pick the day']);
  assert.deepEqual(tile(['2027-02-01', '2027-04-01']), ['Feb or Apr', 'pick the day']);
  assert.deepEqual(tile(['2027-02-01', '2027-04-01', '2027-05-01']), ['3 months', 'to pick from']);
  // "Some months" at sign-up keeps the months and no date at all.
  assert.equal(countdownTile(control(null, 'year', ['2027-07-01']), { target: 'count' } as never).faces[0]!.big, 'July 2027');
  assert.equal(countdownTile(control(null, 'year', ['2027-07-01', '2027-08-01']), { target: 'count' } as never).faces[0]!.big, 'Jul · Aug 2027');
  const reader = code('lib/event-today-read.server.ts');
  assert.match(reader, /HOME_EVENT_COLUMNS =\s*'[^']*\bdate_mode, date_months\b/);
  assert.match(reader, /months: str\('date_mode'\) === 'months' \? /);
  assert.match(code('lib/event-today-read.server.ts'), /precision: str\('event_date_precision'\)/, 'Home is not told how much of the date is known');
});

test('4 · the day’s calendar opens at the event’s month while there is no day', () => {
  const html = renderToStaticMarkup(React.createElement(CalendarGrid, { value: null, startAt: '2027-07-01', today: '2026-12-29', onPick: () => {} }));
  assert.match(html, /data-calendar-month="2027-07"/);
  assert.match(code('app/_components/form-row-date.tsx'), /<CalendarGrid [^>]*startAt=\{startAt\}/);
  const sheets = code(`${D}vendors/_components/fact-sheets.tsx`);
  assert.match(sheets, /const openAt = shown\.date \?\?/);
  assert.equal((sheets.match(/startAt=\{openAt\}/g) ?? []).length, 2, 'the day and the last day');
});

test('4b · "Help me choose" opens on a month the couple already named, and asks only when none is known', () => {
  assert.equal(helpMonthOf(null, '2027-07-01', null), '2027-07');
  assert.equal(helpMonthOf(null, null, null), null);
  assert.match(code(`${D}vendors/_actions/fact-sheet.ts`), /helpMonthOf\(input\.month, date \?\? \(live\.date_mode === 'months' \? \(cleanDateMonths\(live\.date_months\)\[0\] \?\? null\) : null\), precision\)/);
});

test('5 · a refused pick is brought into view, each time', () => {
  assert.match(code(`${D}launch/_components/details-date-clash.tsx`), /useEffect\(\(\) => \{\s*if \(box\.current\) revealAboveChrome\(box\.current\);\s*\}, \[clash\]\);[\s\S]*<div ref=\{box\} role="alert"/);
});

test('6 · while the keyboard is up a phone sheet stands on it and may fill what is still seen', () => {
  const src = code('app/_components/sheet.tsx');
  assert.match(src, /const typing = kb\.open && !full;/);
  for (const at of ['lg', 'tab']) assert.ok(src.includes(`typing: 'max-${at}:mb-[var(--sheet-kb-b)] max-${at}:max-h-[var(--sheet-kb-h)]'`), at);
  assert.match(src, /'--sheet-kb-b': `\$\{Math\.round\(kb\.bottom\)\}px`, '--sheet-kb-h': `\$\{Math\.round\(kb\.height\) - 48\}px`/);
});
