/**
 * A CONFIRMED BOOKING HOLDS ITS DAY. The server holds and gives back for whoever was allowed to act, only on a booking it
 * read back as one of that event; a booking never held is held on the shop's next visit; and "your date is held" is said
 * only of a day that is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { acquireSchedulePoolsForBooking, bookingDayHeld, releaseSchedulePoolsForBooking } from './schedule-pools';
import { unheldBookings, unheldDayWords, type ConfirmedBookingRow } from './unheld-days';
import { paymentNoteWords } from './payment-note-words';
import { cancelRefusalForHelper, cancelRefusalOf } from './booking-cancel-refusal';
import { SLOW_FAILURE_MS, readTwice } from './read-twice';

const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const ACTIONS = src('app/dashboard/[eventId]/vendors/actions.ts');
const body = (name: string, from = ACTIONS) => {
  const i = from.indexOf(`function ${name}(`);
  assert.ok(i > -1, name);
  const next = from.slice(i + 1).search(/\n(export )?(async )?function /);
  return next === -1 ? from.slice(i) : from.slice(i, i + 1 + next);
};

type Row = Record<string, unknown>;
/** A small database: rows by table, filtered by `eq`, and every function called with what. */
function lab(tables: Record<string, Row[]>, answer: Record<string, unknown> = {}) {
  const calls: { name: string; args: Row }[] = [];
  const c = {
    from(table: string) {
      let rows = tables[table] ?? [];
      let single = false;
      const q: Row = {};
      for (const m of ['select', 'limit']) q[m] = () => q;
      q.is = (k: string) => ((rows = rows.filter((r) => r[k] == null)), q);
      q.neq = (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] !== v)), q);
      q.eq = (k: string, v: unknown) => ((rows = rows.filter((r) => r[k.split('.').pop()!] === v)), q);
      q.maybeSingle = () => ((single = true), q);
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null }).then(ok);
      return q;
    },
    rpc: async (name: string, args: Row) => (calls.push({ name, args }), { data: name === 'resolve_schedule_pool' ? 'crew' : (answer[name] ?? { status: 'ok' }), error: null }),
  } as unknown as SupabaseClient;
  return { c, asked: (name: string) => calls.filter((x) => x.name === name).map((x) => x.args) };
}
const LINE = { vendor_id: 'line', event_id: 'ours', marketplace_vendor_id: 'shop', service_id: null, category: 'photo', event_vendor_package_id: 'pack' };
async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; said: unknown[][] }> {
  const said: unknown[][] = [];
  const keep = console.error;
  console.error = (...a: unknown[]) => void said.push(a);
  try {
    return { value: await run(), said };
  } finally {
    console.error = keep;
  }
}

test('a booking of another event is never passed on, to hold or to give back', async () => {
  const { c, asked } = lab({ event_vendors: [LINE] });
  assert.equal((await acquireSchedulePoolsForBooking(c, 'theirs', 'line')).status, 'no_pools');
  const { value, said } = await quietly(() => releaseSchedulePoolsForBooking(c, 'theirs', 'line', 'host_cancelled'));
  assert.equal(value, null);
  assert.match(JSON.stringify(said), /"line".*not a booking of this event/);
  assert.deepEqual([asked('acquire_schedule_pools'), asked('release_schedule_pools')], [[], []]);
});

test('its own event’s is, and a day that was not given back is logged with its booking', async () => {
  const ours = lab({ event_vendors: [LINE] });
  assert.equal((await acquireSchedulePoolsForBooking(ours.c, 'ours', 'line')).status, 'ok');
  assert.deepEqual(ours.asked('acquire_schedule_pools'), [{ p_event_id: 'ours', p_event_vendor_id: 'line', p_pool_ids: ['crew'] }]);
  const { said } = await quietly(() => releaseSchedulePoolsForBooking(lab({ event_vendors: [LINE] }, { release_schedule_pools: { status: 'not_authorized' } }).c, 'ours', 'line', 'host_cancelled'));
  assert.match(JSON.stringify(said), /was not given back.*"line"/);
});

