/**
 * 🔢 A DAY IS FULL FROM THE YES ON (walk 31 Dec 2026): a shop that takes one a day and has agreed to a client read "Free"
 * on that day in the chat, the month, the day and Check a date, until the first payment came in.
 *
 * Run (from apps/web): npx tsx --test lib/agreed-full-days.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fullDaysAsBlocks, fullDaysAsSeats, fullPoolDays } from './agreed-full-days';
import { checkDateAnswer } from './check-a-date';
import { buildCustomerCalendarMonth } from './vendor-customers';
import { dayAnswerOfGroups, dayGroupsOf, seatsByPool } from './vendor-dates';
import { hallsAnswer, hallsOnDay, withAgreedHalls } from './vendor-halls';
import { withAskedCards } from './thread-day-answer';
import { stripComments } from './strip-comments';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { readAskedCardsAreFull, readRefusedCards } = require('./agreed-full-days.server') as typeof import('./agreed-full-days.server');

const DAY = '2030-05-18';
const NEXT = '2030-05-19';
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const photo = { id: 'photo', category: 'photographer' };
const video = { id: 'video', category: 'videographer' };
const refusedOn = (...ids: string[]) => new Map([[DAY, new Set(ids)]]);

test('a schedule is full only when every service on it is refused, and one with no service is never full', () => {
  const both = [{ poolId: 'P', capacity: 1, categories: ['photographer', 'videographer'] }];
  assert.deepEqual(fullPoolDays({ cards: [photo, video], byDay: refusedOn('photo') }, both), []);
  assert.deepEqual(fullPoolDays({ cards: [photo, video], byDay: refusedOn('photo', 'video') }, both), [{ poolId: 'P', day: DAY }]);
  assert.deepEqual(fullPoolDays({ cards: [photo], byDay: refusedOn('photo') }, [{ poolId: 'empty', capacity: 1 }]), []);
});

test('a service on its own calendar or hall counts there, not on its category’s schedule', () => {
  const pools = [
    { poolId: 'team-a', capacity: 1, serviceIds: ['photo'] },
    { poolId: 'cat', capacity: 1, categories: ['photographer'] },
    { poolId: 'hall', capacity: 1, hallServiceIds: ['video'] },
  ];
  assert.deepEqual(
    fullPoolDays({ cards: [photo, video], byDay: refusedOn('photo', 'video') }, pools).map((f) => f.poolId),
    ['team-a', 'hall'],
  );
});

const pool = { poolId: 'P', label: 'Florist', capacity: 1, categories: ['florist'], calendarName: null, isVendorCreated: false, serviceIds: [] };
const full = [{ poolId: 'P', day: DAY }];

test('the month draws the day full, never closed, and the day after stays open', () => {
  const m = buildCustomerCalendarMonth([pool], [], fullDaysAsBlocks(full), [], [], '2030-05', '2026-12-31');
  const on = (d: string) => m.days.find((x) => x.date === d)!;
  assert.deepEqual([on(DAY).state, on(DAY).eventLabels], ['full', []], 'full, and no name on it');
  assert.equal(on(NEXT).state, null);
});

test('the day says Full and what the date waits for, never "Free" or "1 more fits"', () => {
  const read = (days: Set<string>) => dayGroupsOf(DAY, { today: '2026-12-31', pools: [pool], bookings: [], blocks: [], holds: [], full: days });
  const [g] = read(new Set(['P']));
  assert.equal(g!.right.word, 'Full');
  assert.deepEqual(g!.rows.map((r) => [r.badge?.word, r.line]), [['Full', 'Date held once the first payment is in']]);
  assert.equal(dayAnswerOfGroups([g!], 0)?.word, 'Full');
  assert.equal(read(new Set())[0]!.rows[0]!.badge?.word, 'Free', 'and a free day still says so');
});

test('a day the shop closed stays closed, though its services are refused and a client is agreed there', () => {
  const off = { blockId: 'b', poolId: null, source: 'manual' as const, startDate: DAY, endDate: DAY, label: 'Family day', clientName: null, clientTime: null };
  const m = buildCustomerCalendarMonth([pool], [], [off, ...fullDaysAsBlocks(full)], [], [], '2030-05', '2026-12-31');
  assert.equal(m.days.find((x) => x.date === DAY)!.state, 'blocked');
  const [g] = dayGroupsOf(DAY, { today: '2026-12-31', pools: [pool], bookings: [], blocks: [off], holds: [], full: new Set(['P']) });
  assert.equal(g!.right.word, 'Not available');
  assert.deepEqual(g!.rows.map((r) => r.kind), ['blocked'], 'its closed row, and no booked one');
  assert.equal(dayAnswerOfGroups([g!], 0)?.word, 'Not available');
  // Two halls on a closed day: each is refused, and only a real booking makes one "booked".
  const halls = ['P', 'Q'].map((poolId) => ({ poolId, name: `Hall ${poolId}`, capacity: 1, seated: null, standing: null }));
  const refusedHalls = [...full, { poolId: 'Q', day: DAY }];
  assert.deepEqual(hallsOnDay(DAY, halls, withAgreedHalls([], refusedHalls), [off]).map((h) => [h.takenBy, h.used.length]), [['not available', 0], ['not available', 0]]);
  assert.deepEqual(hallsOnDay(DAY, halls, withAgreedHalls([], refusedHalls), []).map((h) => h.takenBy), ['booked', 'booked']);
  assert.deepEqual(withAskedCards({ kind: 'not_available' }, true), { kind: 'not_available' }, 'the chat keeps its own word');
});

test('the add sheet counts no seat left, and a hall reads booked', () => {
  assert.equal(seatsByPool([{ ...pool, capacity: 2 }], fullDaysAsSeats(full, [{ ...pool, capacity: 2 }]), [], '2026-12-31').P!.taken[DAY], 2);
  const halls = [{ poolId: 'P', name: 'Hall A', capacity: 1, seated: null, standing: null }];
  assert.match(hallsAnswer(hallsOnDay(DAY, halls, withAgreedHalls([], full), []))!.word + hallsAnswer(hallsOnDay(DAY, halls, withAgreedHalls([], full), []))!.line, /taken|booked/i);
  const paid = [{ poolId: 'P', eventId: 'e', title: 'Santos' }];
  assert.deepEqual(withAgreedHalls(paid, full), paid, 'one booking is never counted twice');
});

test('Check a date greys the day for that service, but a full day is still not a closed one', () => {
  const input = {
    pools: [], bookings: [], blocks: [], dayStates: [], months: ['2030-05'], today: '2030-05-01',
    services: [{ serviceId: 'photo', poolIds: [] }, { serviceId: 'video', poolIds: [] }],
  };
  const one = checkDateAnswer({ ...input, refused: refusedOn('photo') });
  assert.deepEqual([one.notBookable, one.perService], [[], { photo: [DAY], video: [] }], 'the other service is open that day');
  assert.deepEqual(checkDateAnswer({ ...input, refused: refusedOn('photo', 'video') }).notBookable, [DAY]);
  assert.deepEqual(checkDateAnswer({ ...input, refused: refusedOn('photo', 'video'), closedOnly: true }).notBookable, []);
});

/** A client that answers each table once and keeps what it was asked. */
function fake(answers: Record<string, { data?: unknown; error?: object | null }>) {
  const asked: { table: string; calls: [string, ...unknown[]][] }[] = [];
  const from = (table: string) => {
    const calls: [string, ...unknown[]][] = [];
    asked.push({ table, calls });
    const chain: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'is', 'not', 'gte', 'lte', 'order', 'limit']) chain[k] = (...a: unknown[]) => (calls.push([k, ...a]), chain);
    chain.then = (ok: (v: unknown) => unknown) => ok({ data: answers[table]?.data ?? null, error: answers[table]?.error ?? null });
    return chain;
  };
  const rpc = async (_: string, a: { p_service_ids: string[] }) => (asked.push({ table: 'rpc', calls: [['ids', ...a.p_service_ids]] }), { data: answers.rpc?.data ?? null, error: answers.rpc?.error ?? null });
  return { client: { from, rpc } as never, asked };
}
const agreedRow = { data: [{ events: { event_date: DAY } }, { events: { event_date: DAY } }] };
const cards = { data: [{ vendor_service_id: 'photo', category: 'photographer', availability_style: 'date' }, { vendor_service_id: 'app', category: 'x', availability_style: 'none' }] };

