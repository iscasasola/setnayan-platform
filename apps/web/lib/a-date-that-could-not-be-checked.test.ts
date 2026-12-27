/**
 * A DAY THAT COULD NOT BE CHECKED IS NOT BOOKED. A service with no calendar goes on as before; a calendar that could not
 * be READ is another answer, and every door refuses on it in words. The resolvers run here, each read failing in turn.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import {
  DATE_NOT_CHECKED_NOTHING_RECORDED,
  acquireSchedulePoolsForBooking,
  fullSchedulesOfAsk,
  poolIdsOfBooking,
  resolvePoolIdsForCategory,
  resolvePoolIdsForService,
} from './schedule-pools';
import { lockAgreeNotice } from './lock-answer-notice';

type Answer = { data: unknown; error: unknown };
const FAILED: Answer = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };

/** Each table or function answers what `answers` says; `blip` fails once, then answers; `rpcs` keeps what was called. */
function client(answers: Record<string, Answer>, blip = '') {
  const rpcs: string[] = [];
  let failed = false;
  const say = (name: string): Answer => {
    if (name === blip && !failed) {
      failed = true;
      return FAILED;
    }
    return answers[name] ?? { data: null, error: null };
  };
  const c = {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'maybeSingle']) q[m] = () => q;
      q.then = (ok: (v: Answer) => unknown) => Promise.resolve(say(table)).then(ok);
      return q;
    },
    rpc: async (name: string) => {
      rpcs.push(name);
      return say(name);
    },
  } as unknown as SupabaseClient;
  return { c, rpcs };
}

async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; said: string[] }> {
  const said: string[] = [];
  const [error, warn] = [console.error, console.warn];
  console.error = (...a: unknown[]) => void said.push(String(a[0]));
  console.warn = () => undefined;
  try {
    return { value: await run(), said };
  } finally {
    console.error = error;
    console.warn = warn;
  }
}

const WHOLE: Record<string, Answer> = {
  vendor_services: { data: { category: 'catering' }, error: null },
  vendor_service_halls: { data: [], error: null },
  vendor_schedule_calendar_services: { data: null, error: null },
  vendor_service_links: { data: [{ linked_canonical_service: 'florist' }], error: null },
  resolve_schedule_pool: { data: 'pool-1', error: null },
};
const BOOKING = { marketplace_vendor_id: 'shop', service_id: 'card', category: null };

test('a whole answer holds its calendars, and a service with none has none', async () => {
  const whole = await quietly(() => resolvePoolIdsForService(client(WHOLE).c, 'shop', 'card'));
  assert.deepEqual(whole.value, ['pool-1']);
  const none = await quietly(() => resolvePoolIdsForService(client({}).c, 'shop', 'card'));
  assert.deepEqual([none.value, none.said], [[], []], 'no calendar is an answer, not a failure');
});

for (const read of Object.keys(WHOLE)) {
  test(`${read}: one blip does not stop a booking`, async () => {
    const { value, said } = await quietly(() => resolvePoolIdsForService(client(WHOLE, read).c, 'shop', 'card'));
    assert.deepEqual([value, said], [['pool-1'], []]);
  });

  test(`${read} that could not be read is no answer, and is logged`, async () => {
    const { value, said } = await quietly(() => resolvePoolIdsForService(client({ ...WHOLE, [read]: FAILED }).c, 'shop', 'card'));
    assert.equal(value, null);
    assert.ok(said.some((l) => l.startsWith('[supabase-error] ') && l.includes(read)), said.join(' | '));
  });
}

test('a booking by its category says the same', async () => {
  const { value } = await quietly(() => resolvePoolIdsForCategory(client({ resolve_schedule_pool: FAILED }).c, 'shop', 'catering'));
  assert.equal(value, null);
  assert.deepEqual(await resolvePoolIdsForCategory(client({}).c, 'shop', 'catering'), []);
});

test('the deposit step records a failure, and never "no calendar", when a read failed', async () => {
  const row = { data: BOOKING, error: null };
  for (const answers of [{ event_vendors: FAILED }, { ...WHOLE, event_vendors: row, vendor_service_links: FAILED }]) {
    const { c, rpcs } = client(answers);
    const { value } = await quietly(() => acquireSchedulePoolsForBooking(c, 'event', 'booking'));
    assert.equal(value.status, 'error');
    assert.ok(!rpcs.includes('acquire_schedule_pools'), 'half a list holds nothing');
  }
  assert.equal((await quietly(() => poolIdsOfBooking(client({ ...WHOLE, vendor_services: FAILED }).c, BOOKING))).value, null);
  assert.deepEqual(await acquireSchedulePoolsForBooking(client({}).c, 'event', 'booking'), { status: 'no_pools' });
});