test('a package already held on another of its lines takes no second seat', async () => {
  const seat = { pool_id: 'crew', booked_date: '2027-12-18', event_vendor_package_id: 'pack', event_vendor_id: 'main', released_at: null };
  const held = lab({ event_vendors: [LINE], vendor_schedule_pool_bookings: [seat] });
  assert.equal((await acquireSchedulePoolsForBooking(held.c, 'ours', 'line')).status, 'ok');
  assert.deepEqual(held.asked('acquire_schedule_pools'), []);
  assert.equal(await bookingDayHeld(held.c, { eventId: 'ours', eventVendorId: 'line', packageBookingId: 'pack' }), true);
  assert.equal(await bookingDayHeld(held.c, { eventId: 'ours', eventVendorId: 'line', packageBookingId: null }), false);
});

test('every hold and give-back of the couple’s side reads its booking back and comes after its own check', () => {
  assert.doesNotMatch(ACTIONS, /\b(acquireSchedulePools|releaseSchedulePools)\(/, 'only the two that read the booking back');
  for (const [action, check] of [
    ['updateVendorStatus', 'ONLY_A_HOST_BOOKS'],
    ['finalizeVendor', 'refuseLimitedHelper('],
    ['revertVendorToConsidering', 'refuseLimitedHelper('],
    ['recordDeposit', 'ONLY_A_HOST_PAYS'],
  ] as const) {
    const b = body(action);
    const first = b.search(/SchedulePoolsForBooking\(/);
    assert.ok(b.indexOf(check) > -1 && first > b.indexOf(check), action);
  }
  for (const action of ['deleteVendor', 'cancelBookingAsHost']) assert.doesNotMatch(body(action), /SchedulePoolsForBooking/, `${action}: the seat goes with the row`);
});

test('a hold the server was refused books and records nothing', () => {
  for (const action of ['updateVendorStatus', 'recordDeposit']) {
    assert.match(body(action), /acq\.status === 'error' \|\| acq\.status === 'not_authorized'\) \{[^}]*DATE_NOT_CHECKED_NOTHING_RECORDED/, action);
    assert.match(body(action), /\.select\('vendor_id'\);\s*if \(\w+ \|\| \(\w+ \?\? \[\]\)\.length === 0\)/, `${action}: a change that moved no row did not happen`);
  }
});

const row = (over: Partial<ConfirmedBookingRow>): ConfirmedBookingRow => ({
  vendor_id: 'b', event_id: 'e', event_vendor_package_id: null, events: { event_date: '2027-12-18', event_date_precision: 'day' }, vendor_schedule_pool_bookings: [], ...over,
});
test('looked at: coming, to the day, without a live seat; a seat given back on purpose is told apart', () => {
  const on = (over: Partial<ConfirmedBookingRow>, ...more: ConfirmedBookingRow[]) => unheldBookings([row(over), ...more], '2027-06-01').map((b) => [b.eventVendorId, b.givenBack]);
  assert.deepEqual(on({}), [['b', false]]);
  assert.deepEqual(on({ vendor_schedule_pool_bookings: [{ released_at: '2027-01-01' }] }), [['b', true]]);
  assert.deepEqual(on({ vendor_schedule_pool_bookings: [{ released_at: '2027-01-01' }, { released_at: null }] }), []);
  assert.deepEqual(on({ events: { event_date: '2027-05-31', event_date_precision: 'day' } }), []);
  assert.deepEqual(on({ events: { event_date: '2027-12-01', event_date_precision: 'month' } }), []);
  assert.deepEqual(on({ events: null }), []);
  const main = row({ vendor_id: 'main', event_vendor_package_id: 'p', vendor_schedule_pool_bookings: [{ released_at: null }] });
  assert.deepEqual(on({ event_vendor_package_id: 'p' }, main), [], 'a line of a held package');
});

test('what the shop reads', () => {
  assert.equal(unheldDayWords('full'), 'This booking’s date isn’t held in your calendar: that day is already full.');
  assert.equal(unheldDayWords('blocked'), 'This booking’s date isn’t held in your calendar: that day is closed.');
  assert.equal(unheldDayWords('locked'), unheldDayWords('blocked'));
  assert.equal(unheldDayWords('given_back'), 'This booking’s date isn’t held in your calendar.');
  for (const s of ['ok', 'no_date', 'no_pools', 'error', 'not_authorized'] as const) assert.equal(unheldDayWords(s), null, s);
});

test('the shop’s pages never wait for it', () => {
  for (const [p, tag] of [['app/vendor-dashboard/page.tsx', 'UnheldDaysOnToday'], ['app/vendor-dashboard/clients/[eventId]/page.tsx', 'UnheldDayOnBooking']] as const)
    assert.match(src(p), new RegExp(`<Suspense fallback=\\{null\\}>\\s*<${tag} `), p);
});

test('“your date is held” is said only of a day that is', () => {
  const card = src('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.match(card, /\{dayHeld \? 'First payment · your date is held' : 'First payment recorded'\}/);
  for (const said of card.match(/.{0,60}your date is held/g) ?? []) assert.match(said, /dayHeld \?/);
  for (const said of ACTIONS.match(/.{0,30} and the date is held/g) ?? []) assert.match(said, /dayHeld \?/);
  assert.equal(paymentNoteWords('Deposit (date held · awaiting ' + 'vendor confirmation)'), 'Reservation fee · waiting for the supplier to confirm');
});

test('only a host is offered “Record payment”: anybody else reads who can', () => {
  const card = src('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.match(card, /<ChatReadOnly value=\{reads \|\| !mayPay\}>/);
  assert.match(card, /\{readOnly && payDue \? \([\s\S]{0,160}\{ONLY_A_HOST_PAYS\}/);
  assert.match(src('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), /mayPay=\{isHost\}/);
  assert.match(src('app/dashboard/[eventId]/vendors/_actions/pay-sheet.ts'), /\[mayPay, money,[\s\S]{0,60}\[\s*mayAnswerQuotes\(supabase, eventId\)/);
});

test('a failure is asked again only when it came quickly', async (t) => {
  const asks = async (ms: number) => {
    let now = 0;
    let count = 0;
    const clock = t.mock.method(performance, 'now', () => now);
    await readTwice(async () => ((now += ms), (count += 1), { error: 'no answer' }));
    clock.mock.restore();
    return count;
  };
  assert.deepEqual([await asks(100), await asks(SLOW_FAILURE_MS - 1), await asks(SLOW_FAILURE_MS), await asks(7_000)], [2, 2, 1, 1]);
});

test('a handover that did not move the booking on keeps the receipt, and is logged with the booking', () => {
  const ack = body('acknowledgeHandover');
  assert.match(ack, /await updateVendorStatus\(fd\);\s*\} catch \(e\) \{\s*console\.error\('[^']+', eventVendorId, e\);\s*\}/);
});

test('the visit asks for the confirmed bookings once, holds what was never held, and says why one could not be', async () => {
  const asked: unknown[][] = [];
  const booking = (vendor_id: string, seats: { released_at: string | null }[]) => ({
    ...LINE, vendor_id, event_vendor_package_id: null, events: { event_date: '2099-06-02', event_date_precision: 'day' }, vendor_schedule_pool_bookings: seats,
  });
  const rows = [booking('never', []), booking('given', [{ released_at: 'x' }]), booking('held', [{ released_at: null }])];
  let holds = lab({ event_vendors: [{ ...LINE, vendor_id: 'never', event_vendor_package_id: null }] }, { acquire_schedule_pools: { status: 'full' } });
  let listReads = 0;
  const admin = {
    from(table: string) {
      let list = false;
      const q: Row = {};
      const plain = holds.c.from(table as never) as unknown as Row;
      // Two relationships join a booking to its event: the read says which, or the database refuses it whole.
      q.select = (cols: string) => ((list = cols.includes('vendor_schedule_pool_bookings')), assert.ok(!list || cols.includes('events!event_vendors_event_id_fkey!inner(')), list ? ((listReads += 1), q) : plain);
      for (const m of ['eq', 'is', 'not', 'in', 'gte', 'order', 'limit']) q[m] = (...a: unknown[]) => (asked.push([m, ...a]), q);
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
      return q;
    },
    rpc: (name: string, args: Row) => (holds.c.rpc as unknown as (n: string, a: Row) => unknown)(name, args),
  };
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = { 'server-only': {}, '@/lib/supabase/admin': { createAdminClient: () => admin } };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
  try {
    const { holdUnheldDays } = await import('./unheld-days.server');
    const { value: lines } = await quietly(() => holdUnheldDays('shop'));
    assert.deepEqual(lines.map((l) => [l.eventVendorId, l.text]), [['never', unheldDayWords('full')], ['given', unheldDayWords('given_back')]]);
    assert.deepEqual(holds.asked('acquire_schedule_pools').map((a) => a.p_event_vendor_id), ['never'], 'only the one never held is tried');
    assert.equal(listReads, 1);
    const statuses = asked.find((a) => a[0] === 'in')?.[2] as string[];
    assert.ok(statuses.includes('contracted') && statuses.includes('deposit_paid') && !statuses.includes('shortlisted'), String(statuses));
    assert.ok(asked.some((a) => a[0] === 'eq' && a[1] === 'marketplace_vendor_id' && a[2] === 'shop') && asked.some((a) => a[0] === 'limit'));
    holds = lab({ event_vendors: [{ ...LINE, vendor_id: 'never', event_vendor_package_id: null }] });
    assert.deepEqual((await holdUnheldDays('shop')).map((l) => l.eventVendorId), ['given'], 'held now: nothing to say');
  } finally {
    Mod._load = load;
  }
});

test('a day that is not held is written on Today itself, not only behind the bell', () => {
  const line = src('app/vendor-dashboard/_components/unheld-day-lines.tsx');
  assert.doesNotMatch(line, /<Notice\b/);
  assert.match(line, /UnheldDaysOnToday[\s\S]*const lines = await holdUnheldDays\(vendorProfileId\);[\s\S]*<UnheldDayLines lines=\{lines\} named/);
});

test('“Cancel booking” is offered only where the press goes through, and a helper reads what they can do', () => {
  const page = src('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.match(page, /cancelStands = offersCancel \? await whyBookingNotTakenBack\(supabase, eventId, \{ vendorId \}, 'remove'\) : null/);
  assert.ok(page.indexOf('if (cancelStands) {') < page.indexOf('<CancelBookingButton'), 'asked before the button is drawn');
  assert.match(body('cancelBookingAsHost'), /whyBookingNotTakenBack\(supabase, eventIdRaw, \{ vendorId: ev\.vendor_id \}, 'remove'\)/, 'the same question');
  // A confirmed payment and no first-payment marker: the marker alone says nothing moved.
  const row = { vendor_id: 'line', status: 'contracted', marketplace_vendor_id: 'shop', deposit_recorded_at: null, deposit_acknowledged_at: null, deposit_declined_at: null };
  const paid = { vendor_id: 'line', amount_php: 30_000, vendor_confirmed_at: 'x', payment_refused_at: null, is_deposit_record: false };
  const why = cancelRefusalOf([row] as never, [paid] as never, 'remove');
  assert.equal(why?.way, 'dispute');
  assert.match(cancelRefusalForHelper(why!), /Only the hosts can report a problem with a payment\.$/);
  assert.match(cancelRefusalForHelper(cancelRefusalOf([row] as never, [{ ...paid, vendor_confirmed_at: null }] as never, 'remove')!), /Ask the hosts\.$/);
  assert.equal(cancelRefusalOf([row] as never, [], 'remove'), null);
});
