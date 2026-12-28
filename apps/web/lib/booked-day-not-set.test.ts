/**
 * 📅 "Booked, day not set yet: <names>" — a booking with only a month takes no day of the calendar, so the shop reads it
 * over that month and above its yes to another ask in the same month.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookedDayNotSetLine } from '../app/_components/booked-day-not-set-line';
import { bookedDayNotSet, bookedDayNotSetLine } from './booked-day-not-set';

(globalThis as unknown as { React: unknown }).React = React; // the runner compiles JSX to React.createElement

const row = (event_id: string, over: Record<string, unknown> = {}) => ({
  event_id, status: 'contracted', display_name: `Event ${event_id}`, event_date: '2027-07-01', event_date_precision: 'month', ...over,
});

test('only a booked event with a month and no day, once for each event', () => {
  assert.deepEqual(
    bookedDayNotSet([
      row('b'),
      row('a'),
      row('a', { status: 'deposit_paid' }),
      row('asked', { status: 'shortlisted' }),
      row('day', { event_date: '2027-07-18', event_date_precision: 'day' }),
      row('year', { event_date: '2027-01-01', event_date_precision: 'year' }),
      row('none', { event_date: null }),
      row('june', { event_date: '2027-06-01', display_name: '  ' }),
    ]),
    [
      { month: '2027-06', name: 'A client' },
      { month: '2027-07', name: 'Event a' },
      { month: '2027-07', name: 'Event b' },
    ],
  );
});

test('the words, and nothing when there is nobody or it was not read', () => {
  assert.equal(bookedDayNotSetLine(['Ana & Marco', 'Lea']), 'Booked, day not set yet: Ana & Marco, Lea');
  assert.equal(bookedDayNotSetLine([]), null);
  assert.equal(bookedDayNotSetLine(null), null);
  assert.match(renderToStaticMarkup(createElement(BookedDayNotSetLine, { names: ['Lea'] })), /Booked, day not set yet: Lea/);
  assert.equal(renderToStaticMarkup(createElement(BookedDayNotSetLine, { names: [] })), '');
});

test('every yes reads it: the client page, the chat and its full-screen ask, and Today; and the month', () => {
  const src = (p: string) => readFileSync(new URL(`../app/vendor-dashboard/${p}`, import.meta.url), 'utf8');
  for (const p of ['clients/[eventId]/page.tsx', 'messages/[threadId]/page.tsx']) {
    const mounts = src(p).split('<LockRequestAnswer').slice(1);
    assert.ok(mounts.length > 0, p);
    for (const m of mounts) assert.match(m.slice(0, m.indexOf('/>')), /dayNotSet=\{/, p);
  }
  const panel = src('clients/[eventId]/_components/booking-ask-panel.tsx');
  assert.ok(panel.indexOf('<BookedDayNotSetLine') < panel.indexOf('action={agreeLock}'), 'the line is above Agree');
  const today = src('_components/overview-sections.tsx');
  assert.ok(today.indexOf('<BookedDayNotSetLine') < today.indexOf('label="Agree to this booking"'), 'the line is above Agree');
  assert.match(src('customers/_components/customers-calendar.tsx'), /<BookedDayNotSetLine names=\{dayNotSet\.filter\(\(b\) => b\.month === month\)/);
  assert.match(src('customers/page.tsx'), /dayNotSet = bookedDayNotSet\(/);
});