test('a schedule that could not hold the seat is asked twice, then said', async () => {
  const answers = { ...WHOLE, event_vendors: { data: BOOKING, error: null }, acquire_schedule_pools: { data: { status: 'ok' }, error: null } };
  const once = client(answers, 'acquire_schedule_pools');
  assert.equal((await quietly(() => acquireSchedulePoolsForBooking(once.c, 'event', 'booking'))).value.status, 'ok');
  assert.equal(once.rpcs.filter((r) => r === 'acquire_schedule_pools').length, 2);
  const never = client({ ...answers, acquire_schedule_pools: FAILED });
  assert.equal((await quietly(() => acquireSchedulePoolsForBooking(never.c, 'event', 'booking'))).value.status, 'error');
});

const ASK = {
  event_vendors: { data: { ...BOOKING, event_id: 'event', requested_service_ids: null, service_time_slot_id: null, booked_quantity: null }, error: null },
  current_vendor_profile_ids: { data: ['shop'], error: null },
};
test('the supplier’s yes: full, none full, not theirs, and could not be read are four answers', async () => {
  const asked = async (more: Record<string, Answer>) => {
    const { c } = client({ ...WHOLE, ...ASK, ...more });
    return (await quietly(() => fullSchedulesOfAsk(c, 'booking', c))).value;
  };
  assert.deepEqual(await asked({ vendor_card_schedules_on: { data: { status: 'schedule_full', full: ['Crew A'] }, error: null } }), ['Crew A']);
  assert.deepEqual(await asked({ vendor_card_schedules_on: { data: { status: 'ok' }, error: null } }), []);
  assert.equal(await asked({ vendor_card_schedules_on: { data: { status: 'not_authorized' }, error: null } }), null, 'their own ask, refused: not checked');
  assert.deepEqual(await asked({ current_vendor_profile_ids: { data: ['another'], error: null }, agent_assigned_service_ids: { data: [], error: null } }), []);
  for (const read of ['event_vendors', 'current_vendor_profile_ids', 'vendor_service_halls', 'resolve_schedule_pool', 'vendor_card_schedules_on']) {
    assert.equal(await asked({ [read]: FAILED }), null, read);
  }
});

test('a refused payment keeps what was typed and the proof that was picked', () => {
  const form = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx'), 'utf8'));
  const press = form.slice(form.indexOf('function handleSubmit('), form.indexOf('const heroCentavos'));
  assert.match(press, /e\.preventDefault\(\)/, 'the browser does not take the form away');
  assert.match(press, /if \(result\.status === 'ok'\) \{\s*setOpen\(false\);\s*\}/, 'the form closes only when it was recorded');
  assert.equal([...press.matchAll(/setOpen\(/g)].length, 1);
  assert.doesNotMatch(form, /\.reset\(\)|<form action=/, 'nothing empties the form');
});

test('every door that asks refuses on it, before it writes', () => {
  const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
  const host = read('app/dashboard/[eventId]/vendors/actions.ts');
  assert.equal([...host.matchAll(/await resolvePoolIdsForService\(/g)].length, 2);
  assert.equal([...host.matchAll(/if \(!poolIds\) (?:throw new Error\(DATE_NOT_CHECKED_NOTHING_RECORDED\)|return \{ status: 'error', message: DATE_NOT_CHECKED_NOTHING_RECORDED \})/g)].length, 2);
  assert.doesNotMatch(host, /message: acq\.message|new Error\(acq\.message\)/, 'never the database’s own words');
  const yes = read('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const asked = yes.indexOf('await fullSchedulesOfAsk(');
  assert.match(yes.slice(asked, asked + 260), /if \(!full\) redirect\([^\n]*lock_agree=date_not_checked/);
  const agree = yes.indexOf("supabase.rpc('vendor_agree_to_lock'");
  const halls = yes.indexOf("supabase.rpc('vendor_card_halls_on'");
  assert.match(yes.slice(halls, halls + 620), /if \(hallsErr \|\| h\.status === 'not_authorized'\) \{[\s\S]*lock_agree=date_not_checked/);
  const closed = yes.indexOf('await closedDayOfAsk(');
  assert.match(yes.slice(closed, closed + 320), /if \(closedDay\) \{\s*redirect\([^\n]*'day_closed' : 'date_not_checked'/);
  assert.ok([halls, asked, closed].every((at) => at > 0 && at < agree));
  for (const words of [DATE_NOT_CHECKED_NOTHING_RECORDED, lockAgreeNotice('date_not_checked', {})?.text ?? '']) {
    assert.match(words, /^We couldn['’]t check the date just now, so nothing was (?:booked|recorded)\. Please try again\.$/);
  }
});
