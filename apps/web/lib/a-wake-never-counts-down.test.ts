/**
 * a-wake-never-counts-down.test.ts — owner 2026-12-26, verbatim: *"fix the days to go showing on a wake"*.
 *
 * A solemn event (a wake: `terminology.register === 'solemn'`) names its day — "2 Jan · the wake" — and never
 * counts down. Held here: the one helper (`solemnDay`), the days fact Today reads (`homeFacts`), the panel's
 * number line (`eventTodayNumbers`), and the wiring on Today's reader and My Home's row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeFacts, solemnDay } from '@/lib/home-facts';
import { eventTodayNumbers } from '@/lib/event-today';
import { stripComments } from '@/lib/strip-comments';

const NOW = new Date('2026-12-26T04:00:00Z'); // noon in Manila
const facts = (eventDate: string, solemnWord?: string | null) =>
  homeFacts({
    eventDate,
    precision: 'day',
    timezone: 'Asia/Manila',
    guests: { stats: { total: 0 } as never, measured: false, noReply: 0, coming: 0 },
    money: 'hidden',
    now: NOW,
    solemnWord,
  });

test('solemnDay names the day: a date, Tomorrow, Today — never a count; nothing for a past day', () => {
  assert.deepEqual(solemnDay({ kind: 'days', days: 7 }, '2027-01-02', 'wake'), { value: '2 Jan', label: 'the wake' });
  assert.deepEqual(solemnDay({ kind: 'tomorrow' }, '2026-12-27', 'wake'), { value: 'Tomorrow', label: 'the wake' });
  assert.deepEqual(solemnDay({ kind: 'today' }, '2026-12-26', 'wake'), { value: 'Today', label: 'the wake' });
  assert.equal(solemnDay({ kind: 'past', daysAgo: 2 }, '2026-12-24', 'wake'), null);
  assert.equal(solemnDay(null, null, 'wake'), null);
});

test('a wake\'s days fact names its day and counts nothing; every other event still counts down', () => {
  const wake = facts('2027-02-23', 'wake');
  assert.deepEqual(wake.days, { value: '23 Feb', label: 'the wake' });
  assert.equal(wake.figures.days, null, 'a wake\'s day still counts up through Count');
  assert.doesNotMatch(`${wake.days.value} ${wake.days.label}`, /to go/);
  const wedding = facts('2027-02-23');
  assert.match(wedding.days.label, /days to go/);
  assert.equal(typeof wedding.figures.days, 'number');
  assert.deepEqual(facts('2026-12-27', 'wake').days, { value: 'Tomorrow', label: 'the wake' });
});

test('Today\'s panel line for a wake reads the day, with no Day turns and no count', () => {
  const f = facts('2027-02-23', 'wake');
  const control = {
    eventId: 'e1',
    countdown: { value: f.days.value, label: f.days.label, days: f.figures.days, hasDate: true, placeLine: null, long: null },
    guests: null,
    budget: null,
  } as unknown as Parameters<typeof eventTodayNumbers>[0];
  const [days] = eventTodayNumbers(control);
  assert.equal(days!.value, '23 Feb');
  assert.equal(days!.label, 'the wake');
  assert.equal(days!.count, undefined);
  assert.equal(days!.turnFor, undefined);
});

test('wired: Today\'s reader passes the solemn word; My Home\'s row drops its countdown for a solemn type', () => {
  const reader = stripComments(readFileSync(join(__dirname, 'event-today-read.server.ts'), 'utf8'));
  assert.match(reader, /solemnWord: raw\.profile\.terminology\?\.register === 'solemn' \? raw\.profile\.terminology\.eventWord : null/);
  const home = stripComments(readFileSync(join(__dirname, '..', 'app', '(hub)', 'dashboard', 'page.tsx'), 'utf8'));
  assert.match(home, /p\.terminology\.register === 'solemn'/);
  assert.match(home, /solemnTypes\.has\(e\.event_type \|\| 'wedding'\), todayISO\)/);
  assert.match(home, /: solemn && days > 1\s*\? null/);
});
