/**
 * "Follow the started part" (owner, 2 Jan 2027): what a guest reads as "Happening now" is the part the hosts started.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dayMomentOf, dayNowNext, nextTimeIsAhead, type DayMomentRow } from './day-moment';
import { stripComments } from './strip-comments';
import { isGuestNowTriggerEnabled } from './guest-now-trigger';
import { guestScheduleByChapter, type InvitationChapter } from './invitation-chapters';
import type { RunOfShowBlock, RunState } from './run-of-show';
import type { ScheduleBlockRow } from './schedule';
import { asksForTheStart, BEFORE_START_ASK_MS, dayPageKey, withTheAnswer } from './the-day-answer';

const KEY = 'NEXT_PUBLIC_GUEST_NOW_TRIGGER';
function withSwitch<T>(value: string | undefined, run: () => T): T {
  const before = process.env[KEY];
  if (value === undefined) delete process.env[KEY];
  else process.env[KEY] = value;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env[KEY];
    else process.env[KEY] = before;
  }
}

test('on unless it says false or 0', () => {
  for (const v of [undefined, '', 'true', '1']) assert.equal(withSwitch(v, isGuestNowTriggerEnabled), true, String(v));
  for (const v of ['false', '0']) assert.equal(withSwitch(v, isGuestNowTriggerEnabled), false, v);
});

const TZ = 'Asia/Manila';
const row = (block_id: string, hhmm: string, run_state: RunState): DayMomentRow => ({ block_id, start_at: `2027-01-09T${hhmm}:00+00:00`, end_at: null, run_state });
const manila = (hhmm: string) => new Date(`2027-01-09T${hhmm}:00+08:00`).getTime();
const read = (states: [RunState, RunState, RunState], hhmm: string) => {
  const blocks = [row('mass', '16:00', states[0]), row('dinner', '18:00', states[1]), row('dance', '20:00', states[2])];
  const nn = withSwitch(undefined, () => dayNowNext({ blocks, eventTz: TZ, nowMs: manila(hhmm), nowTrigger: isGuestNowTriggerEnabled() }));
  const name = (i: number) => nn.ordered[i]?.block_id ?? null;
  return { now: name(nn.currentIndex), next: name(nn.upNextIndex), moment: dayMomentOf(nn) };
};

test('nothing started yet: the planned times decide', () => {
  assert.deepEqual(read(['upcoming', 'upcoming', 'upcoming'], '18:10'), { now: 'dinner', next: null, moment: 'during' });
});

test('dinner planned for 6:00 and not started at 6:10: the guest still reads the part that is running', () => {
  assert.deepEqual(read(['live', 'upcoming', 'upcoming'], '18:10'), { now: 'mass', next: 'dinner', moment: 'during' });
  assert.deepEqual(read(['done', 'live', 'upcoming'], '18:30'), { now: 'dinner', next: 'dance', moment: 'during' });
});

test('the last part done: the day is over for the guest, whatever the clock says', () => {
  assert.deepEqual(read(['done', 'done', 'done'], '20:05'), { now: null, next: null, moment: 'after' });
});

test('a part with no time yet is never next, also once the day runs', () => {
  const blocks = [{ ...row('tba', '00:00', 'upcoming'), time_tba: true }, row('mass', '16:00', 'done'), row('dinner', '18:00', 'upcoming')];
  const nn = dayNowNext({ blocks, eventTz: TZ, nowMs: manila('17:50'), nowTrigger: true });
  assert.equal(nn.ordered[nn.upNextIndex]?.block_id, 'dinner');
});

const full = (id: string, hhmm: string, run_state: RunState, over: Partial<ScheduleBlockRow> = {}) =>
  ({ ...row(id, hhmm, run_state), event_id: 'e', label: id, is_public: true, audience: null, parent_block_id: null, sort_order: 0, actual_start_at: null, ...over }) as ScheduleBlockRow;

test('a chapter that was started says so in the program by chapter', () => {
  const chapter = (id: string, hhmm: string) => ({ block_id: id, label: id, start_at: `2027-01-09T${hhmm}:00+00:00`, end_at: null, location: null, spot: null, time_tba: false, sort_order: 0 }) as InvitationChapter;
  const rows = guestScheduleByChapter([chapter('mass', '16:00'), chapter('dinner', '18:00')], [full('mass', '16:00', 'live'), full('dinner', '18:00', 'upcoming')]);
  assert.deepEqual(rows?.map((r) => r.run_state), ['live', 'upcoming']);
  // At 6:10 by the clock Dinner would be on; the started chapter wins here as on the card.
  const nn = dayNowNext({ blocks: [], ordered: rows, eventTz: TZ, nowMs: manila('18:10'), nowTrigger: true });
  assert.equal(nn.ordered[nn.currentIndex]?.block_id, 'mass');
});

test('the strip’s answer moves the page’s own rows, drops a skipped one and adds none', () => {
  const page = [full('mass', '16:00', 'live', { location: 'San Roque' }), full('games', '17:00', 'upcoming'), full('dinner', '18:00', 'upcoming')];
  const line = (id: string, hhmm: string, run_state: RunState): RunOfShowBlock => ({ ...full(id, hhmm, run_state), location: null }) as RunOfShowBlock;
  const now = withTheAnswer(page, [line('mass', '16:00', 'done'), line('dinner', '17:45', 'live'), line('new', '19:00', 'upcoming')]);
  assert.deepEqual(now.map((b) => [b.block_id, b.start_at.slice(11, 16), b.run_state]), [['mass', '16:00', 'done'], ['dinner', '17:45', 'live']]);
  assert.equal(now[0]?.location, 'San Roque', 'a place the page was given stays');
  assert.notEqual(dayPageKey(page), dayPageKey([full('mass', '16:00', 'done'), ...page.slice(1)]), 'a newer page does not take an older answer');
});

test('before the first Start a page asks from half an hour before, on The Day only, until the strip is there', () => {
  const at = (hhmm: string, over: Partial<Parameters<typeof asksForTheStart>[0]> = {}) =>
    asksForTheStart({ nowMs: manila(hhmm), firstPlannedMs: manila('16:00'), closesMs: manila('23:00'), started: false, stripOnPage: false, ...over });
  assert.equal(at('15:29'), false);
  assert.equal(at('15:30'), true);
  assert.equal(at('17:00'), true);
  assert.equal(at('23:00'), false, 'a past day');
  assert.equal(at('16:10', { firstPlannedMs: null }), false, 'no program');
  assert.equal(at('16:10', { closesMs: null }), false);
  assert.equal(at('16:10', { started: true, stripOnPage: true }), false, 'the strip asks now');
  assert.equal(BEFORE_START_ASK_MS, 120_000);
});

test('a next part whose planned time has passed is named without a time, and no guest reads how late the day runs', () => {
  assert.equal(nextTimeIsAhead('2027-01-09T18:00:00+00:00', TZ, manila('17:59')), true);
  assert.equal(nextTimeIsAhead('2027-01-09T18:00:00+00:00', TZ, manila('18:00')), false);
  const src = (rel: string) => stripComments(readFileSync(join(import.meta.dirname, '..', rel), 'utf8'));
  const card = src('app/[slug]/_components/day-now-next.tsx');
  assert.match(card, /late \? null : timeOf\(lead\)/);
  assert.match(card, /nextTimeIsAhead\(after\.start_at, eventTz, nowMs\) \? /);
  const strip = src('app/_components/run-of-show-header.tsx');
  assert.match(strip, /const drift = forGuests \? null : driftLabel\(driftMinutes\);/);
  assert.match(strip, /\{\[nextTime\(next\), next\.location\]/);
});