test('the shop’s read: only agreed bookings of this shop, nothing more when there are none, and a refused read is null', async () => {
  const args = { vendorProfileId: 'shop', from: DAY };
  const none = fake({ event_vendors: { data: [] } });
  assert.deepEqual(await readRefusedCards(none.client, args), { cards: [], byDay: new Map() });
  assert.deepEqual(none.asked.map((a) => a.table), ['event_vendors'], 'one read, and no more');
  const some = fake({ event_vendors: agreedRow, vendor_services: cards, rpc: { data: [{ service_id: 'photo', refused_on: DAY }] } });
  const read = await readRefusedCards(some.client, args);
  assert.deepEqual([read!.cards.map((c) => c.id), [...read!.byDay.get(DAY)!]], [['photo'], ['photo']], 'an Always available service keeps no day open');
  const calls = some.asked[0]!.calls.map((c) => c.join(' '));
  for (const c of ['eq marketplace_vendor_id shop', 'eq status contracted', 'is archived_at ', 'eq events.event_date_precision day']) assert.ok(calls.includes(c), c);
  const bad = { error: { message: 'x' } };
  assert.equal(await readRefusedCards(fake({ event_vendors: bad }).client, args), null);
  assert.equal(await readRefusedCards(fake({ event_vendors: agreedRow, vendor_services: bad }).client, args), null);
  assert.equal(await readRefusedCards(fake({ event_vendors: agreedRow, vendor_services: cards, rpc: bad }).client, args), null);
});

