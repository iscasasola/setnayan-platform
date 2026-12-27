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
  poolIdsOfBooking,
  resolvePoolIdsForCategory,
  resolvePoolIdsForService,
} from './schedule-pools';
import { lockAgreeNotice } from './lock-answer-notice';

type Answer = { data: unknown; error: unknown };
const FAILED: Answer = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };

/** Each table or function answers what `answers` says; `rpcs` keeps what was called. */
function client(answers: Record<string, Answer>) {
  const rpcs: string[] = [];
  const say = (name: string): Answer => answers[name] ?? { data: null, error: null };
  const c = {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'maybeSingle']) q[m] = () => q;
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

test('every door that asks refuses on it, before it writes', () => {
  const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
  const host = read('app/dashboard/[eventId]/vendors/actions.ts');
  assert.equal([...host.matchAll(/await resolvePoolIdsForService\(/g)].length, 2);
  assert.equal([...host.matchAll(/if \(!poolIds\) (?:throw new Error\(DATE_NOT_CHECKED_NOTHING_RECORDED\)|return \{ status: 'error', message: DATE_NOT_CHECKED_NOTHING_RECORDED \})/g)].length, 2);
  assert.doesNotMatch(host, /message: acq\.message|new Error\(acq\.message\)/, 'never the database’s own words');
  const yes = read('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const asked = yes.indexOf('await fullSchedulesOfAsk(');
  assert.match(yes.slice(asked, asked + 260), /if \(!full\) redirect\([^\n]*lock_agree=date_not_checked/);
  assert.ok(asked < yes.indexOf("supabase.rpc('vendor_agree_to_lock'"));
  for (const words of [DATE_NOT_CHECKED_NOTHING_RECORDED, lockAgreeNotice('date_not_checked', {})?.text ?? '']) {
    assert.match(words, /^We couldn['’]t check the date just now, so nothing was (?:booked|recorded)\. Please try again\.$/);
  }
});
