/**
 * "Follow the started part" (owner, 2 Jan 2027): what a guest reads as "Happening now" is the part the hosts started.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayMomentOf, dayNowNext, type DayMomentRow } from './day-moment';
import { isGuestNowTriggerEnabled } from './guest-now-trigger';
import type { RunState } from './run-of-show';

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
