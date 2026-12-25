/**
 * EVENT READS FOR GUESTS GO THROUGH THE SERVER (25 Dec 2026).
 *
 * A person's own session answers which events they are on; what an invited row draws is then read on the server, with only
 * the columns the card needs. Executed on `fetchUserEvents` with a session that returns the seat and no event.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';

const realFetch = globalThis.fetch;
let asked: URL[] = [];
let refuse = false;
before(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://lab.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test-key';
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    asked.push(url);
    const row = { event_id: 'e-invited', display_name: 'Reunion', archived: false, is_primary: false, event_date: '2027-01-01', venue_name: 'Hall', venue_address: '1 Street' };
    return new Response(JSON.stringify(refuse ? { message: 'refused', code: '42501' } : [row]), { status: refuse ? 403 : 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});

const session = (rows: unknown[]) => {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'is']) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null, status: 200 }).then(ok);
  return { from: () => q } as unknown as SupabaseClient;
};
const hosted = { member_type: 'couple', event_id: 'e-mine', guest_id: null, seat: null, events: { event_id: 'e-mine', display_name: 'Mine', is_primary: true, event_date: null, venue_address: '2 Street' } };
const invited = { member_type: 'guest', event_id: 'e-invited', guest_id: 'g1', seat: { guest_id: 'g1' }, events: null };

test('an invited card is filled on the server, in one read of its own events, without the street address', async () => {
  const { fetchUserEvents } = await import('./events');
  asked = [];
  const [event] = await fetchUserEvents(session([hosted, invited]), 'u1', 'guest');
  assert.equal(event?.display_name, 'Reunion');
  assert.equal(event?.venue_name, 'Hall');
  assert.equal(event?.venue_address, null);
  assert.equal(asked.length, 1);
  assert.equal(asked[0]!.searchParams.get('event_id'), 'in.(e-invited)', 'only the invited seat is asked for');
});

test('somebody invited nowhere pays for no second read, and keeps their own address', async () => {
  const { fetchUserEvents } = await import('./events');
  asked = [];
  const [mine] = await fetchUserEvents(session([hosted]), 'u2', 'couple');
  assert.equal(mine?.venue_address, '2 Street');
  assert.equal(asked.length, 0);
});

test('a refused read empties the invited shelf only, and says so', async () => {
  const { fetchUserEvents, userEventsReadRefused, readYoursEventIds } = await import('./events');
  refuse = true;
  const log = console.error;
  console.error = () => {};
  try {
    const s = session([hosted, invited]);
    assert.deepEqual((await fetchUserEvents(s, 'u3', 'couple')).map((e) => e.event_id), ['e-mine']);
    assert.equal(await userEventsReadRefused(s, 'u3', 'guest'), true);
    assert.equal(await userEventsReadRefused(s, 'u3', 'couple'), false);
    assert.deepEqual(await readYoursEventIds(s, 'u3'), { ok: false });
  } finally {
    refuse = false;
    console.error = log;
  }
});

test('the account’s own pages read events on the server', () => {
  const read = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
  for (const f of [
    'app/(hub)/dashboard/page.tsx',
    'app/_components/account-switcher/get-switcher-data.ts',
    'app/dashboard/(account)/library/_data/photos-albums.ts',
    'app/dashboard/(account)/profile/page.tsx',
    'app/dashboard/(account)/people/_components/your-story-section.tsx',
    'app/receipts/order/[orderId]/page.tsx',
    'app/receipts/[receiptId]/page.tsx',
    'lib/payable-by-reference.ts',
    'lib/billing.ts',
    'lib/communities.ts',
  ])
    assert.doesNotMatch(read(f), /\bsupabase\s*\.from\('events'\)/, `${f} reads events on the person's own session`);
  assert.doesNotMatch(read('app/_components/unread-bell-badge.tsx'), /notification-places|from\('events'\)/, 'the bell asks the server');
  const route = read('app/api/notifications/places/route.ts');
  assert.ok(route.indexOf(".eq('user_id', user.id)") > 0 && route.indexOf(".eq('user_id', user.id)") < route.indexOf('fetchNotificationEventPlaces(supabase'), 'only events this login holds a notice about');
});
