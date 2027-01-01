/**
 * 📅 A month holds no seat. When the hosts pick the day, the bookings whose day the calendar blocks take their seat, and
 * a seat that was refused is told to the shop and to the hosts. "July 2027" turned into July 1, 2027 is a move.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { stripComments } from './strip-comments';
import { unheldDayWords } from './unheld-days';

const require = createRequire(import.meta.url);
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

type Seat = { released_at: string | null };
const line = (vendor_id: string, status: string, seats: Seat[] = [], over: Record<string, unknown> = {}) => ({
  vendor_id,
  event_id: 'event',
  vendor_name: `Shop ${vendor_id}`,
  status,
  marketplace_vendor_id: `profile-${vendor_id}`,
  event_vendor_package_id: null,
  events: { event_date: '2099-07-01', event_date_precision: 'day' },
  vendor_schedule_pool_bookings: seats,
  ...over,
});

/** `holdPickedDay` over rows made here: which bookings asked for a seat, and what is told. */
async function pick(rows: ReturnType<typeof line>[], fees: { event_vendor_id: string; status: string }[] = [], answer = 'ok', saidBefore = 0) {
  const asked: string[] = [];
  const filters: unknown[][] = [];
  const chat: [string, string][] = [];
  const admin = {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'not', 'in']) q[m] = (...a: unknown[]) => (filters.push([table, m, ...a]), q);
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'event_vendors' ? rows : fees, error: null, count: saidBefore }).then(ok);
      return q;
    },
  };
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/schedule-pools': { acquireSchedulePoolsForBooking: async (_c: unknown, _e: string, id: string) => (asked.push(id), { status: answer }) },
    '@/lib/chat-system-line.server': { postThreadSystemLine: async (_c: unknown, a: { vendorProfileId: string; body: string }) => (chat.push([a.vendorProfileId, a.body]), true) },
  };
  const file = require.resolve('./picked-day-seats.server.ts');
  delete require.cache[file];
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
  try {
    const { holdPickedDay } = require(file) as typeof import('./picked-day-seats.server');
    return { told: await holdPickedDay('event'), asked, filters, chat };
  } finally {
    Mod._load = load;
    delete require.cache[file];
  }
}

test('the same bookings that get the block take a seat: a recorded payment or a settled fee', async () => {
  const { asked, told, filters } = await pick(
    [line('paid', 'deposit_paid'), line('agreed', 'contracted'), line('free', 'contracted'), line('owes', 'contracted')],
    [{ event_vendor_id: 'free', status: 'waived_free5' }, { event_vendor_id: 'owes', status: 'pending' }],
  );
  assert.deepEqual(asked, ['paid', 'free']);
  assert.deepEqual(told, []);
  assert.ok(filters.some((f) => f[1] === 'is' && f[2] === 'archived_at' && f[3] === null), 'an archived line takes no seat');
  const statuses = filters.find((f) => f[0] === 'event_vendors' && f[1] === 'in')?.[3] as string[];
  assert.ok(!statuses.includes('considering') && !statuses.includes('shortlisted'));
});

test('a seat that is held stays; one given back on purpose is not taken again', async () => {
  const { asked } = await pick([line('held', 'deposit_paid', [{ released_at: null }]), line('given', 'deposit_paid', [{ released_at: 'x' }])]);
  assert.deepEqual(asked, []);
});

test('no chosen day, no seat', async () => {
  const { asked } = await pick([line('month', 'deposit_paid', [], { events: { event_date: '2099-07-01', event_date_precision: 'month' } })]);
  assert.deepEqual(asked, []);
});

test('a refused seat is told to both sides, in the same words', async () => {
  for (const status of ['full', 'blocked', 'locked', 'whitelist'] as const) {
    const { told, chat } = await pick([line('a', 'deposit_paid'), line('b', 'deposit_paid', [], { marketplace_vendor_id: 'profile-a', vendor_name: 'Shop a' })], [], status);
    const named = unheldDayWords(status, { shop: 'Shop a', day: 'July 1, 2099' })!;
    assert.deepEqual(told, [{ shopId: 'profile-a', toShop: unheldDayWords(status), named }], status);
    assert.deepEqual(chat, [['profile-a', named]], 'once in their chat, where both read it');
    assert.doesNotMatch(named, /\byou/);
  }
  assert.equal(unheldDayWords('full', { shop: 'Shop a', day: 'July 1, 2099' }), 'This booking’s date, July 1, 2099, isn’t held in Shop a’s calendar: that day is already full.');
  const again = await pick([line('a', 'deposit_paid')], [], 'full', 1);
  assert.deepEqual([again.told.length, again.chat], [1, []], 'the same day picked again is not said twice in the chat');
  assert.deepEqual((await pick([line('a', 'deposit_paid')])).chat, [], 'held: nothing to say');
});

test('the date door takes the seats after the date is saved, and tells what was refused', () => {
  const door = src('app/dashboard/[eventId]/actions.ts');
  const save = door.slice(door.indexOf('export async function updateEventDate'), door.indexOf('async function saveEventDateOptions'));
  const at = (s: string) => {
    assert.ok(save.includes(s), s);
    return save.indexOf(s);
  };
  assert.ok(at('DATE_NOT_SAVED : await onlyTheyChangeTheDate(eventId)') < at('await holdPickedDay(eventId)'), 'a seat is asked before the hosts’ own write went through');
  assert.ok(at('await holdPickedDay(eventId)') < at('await afterDateApplied('));
  assert.match(save, /requestId, notHeld \}\)/);
  assert.match(save, /notHeld\.map\(\(n\) => n\.named\)/, 'the hosts’ save does not say it');
  const after = src('lib/date-change.server.ts').split('export async function afterDateApplied(')[1]!;
  assert.match(after, /notHeld\.filter\(\(n\) => n\.shopId === vp\)\.map\(\(n\) => n\.toShop\)/, 'the shop’s notice does not say it');
  assert.match(after, /words\.length > 0 \? words : \['Your calendar moved with it\.'\]/, 'the notice says the calendar moved over a day that is not held');
});

test('“The date moved” is also said when only what is known of the date changes', () => {
  const door = src('app/dashboard/[eventId]/actions.ts');
  assert.match(door, /const sameDateNowKnown = eventDate === prior\.date && knownEventDay\(eventDate, newPrecision\) !== knownEventDay\(prior\.date, String\(prior\.precision \?\? 'day'\)\);/);
  assert.match(door, /\(confirmed > 0 && eventDate !== prior\.date\) \|\| sameDateNowKnown \|\| notHeld\.length > 0/);
});
