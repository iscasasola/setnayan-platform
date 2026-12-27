/**
 * 💬 THE CLOSED REPLY PAGE POINTS TO "MESSAGE THE HOSTS" ONLY WHERE THAT DOOR IS REALLY OPEN (27 Dec 2026): on The Day, until
 * the program's last moment, for the guest this browser's pass is for, with messages not turned off for them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAY_MESSAGE_COPY } from '@/lib/guest-day-message-rule';
import type { DayMessageEvent } from '../../_lib/day-message-door.server';

// Next resolves `server-only` at build time; this runner has no such package.
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { dayMessageDoorFor } = require('../../_lib/day-message-door.server') as typeof import('../../_lib/day-message-door.server');

const E = 'eeeeeeee-0000-4000-8000-000000000001';
const event = { event_id: E, event_date: '2026-12-27', venue_latitude: null, venue_longitude: null } as unknown as DayMessageEvent;
/** The program is kept in the venue's own clock, written as if it were UTC (`venueInstant`). */
const block = { block_id: 'b', label: 'Dinner', start_at: '2026-12-27T18:00:00+00:00', end_at: '2026-12-27T21:00:00+00:00', parent_block_id: null };

function ask(o: { at?: string; pass?: string | null; to?: unknown; toError?: unknown; off?: unknown[]; offError?: unknown; unread?: boolean } = {}) {
  const off = { data: o.off ?? [], error: o.offError ?? null };
  const chain = { select: () => chain, eq: () => chain, limit: async () => off };
  const admin = { rpc: async () => ({ data: o.to ?? 'hosts', error: o.toError ?? null }), from: () => chain };
  return dayMessageDoorFor(admin as never, event, 'g1', {
    now: () => Date.parse(o.at ?? '2026-12-27T19:00:00+08:00'),
    pass: (async () => (o.pass === null ? null : { event_id: E, guest_id: o.pass ?? 'g1', qr_token: 'x' })) as never,
    schedule: (async () => ({ scheduleBlocks: [block], scheduleUnreadable: o.unread ?? false })) as never,
  });
}

test('open: on the day, for the guest this phone’s pass is for', async () => {
  assert.equal(await ask(), 'hosts');
  assert.equal(await ask({ to: 'coordinator' }), 'coordinator');
});

test('no door where it would refuse, is over, or could not be asked', async () => {
  const shut: Array<[string, Parameters<typeof ask>[0]]> = [
    ['the day before', { at: '2026-12-26T19:00:00+08:00' }],
    ['after the last moment', { at: '2026-12-27T22:00:00+08:00' }],
    ['no pass on this phone', { pass: null }],
    ['another guest’s pass', { pass: 'g2' }],
    ['messages turned off', { off: [{ id: 1 }] }],
    ['the setting unread', { offError: { message: 'x' } }],
    ['nobody to reach', { toError: { message: 'x' } }],
    ['the program unread', { unread: true }],
  ];
  for (const [why, o] of shut) assert.equal(await ask(o), null, why);
});

test('the page draws the Hub’s own door, only when replies closed for the day', () => {
  const page = readFileSync(join(import.meta.dirname, 'page.tsx'), 'utf8');
  assert.match(page, /const messageTo = replies\.reason === 'the_day' \? await dayMessageDoorFor\(/);
  assert.match(page, /message=\{messageTo \? <DayMessageDoor to=\{messageTo\} eventId=/);
});

test('after a send, the words name the page where the answer really shows: not this one', () => {
  assert.match(DAY_MESSAGE_COPY.sent('hosts', false), /A reply shows at the top of your Event Hub\.$/);
  assert.match(DAY_MESSAGE_COPY.sent('hosts'), /A reply shows at the top of this page\.$/);
  const page = readFileSync(join(import.meta.dirname, 'page.tsx'), 'utf8');
  assert.match(page, /<DayMessageDoor [^>]*onTheHub=\{false\} \/>/);
  const door = readFileSync(join(import.meta.dirname, '../../_components/day-doors.tsx'), 'utf8');
  assert.match(door, /DAY_MESSAGE_COPY\.sent\(json\.to \?\? to, onTheHub\)/);
});
