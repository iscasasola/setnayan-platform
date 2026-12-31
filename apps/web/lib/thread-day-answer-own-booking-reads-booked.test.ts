/**
 * 📅 CHAT-29 (walk 16 Nov 2026): the supplier's own booked date read a red "⊗ Not available" on the conversation's
 * answer line — the couple's own booking had closed the day, and the line read the closure, not whose it was.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { threadDayAnswerOf, threadDayWords, withAskedCards } from './thread-day-answer';

test('a day held by this couple reads Booked, never Not available', () => {
  for (const state of ['blocked', 'locked', 'full', null] as const) {
    const a = threadDayAnswerOf({ day: { state, consumed: 1, capacity: 1 }, hasSchedule: true, heldByThisEvent: true });
    assert.deepEqual(a, { kind: 'booked' });
    assert.equal(threadDayWords(a!).word, 'Booked');
    assert.equal(threadDayWords(a!).tone, 'ok');
  }
});

test('a day closed by someone else still reads Not available', () => {
  const a = threadDayAnswerOf({ day: { state: 'blocked', consumed: 0, capacity: 1 }, hasSchedule: true });
  assert.deepEqual(a, { kind: 'not_available' });
});

test('the read checks the hold against THIS event, and the thread page passes it', () => {
  const server = readFileSync(join(process.cwd(), 'lib/thread-day-answer.server.ts'), 'utf8');
  assert.match(server, /'booked', vendorProfileId, 'pool_id, event_id, event_vendor_id'/);
  assert.match(server, /heldByThisEvent/);
  const page = readFileSync(join(process.cwd(), 'app/vendor-dashboard/messages/[threadId]/page.tsx'), 'utf8');
  assert.match(page, /const day = \{[^}]*eventId: thread\.event_id[\s\S]{0,200}readThreadDayAnswer\(supabase, \{ \.\.\.day, todayIso \}\)/);
});

/* 🔢 Walk 31 Dec 2026: a "1 a day" shop that had agreed to a client, not yet paid, read "Free" on that day. */
test('a service that is full that day reads Full, an unread one says nothing, and the other answers stand', () => {
  assert.deepEqual(withAskedCards({ kind: 'free' }, true), { kind: 'full' });
  assert.deepEqual(withAskedCards({ kind: 'fits', more: 2 }, true), { kind: 'full' });
  assert.deepEqual(withAskedCards({ kind: 'free' }, false), { kind: 'free' });
  assert.equal(withAskedCards({ kind: 'free' }, null), null, 'never "Free" on a guess');
  for (const a of [{ kind: 'booked' }, { kind: 'not_available' }, { kind: 'not_set' }] as const) assert.deepEqual(withAskedCards(a, true), a);
  assert.equal(withAskedCards(null, false), null);
});
