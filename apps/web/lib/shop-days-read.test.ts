/**
 * Whoever works at the shop reads which of its days are taken. The functions answer first; a database without them yet
 * answers from the tables; a refusal stays an error, never an empty calendar. And a day held by somebody else's client
 * counts as taken, without a name or a page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { datesBookingsForWire } from '../app/vendor-dashboard/customers/dates-wire';
import { readShopDays, type ShopDaysAnswer } from './shop-days-read';
import { hallsOnDay, holdsAsClosures } from './vendor-halls';
import { dayAnswerOfGroups, dayGroupsOf, seatsByPool } from './vendor-dates';

/** A client that records what was asked and answers per source. */
function fake(answers: Record<string, Partial<ShopDaysAnswer>>) {
  const asked: string[] = [];
  const query = (name: string) => {
    const said = [name];
    asked.push(name);
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'order']) {
      q[m] = (...a: unknown[]) => {
        said.push(`${m}(${a.filter((x) => typeof x !== 'object' || x === null).join(',')})`);
        asked[asked.indexOf(said.slice(0, -1).join(' '))] = said.join(' ');
        return q;
      };
    }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null, count: null, ...answers[name] }).then(ok);
    return q;
  };
  return { asked, client: { rpc: query, from: query } as unknown as SupabaseClient };
}

test('the function answers the team', async () => {
  const f = fake({ shop_booked_days: { data: [{ pool_id: 'p' }], count: 1 } });
  const res = await readShopDays(f.client, 'booked', 'shop', 'pool_id', (q) => q.eq('booked_date', '2099-12-18'));
  assert.deepEqual(res.data, [{ pool_id: 'p' }]);
  assert.deepEqual(f.asked, ['shop_booked_days select(pool_id, takes_seat) eq(booked_date,2099-12-18)']);
});

test('a database without the function yet is asked as before, live bookings only', async () => {
  const f = fake({ shop_booked_days: { error: { message: 'no function', code: 'PGRST202' } }, vendor_schedule_pool_bookings: { data: [], count: 0 } });
  assert.deepEqual((await readShopDays(f.client, 'booked', 'shop', 'pool_id')).data, []);
  assert.equal(f.asked[1], 'vendor_schedule_pool_bookings select(pool_id) eq(vendor_profile_id,shop) is(released_at,)');
});

test('a refusal stays a refusal, and no table is asked instead', async () => {
  const f = fake({ shop_held_days: { error: { message: 'not_your_shop', code: '42501' } } });
  const res = await readShopDays(f.client, 'held', 'shop', 'state_date');
  assert.equal(res.error?.message, 'not_your_shop');
  assert.equal(f.asked.length, 1);
});

const pool = { poolId: 'p', label: 'Crew A', capacity: 1 };
const other = { poolBookingId: 'b', poolId: 'p', bookedDate: '2099-12-18', eventName: 'Another client', eventId: null } as const;

test("a day held by somebody else's client is full on the day, in the month and in the add sheet", () => {
  const row = { key: 'b', poolId: 'p', title: other.eventName, line: 'Booked here', href: null, quantity: null, seat: true };
  const groups = dayGroupsOf('2099-12-18', { today: '2099-01-01', pools: [{ ...pool, style: null }], bookings: [row], blocks: [], holds: [] });
  assert.equal(groups[0]!.right.word, 'Full');
  assert.equal(dayAnswerOfGroups(groups, 0)?.word, 'Full');
  assert.equal(groups[0]!.rows[0]!.href, null);
  assert.deepEqual(datesBookingsForWire([other]), [{ poolId: 'p', bookedDate: '2099-12-18', eventName: 'Another client', eventId: null }]);
  assert.equal(seatsByPool([pool], [other], [], '2099-01-01').p!.taken['2099-12-18'], 1);
});

