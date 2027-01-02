/** 📅 Hosts who picked only a month: the shop's inbox says the month, as the open chat and Clients do, never its first day. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventChatTitle } from './event-chat-title';
import { knownEventDate } from './event-date-words';
import { dayMonth } from './format-date';
import { dayMonthYear } from './card-edit-lock';

const NOW = Date.UTC(2027, 0, 2);
const title = (date: string | null) => eventChatTitle({ name: 'Ana', kind: 'Birthday', date, nowMs: NOW });

test('a month reads as the month in the title, the tag and the list to share with', () => {
  const month = knownEventDate('2027-02-01', 'month');
  assert.match(title(month), /^Ana's Birthday \(Feb[a-z]* 2027\)$/);
  for (const words of [dayMonth(month), dayMonthYear(month)]) assert.match(words ?? '', /^Feb[a-z]* 2027$/);
  assert.equal(title(knownEventDate('2027-02-01', 'day')), "Ana's Birthday (Feb 1)", 'a chosen first of the month stays a day');
  assert.equal(title(knownEventDate(null, 'month')), "Ana's Birthday (date not set)");
});

test('the one read behind the inbox, the share list and the bookings list asks how much of the date is known', () => {
  const src = readFileSync('lib/inquiry-customer.server.ts', 'utf8');
  assert.match(src, /event_date, event_date_precision, event_type/);
  assert.match(src, /eventDate: knownEventDate\(row\.event_date, row\.event_date_precision\)/);
});