test('the chat’s read: every service they asked for, on their day', async () => {
  const args = { vendorProfileId: 'shop', eventId: 'event', date: DAY };
  const two = { data: [{ service_id: 'photo' }, { service_id: 'video' }] };
  const run = (answers: Parameters<typeof fake>[0]) => readAskedCardsAreFull(fake(answers).client, args);
  assert.equal(await run({ event_vendors: two, rpc: { data: [{ service_id: 'photo', refused_on: DAY }] } }), false, 'the other one still has room');
  assert.equal(await run({ event_vendors: two, rpc: { data: [{ service_id: 'photo', refused_on: DAY }, { service_id: 'video', refused_on: DAY }] } }), true);
  assert.equal(await run({ event_vendors: { data: [] } }), false);
  assert.equal(await run({ event_vendors: two, rpc: { error: { message: 'x' } } }), null);
  assert.equal(await run({ event_vendors: { error: { message: 'x' } } }), null);
});

test('every screen that says a day is free asks it, and a refused read is said', () => {
  const page = src('app/vendor-dashboard/customers/page.tsx');
  assert.match(page, /const daySeatsUnread = [^;]*\|\| refusedCards === null;/);
  assert.match(page, /!bookedRead\.complete \|\| refusedCards === null \?/);
  assert.match(page, /\.\.\.\(refusedCards \? fullDaysAsBlocks\(fullPoolDays\(refusedCards, pools\)\) : \[\]\)/);
  assert.match(src('app/vendor-dashboard/customers/actions.ts'), /if \(refusedCards === null\) return null;/);
  assert.match(src('lib/spaces.server.ts'), /else if \(holds === null\)[\s\S]*else if \(full === null\)[\s\S]*else if \(!blocks\.complete\)/);
  assert.match(src('app/vendor-dashboard/invite/date-status-actions.ts'), /failed\.length > 0 \|\| refused === null/);
  assert.equal(src('lib/check-a-date.server.ts').match(/refused === null/g)?.length, 2);
});
