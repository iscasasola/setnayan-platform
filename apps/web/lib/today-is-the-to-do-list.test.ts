/**
 * today-is-the-to-do-list.test.ts — ☑ TODAY IS THE TO-DO LIST ONLY (owner 1 Dec 2026, *"Approve it"* on Fable's
 * drawing `prototypes/event_dashboard_simpler_2026-12-01/index.html` T1–T4; DECISION_LOG "OWNER — SIMPLER EVENT
 * DASHBOARD DRAWING APPROVED; 14 RULINGS RETIRED BY NAME", drawn to the seven answers of "OWNER — THE SIMPLER EVENT
 * DASHBOARD: ALL 7 RECOMMENDATIONS ACCEPTED").
 *
 *   1 · ONE number line — days left · guests coming · amount to pay — each from the reader Home already ran, each a
 *       door to its own page; a failed read says "Couldn't read", never 0 / ₱0; a number the viewer may not see is
 *       absent (answers 1 · 2);
 *   2 · nothing is held out for a strip: the old Now item is a row (T1);
 *   3 · what the board used to say stays as rows — send N invites, give N suppliers a time, N clashes, seat N guests
 *       (the last 30 days) — each from the widget's own read, each gone when there is nothing to do;
 *   4 · on the event day only, Go live and Open the video booth are rows, from the very service entries (answer 5);
 *   5 · done rows: what was finished today is kept (greyed, until midnight), "You're done for today" only when every
 *       row is done AND every read answered; a done read that failed is said, never "nothing done" (answer 7).
 *
 * SABOTAGE (each seen red once, 1 Dec 2026, then restored): `g.coming` → `0` for an unread guest read (1) ·
 * `today: NOTHING_HELD` → the strip's `homeToday` in the first screen (2, via event-today-is-focus-shaped) · the
 * `isDay` check dropped from `eventDayRows` (4) · `!unread` dropped from `allDone` (5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureControl, fixtureControlUnread, fixtureSchedule } from './home-control-fixture';
import { NOTHING_HELD, buildEventToday, eventDayRows, eventTodayHead, eventTodayNumbers, EVENT_TODAY_SEAT_DAYS } from './event-today';
import type { HomeService } from './home-first-screen';
import type { HomeControlInput } from '@/app/dashboard/[eventId]/_components/home-control-faces';

const TODAY = '2026-12-01';
const build = (c: HomeControlInput, over: Partial<Parameters<typeof buildEventToday>[0]> = {}) =>
  buildEventToday({ control: c, today: NOTHING_HELD, putOffs: [], todayIso: TODAY, ...over });

test('1 · ONE number line: days · coming · to pay, each read, each a door — a failed read is said, never 0', () => {
  const nums = eventTodayNumbers(fixtureControl('e1'));
  assert.deepEqual(nums.map((x) => x.key), ['days', 'coming', 'pay']);
  assert.deepEqual(nums.map((x) => [x.figure, x.words]), [['51', 'days'], ['96', 'coming'], ['₱44,550', 'to pay']]);
  assert.deepEqual(nums.map((x) => x.href), ['/dashboard/e1?date=find', '/dashboard/e1/guests?q=coming', '/dashboard/e1/budget']);
  // Each counts through the one engine, with its true value.
  assert.deepEqual(nums.map((x) => x.count), [{ value: 51, format: 'int' }, { value: 96, format: 'int' }, { value: 44550, format: 'peso' }]);
  // A read that failed is SAID — on the number it would have been — and counts nothing.
  const unread = eventTodayNumbers(fixtureControlUnread('e1'));
  const coming = unread.find((x) => x.key === 'coming')!;
  const pay = unread.find((x) => x.key === 'pay')!;
  assert.equal(coming.figure, null);
  assert.equal(coming.words, 'Couldn’t read guests');
  assert.equal(coming.unread, true);
  assert.equal(coming.count, undefined, 'a failed guest read counts toward a number');
  assert.equal(pay.figure, null);
  assert.equal(pay.words, 'Couldn’t read the budget');
  assert.doesNotMatch(JSON.stringify(unread), /₱0|"0"/, 'a failed read printed as zero');
  // Not shared / not kept = ABSENT, never "—".
  const hidden = eventTodayNumbers(fixtureControl('e1', { budget: null, guests: null }));
  assert.deepEqual(hidden.map((x) => x.key), ['days'], 'a number the viewer may not see is drawn');
  // No date yet: said, and still the Date Finder's door.
  const noDate = eventTodayNumbers(fixtureControl('e1', { countdown: { value: '—', label: 'days to go', days: null, hasDate: false, long: null, placeLine: null } }));
  assert.deepEqual([noDate[0]!.figure, noDate[0]!.words, noDate[0]!.href], [null, 'No date yet', '/dashboard/e1?date=find']);
  // A helper's countdown door (Event Details) rides the days number unchanged.
  const helper = eventTodayNumbers(fixtureControl('e1', { countdown: { ...fixtureControl('e1').countdown, door: '/dashboard/e1/details' } }));
  assert.equal(helper[0]!.href, '/dashboard/e1/details');
});

test('2 · nothing is held out for a strip — the old Now item is a row', () => {
  const t = build(fixtureControl('e1'));
  assert.ok(t.list.some((r) => r.key === 'pay:li-1'), 'the late payment the strip held is not a row');
  assert.equal(t.count, t.listCount, 'a strip still adds to the count');
});

test('3 · the board’s to-dos stay as rows — each from its widget’s read, each gone when nothing is left', () => {
  const base = fixtureControl('e1');
  const g = base.guests && base.guests !== 'unread' ? base.guests : null;
  assert.ok(g, 'premise: the fixture reads its guests');
  const PLAN = { kind: 'plan' as const, title: '', body: '', action: '' };
  // (When the picker's own step is "Send the invitations" it is already a row — `setup:invite` — and is not doubled.)
  assert.ok(!build(fixtureControl('e1', { guests: { ...g, toInvite: 3 } })).list.some((r) => r.key === 'setup:send-invites'), 'the invitations are asked twice');
  const c = fixtureControl('e1', {
    next: PLAN,
    guests: { ...g, toInvite: 3, unseated: 12 },
    countdown: { ...base.countdown, days: 10 },
    schedule: { ...fixtureSchedule('day'), oweTimes: 12, needYou: 2, pro: false },
  });
  const t = build(c);
  const row = (k: string) => t.list.find((r) => r.key === k);
  assert.equal(row('setup:send-invites')?.title, 'Send 3 invites');
  assert.equal(row('setup:send-invites')?.door?.href, '/dashboard/e1/guests/send');
  assert.equal(row('setup:times')?.title, 'Give 12 suppliers a time');
  assert.equal(row('ask:clashes')?.title, '2 clashes need you');
  assert.equal(row('setup:seat')?.title, 'Seat 12 guests without a table');
  // Seats reach Today only in the last 30 days; nothing to do → no row.
  const far = build(fixtureControl('e1', { guests: { ...g, toInvite: 0, unseated: 12 }, countdown: { ...base.countdown, days: EVENT_TODAY_SEAT_DAYS + 1 }, schedule: { ...fixtureSchedule('day'), oweTimes: 0, needYou: 0, pro: false } }));
  for (const k of ['setup:seat', 'setup:send-invites', 'setup:times', 'ask:clashes']) assert.ok(!far.list.some((r) => r.key === k), `${k} stays with nothing to do`);
  // A failed seat read is never a row that says a number.
  const unreadSeats = build(fixtureControl('e1', { guests: { ...g, unseated: 'unread' }, countdown: { ...base.countdown, days: 5 } }));
  assert.ok(!unreadSeats.list.some((r) => r.key === 'setup:seat'), 'a failed seat read became a row with a number');
});

test('4 · Go live and Open the video booth are rows on the event day only — from the service entries', () => {
  const services: HomeService[] = [
    { key: 'live', name: 'Live stream', status: 'On', paid: { state: 'owned', href: '/dashboard/e1/live-stream', line: { strong: 'On' }, door: { label: 'Open controller', href: '/panood/control/e1' } } },
    { key: 'booth', name: 'Video booth', status: 'Ready', paid: { state: 'open', href: '/dashboard/e1/booth', line: { lead: 'Ready · 0 reels today' } } },
  ];
  assert.deepEqual(eventDayRows({ eventId: 'e1', services, isDay: false, liveController: true }), [], 'a day row shows before the day');
  const rows = eventDayRows({ eventId: 'e1', services, isDay: true, liveController: false });
  assert.deepEqual(rows.map((r) => [r.key, r.title, r.line, r.href]), [
    ['day:live', 'Go live', 'Live stream · On', '/dashboard/e1/live-stream'],
    ['day:booth', 'Open the video booth', 'Video booth · Ready · 0 reels today', '/dashboard/e1/booth'],
  ]);
  // A live stream not bought is never "Go live".
  const notOwned = eventDayRows({ eventId: 'e1', services: [{ ...services[0]!, paid: { state: 'add', href: '/x', line: {} } }], isDay: true, liveController: true });
  assert.deepEqual(notOwned, []);
  // The rows reach the list.
  const t = build(fixtureControl('e1'), { day: rows });
  assert.ok(t.list.some((r) => r.key === 'day:live') && t.list.some((r) => r.key === 'day:booth'), 'the day rows are not on the list');
});

test('5 · done rows are kept; "You’re done for today" only when all is done AND read; a failed done read is said', () => {
  const done = [{ key: 'done:pay:p1', title: 'Pay DJ Indak', line: 'Paid · Done' }];
  const busy = build(fixtureControl('e1'), { done });
  assert.deepEqual(busy.done, done, 'what was finished today left the list');
  assert.equal(busy.allDone, false, 'done for today while rows wait');
  assert.equal(eventTodayHead(busy).words, 'Needs you today');
  // Nothing left, everything read, something done → done for today.
  const base = fixtureControl('e1');
  const g = base.guests && base.guests !== 'unread' ? base.guests : null;
  const c = fixtureControl('e1', { guests: g ? { ...g, toInvite: 0, unseated: null } : null, budget: { paidPhp: 1, owingPhp: 0, pays: [] }, checklist: null, suppliers: { booked: 6, of: 6, toDecide: [], replied: 0 }, schedule: null, asks: 0, next: { kind: 'plan', title: '', body: '', action: '' } });
  const quiet = build(c, { done });
  assert.equal(quiet.listCount, 0, 'premise: nothing is left');
  assert.equal(quiet.allDone, true);
  assert.deepEqual(eventTodayHead(quiet), { words: 'You’re done for today', count: null });
  // …but never over a read that failed, and never when the done read itself failed.
  assert.equal(build({ ...c, budget: 'unread' }, { done }).allDone, false, '"done for today" over a failed read');
  const doneUnread = build(c, { done: null });
  assert.equal(doneUnread.doneUnread, true);
  assert.equal(doneUnread.allDone, false, '"done for today" over a done read that failed');
  // Nothing done yet and nothing left: not "done for today" either — the list says "Nothing needs you today".
  assert.equal(build(c, { done: [] }).allDone, false);
});