test('a day that was not read in full never says it is free', () => {
  const groups = dayGroupsOf('2099-12-18', { today: '2099-01-01', pools: [{ ...pool, style: null, dbTaken: null }], bookings: [], blocks: [], holds: [] });
  assert.doesNotMatch(JSON.stringify(groups), /Free/);
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const page = src('../app/vendor-dashboard/customers/page.tsx');
  assert.match(page, /daySeatsUnread = poolsRead === null \|\| !bookingsRead\.complete \|\| !blocksRead\.complete \|\| dayStates === null/);
  assert.match(page, /if \(daySeatsUnread\) return \{[^}]*dbTaken: null \}/);
  assert.match(page, /hallPools\.length === pools\.length && !daySeatsUnread/, 'the halls answer a day that was not read');
  assert.match(src('../app/vendor-dashboard/invite/_components/locked-qr-generator.tsx'), /if \(s\.unread\)[\s\S]*This date looks available/);
  assert.match(src('../app/vendor-dashboard/invite/date-status-actions.ts'), /\[blocksRes, dayStatesRes, bookingsRes\]\.filter\(\(r\) => r\.error\)[\s\S]*unread: failed\.length > 0/);
  // The chat's line: any one of its four reads refused → no answer at all.
  assert.match(src('./thread-day-answer.server.ts'), /\['pools', poolsRes\],\s*\['bookings', bookingsRes\],\s*\['blocks', blocksRes\],\s*\['day states', statesRes\],[\s\S]{0,60}\{\s*if \(res\.error\) \{[\s\S]{0,200}return null;/);
  // Spaces: the bookings, the hold and the closures all came, or the tiles say nothing about the day.
  assert.match(src('./spaces.server.ts'), /let day: SpacesRead\['day'\] = null;\s*if \(dayBookings\.error\)[\s\S]*else if \(holds === null\)[\s\S]*else if \(!blocks\.complete\)[\s\S]*else \{\s*const rows/);
  assert.match(src('../app/vendor-dashboard/customers/actions.ts'), /if \(dayStates === null \|\| !bookedRead\.complete\) return null;/);
});

test('a hall on a day the shop holds is not free', () => {
  const hall = { poolId: 'h', name: 'Hall A', capacity: 1, seated: null, standing: null };
  const on = (holds: Parameters<typeof holdsAsClosures>[0]) => hallsOnDay('2099-12-18', [hall], [], holdsAsClosures(holds))[0]!;
  assert.deepEqual([on([{ poolId: null, stateDate: '2099-12-18', dayState: 'locked' }]).taken, on([{ poolId: null, stateDate: '2099-12-18', dayState: 'locked' }]).closedBy], [true, 'Held by you']);
  assert.equal(on([{ poolId: 'h', stateDate: '2099-12-18', dayState: 'whitelist' }]).taken, false, 'approve first is open');
  assert.equal(on([{ poolId: null, stateDate: '2099-12-19', dayState: 'locked' }]).taken, false);
});

test("every screen that says whether a day is free counts the other people's clients too", () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const page = src('../app/vendor-dashboard/customers/page.tsx');
  assert.match(page, /datesBookingsForWire\(\[\.\.\.bookings, \.\.\.others\]/);
  assert.match(page, /\.concat\(othersToday\.map/);
  assert.equal(page.match(/seatsByPool\(pools, \[\.\.\.bookings, \.\.\.(bookedRead|bookingsRead)\.others, \.\.\.fullDaysAsSeats\(fullDays, pools\)\]/g)?.length, 2);
  assert.match(src('../app/vendor-dashboard/customers/actions.ts'), /datesBookingsForWire\(\[\.\.\.bookings, \.\.\.others\]/);
  assert.match(src('../app/vendor-dashboard/customers/calendar.ics/route.ts'), /\[\.\.\.booked\.bookings, \.\.\.booked\.others\]/);
  for (const p of ['./thread-day-answer.server.ts', './spaces.server.ts', '../app/vendor-dashboard/invite/date-status-actions.ts', './vendor-schedule.ts']) {
    assert.match(src(p), /readShopDays\(supabase, 'booked'/, p);
    assert.doesNotMatch(src(p), /from\('vendor_(schedule_pool_bookings|calendar_blocks|calendar_day_states)'\)/, p);
  }
});

test('a held day with nothing on it says it is held, never Free; only a hold says so', () => {
  const pool = { poolId: 'p', label: 'Photographer', capacity: 1 };
  const rows = (holds: object[], blocks: object[] = []) =>
    dayGroupsOf('2099-12-18', { today: '2099-01-01', pools: [pool], bookings: [], blocks, holds } as unknown as Parameters<typeof dayGroupsOf>[1])[0]!.rows.map((r) => [r.title, r.line, r.badge?.word]);
  const hold = (poolId: string | null, dayState: string) => ({ poolId, stateDate: '2099-12-18', dayState });
  const free = [['Nothing yet', '1 event fits', 'Free']];
  const isHeld = [['Nothing yet', 'The day is held', 'Not available']];
  assert.deepEqual(rows([]), free);
  assert.deepEqual(rows([hold(null, 'locked')]), isHeld);
  assert.deepEqual(rows([hold('p', 'locked')]), isHeld);
  // "You approve each ask" is an open day.
  assert.deepEqual(rows([hold('p', 'whitelist')]), free);
  assert.deepEqual(rows([hold(null, 'whitelist')]), free);
  // A day off for one schedule, and a block from a synced calendar, are rows of their own.
  const off = (source: string, label: string | null) => ({ blockId: 'b', poolId: 'p', startDate: '2099-12-18', endDate: '2099-12-18', source, label });
  for (const blocks of [[off('manual', 'Family trip')], [off('synced_calendar', null)], [off('manual', null), off('synced_calendar', 'Dentist')]]) {
    const said = rows([], blocks);
    assert.equal(said.length, blocks.length);
    assert.ok(said.every(([title, line]) => title !== 'Nothing yet' && line !== 'The day is held'), JSON.stringify(said));
  }
});
