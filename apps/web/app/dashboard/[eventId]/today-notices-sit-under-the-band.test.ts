/**
 * today-notices-sit-under-the-band.test.ts — ON TODAY, THE TOP NOTICES DRAW UNDER THE EVENT BAND, NEVER ABOVE IT.
 *
 * Owner's screenshot, 10 Dec 2026 (desktop, host Today of a test event on its day): "Event day mode is active" sat
 * ABOVE the full-bleed band ("BIRTHDAY · DECEMBER 10, 2026 / … / Today · 5 coming · ₱45,000"). The band pulls itself
 * up over the layout's top padding (`-mt-3 sm:-mt-6`), so the notice drawn by the layout's top slot sat outside the
 * page with its bottom edge cut by the band. And with no schedule at all its line said "everything looks wrapped" on a
 * day that had not begun. The Guests fix of 2 Dec, again (`guests-notices-sit-under-the-pinned-row.test.ts`):
 *
 *   1 · the layout's top slot stands down on Today (`/dashboard/<id>` exactly) — and still on Guests — and nowhere else;
 *   2 · Today's first screen draws its own slot right AFTER the band and before the Today list;
 *   3 · every Today view has one top slot: the day and the planning days through the first screen, after the day
 *       (no band) at the top of the summary column; Today's slot steps aside while another event address is up, so a
 *       panel opened over Today (the layout's slot back) never leaves two;
 *   4 · the banner's line: none with no timed block, "wrapped" only when timed blocks exist and all have ended, a
 *       refused read said.
 *
 * SABOTAGE (each seen red, then restored): Today's stand-down removed from `EventNoticeTop` (1 red) · the first
 * screen's slot moved above `<HomeCoverBand` (2 red) · `<TodayNoticeTop` dropped from the after-summary branch (3 red)
 * · the banner's last line back to "wrapped" for an empty schedule (4 red).
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as { React?: typeof React }).React = React;

const EVENT = join(process.cwd(), 'app', 'dashboard', '[eventId]');
const read = (...p: string[]) => stripComments(readFileSync(join(EVENT, ...p), 'utf8'));
const LAYOUT = read('layout.tsx');
const TOP = read('_components', 'event-notice-top.tsx');
const FIRST = read('_components', 'home-first-screen.tsx');
const PAGE = read('page.tsx');

let isEventTodayPath: (p: string) => boolean;
let isDeeperEventPath: (p: string) => boolean;
let dayOfBannerLine: typeof import('./_components/day-of-mode/banner').dayOfBannerLine;
let dayOfNoticeKey: typeof import('./_components/day-of-mode/banner').dayOfNoticeKey;
let locatePosition: typeof import('./_components/day-of-mode/banner').locatePosition;
let DAY_OF_SCHEDULE_UNREAD: string;
before(async () => {
  ({ isEventTodayPath, isDeeperEventPath } = await import('./_components/event-notice-top'));
  ({ dayOfBannerLine, dayOfNoticeKey, locatePosition } = await import('./_components/day-of-mode/banner'));
  ({ DAY_OF_SCHEDULE_UNREAD } = await import('./_components/day-of-mode/schedule-unread'));
});

test('1 · the layout top slot stands down on Today and Guests only', () => {
  assert.match(LAYOUT, /<EventNoticeTop\s*\/>/, 'the event layout draws its top notices through EventNoticeTop');
  assert.doesNotMatch(LAYOUT, /<NoticeSlot\s+place="top"/, 'a bare top slot in the layout would draw over Today’s band again');
  const body = TOP.slice(TOP.indexOf('export function EventNoticeTop('), TOP.indexOf('export function TodayNoticeTop('));
  assert.match(body, /if \(isEventTodayPath\(path\)\) return null;/, 'the layout slot does not stand down on Today');
  assert.match(body, /return <NoticeSlot place="top"/, 'every other event page keeps its top slot');
  assert.ok(isEventTodayPath('/dashboard/abc'));
  assert.ok(isEventTodayPath('/dashboard/abc/'));
  for (const p of ['/dashboard', '/dashboard/abc/guests', '/dashboard/abc/vendors', '/dashboard/abc/budget', '/dashboard/abc/memories', '/vendor-dashboard/x']) {
    assert.ok(!isEventTodayPath(p), `${p} is not Today — it keeps the layout's top slot`);
  }
});

test('2 · the first screen draws its own slot right under the band, before the list', () => {
  const body = FIRST.slice(FIRST.indexOf('export function HomeFirstScreen('));
  const band = body.indexOf('<HomeCoverBand');
  const bandEnd = body.indexOf('/>', band);
  const own = body.indexOf('data-home-notice-top');
  const list = body.indexOf('<HomeTodayList ');
  assert.ok(band > 0 && own > 0 && list > 0, 'a marker is missing — this guard is blind otherwise');
  assert.ok(own > bandEnd, 'the notices draw above (or inside) the band');
  assert.ok(own < list, 'the notices fell below the Today list');
  assert.match(body.slice(own, own + 120), /<TodayNoticeTop \/>/, 'the marker wraps Today’s own top slot');
  assert.equal((FIRST.match(/<TodayNoticeTop\b/g) ?? []).length, 1, 'the first screen draws one top slot');
  assert.doesNotMatch(FIRST, /<NoticeSlot\b/, 'a bare slot in the first screen would draw on every address');
});

test('3 · every Today view has exactly one top slot, and it draws only on Today', () => {
  const ret = PAGE.slice(PAGE.indexOf('<LastSeenCapture page="home"'));
  const dayAt = ret.indexOf('{dayOfActive ? (');
  const afterAt = ret.indexOf(') : afterActive && afterSummary ? (', dayAt);
  const elseAt = ret.indexOf(') : (', afterAt);
  assert.ok(dayAt > 0 && afterAt > dayAt && elseAt > afterAt, 'the phase branch moved — re-aim this guard at it');
  const dayOf = ret.slice(dayAt, afterAt);
  const after = ret.slice(afterAt, elseAt);
  const rest = ret.slice(elseAt);
  // The day and the planning days: through the first screen (once each), with no second slot of their own.
  for (const [name, part] of [['the day', dayOf], ['the planning days', rest]] as const) {
    assert.equal(part.split('{homeFirstScreen}').length - 1, 1, `${name} lost the first screen (and its slot)`);
    assert.doesNotMatch(part, /<TodayNoticeTop\b|<NoticeSlot\s+place="top"/, `${name} draws a second top slot`);
  }
  // After the day: no band, so its own slot at the top of the summary column, before the summary.
  assert.doesNotMatch(after, /\{homeFirstScreen\}/);
  const slot = after.indexOf('<TodayNoticeTop');
  assert.ok(slot > 0, 'after the day Today lost its top notices');
  assert.ok(slot < after.indexOf('<FinishedEventSummary'), 'the notices fell under the summary');
  assert.equal((PAGE.match(/<TodayNoticeTop\b/g) ?? []).length, 1, 'Today’s page draws its slot once');
  // Today's own slot steps aside under a panel (its address is the panel's, and the layout's slot is back).
  const own = TOP.slice(TOP.indexOf('export function TodayNoticeTop('));
  assert.match(own, /if \(isDeeperEventPath\(path\)\) return null;/, 'Today’s slot would stand beside the layout’s');
  for (const p of ['/dashboard/abc/vendors', '/dashboard/abc/vendors/v1', '/dashboard/abc/schedule', '/dashboard/abc/guests']) {
    assert.ok(isDeeperEventPath(p), `${p}: a panel over Today — the layout's slot is back, Today's steps aside`);
  }
  for (const p of ['/dashboard/abc', '/dashboard/abc/']) assert.ok(!isDeeperEventPath(p), `${p} is Today — its own slot draws`);
});

test('4 · the banner says nothing with no schedule, "wrapped" only when every timed block has ended', () => {
  const now = new Date('2026-12-10T15:00:00').getTime();
  const at = (h: number) => new Date(`2026-12-10T${String(h).padStart(2, '0')}:00:00`).toISOString();
  const line = (blocks: Parameters<typeof locatePosition>[0], failed = false) =>
    dayOfBannerLine({ blocks, position: locatePosition(blocks, now), now, failed });
  const wrapped = /wrapped/i;
  // No blocks at all: title only.
  assert.equal(line([]), null, 'an empty schedule says something under the title');
  // Only Time-TBA chapters: nothing has a time, so nothing has ended either.
  assert.equal(line([{ block_id: 'a', label: 'Ceremony', start_at: at(0), end_at: null, time_tba: true }]), null);
  // Timed blocks, every one over: "wrapped" is true.
  assert.match(line([{ block_id: 'a', label: 'Lunch', start_at: at(11), end_at: at(12) }]) ?? '', wrapped);
  // Timed blocks still to come: never "wrapped".
  const ahead = line([{ block_id: 'a', label: 'Dinner', start_at: at(18), end_at: at(20) }]) ?? '';
  assert.match(ahead, /^Up next: Dinner/);
  assert.doesNotMatch(ahead, wrapped);
  // A refused read is said, never read as an empty or a finished day.
  assert.equal(line([], true), DAY_OF_SCHEDULE_UNREAD);
  // The notice's plain title follows the line: none, no " · ".
  const banner = read('_components', 'day-of-mode', 'banner.tsx');
  assert.match(banner, /title=\{failed \|\| subdued === null \? 'Event day mode is active' :/, 'an empty line still rides the title');
  assert.match(banner, /subdued === null \? null :/, 'an empty line still draws under the title');
});

test('5 · Hide lasts the whole Manila day: the key turns at Manila midnight, not at 8 am (UTC midnight)', () => {
  const key = (iso: string) => dayOfNoticeKey('E1', Date.parse(iso));
  // 12 Dec in Manila: just after its midnight (still 11 Dec in UTC) and just before 8 am (UTC's midnight) are one day.
  const justAfterMidnight = key('2026-12-11T16:00:30Z'); // 00:00:30, 12 Dec, Manila
  const justBeforeEight = key('2026-12-11T23:59:30Z'); // 07:59:30, 12 Dec, Manila
  const justAfterEight = key('2026-12-12T00:00:30Z'); // 08:00:30, 12 Dec, Manila (the old UTC key turned here)
  assert.equal(justAfterMidnight, 'event-day:E1:2026-12-12');
  assert.equal(justBeforeEight, justAfterMidnight);
  assert.equal(justAfterEight, justAfterMidnight, 'the key must not turn at 8 am Manila, mid-event');
  // The next Manila day gives a new key, so a hidden notice comes back.
  assert.equal(key('2026-12-12T16:00:30Z'), 'event-day:E1:2026-12-13');
  // The banner uses this key, never a UTC date.
  const banner = stripComments(read('_components', 'day-of-mode', 'banner.tsx'));
  assert.match(banner, /noticeKey=\{dayOfNoticeKey\(eventId\)\}/);
  assert.doesNotMatch(banner, /toISOString\(\)\.slice\(0, 10\)/);
});
