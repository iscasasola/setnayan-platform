/** A supplier's API key reads of an event what its owner reads in the app: the guest list by the seat, the address by the reply. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import type { SupabaseClient } from '@supabase/supabase-js';

// The access read is server-only; under plain node that marker resolves to an empty module.
type Cjs = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown> };
const load = createRequire(import.meta.url);
const { Module } = load('node:module') as { Module: Cjs };
const STUB = join(process.cwd(), '__server_only_stub_api_access__.js');
Module._cache[STUB] = { exports: {}, loaded: true, filename: STUB, id: STUB, paths: [] };
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request: string, ...rest: unknown[]) {
  return request === 'server-only' ? STUB : resolve.call(this, request, ...rest);
};
const { eventForMember, mayReadGuestList } = load('./api-event-access') as typeof import('./api-event-access');

type Rows = Record<string, Record<string, unknown> | null>;
/** Every read answers the one row its table holds. */
const db = (rows: Rows) =>
  ({
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'not', 'in', 'order', 'limit']) q[m] = () => q;
      q.maybeSingle = async () => ({ data: rows[table] ?? null, error: null });
      return q;
    },
  }) as unknown as SupabaseClient;

const seat = (areas: Record<string, string | null>) => ({ permissions_json: { areas } });

test('the guest list opens for the hosts and for a seat with Guests open, and for nobody else', async () => {
  const may = (rows: Rows) => mayReadGuestList(db({ events: { event_date: '2099-01-01' }, ...rows }), 'e', 'u');
  assert.equal(await may({ event_members: { member_type: 'couple' } }), true);
  assert.equal(await may({ event_members: { member_type: 'coordinator' }, event_moderators: seat({ guest_list: 'view' }) }), true);
  assert.equal(await may({ event_members: { member_type: 'coordinator' }, event_moderators: seat({ guest_list: null, schedule: 'view' }) }), false);
  assert.equal(await may({ event_members: { member_type: 'coordinator' } }), false, 'a member with no live seat');
  assert.equal(await may({ event_members: { member_type: 'guest' } }), false, 'a guest');
});

test('the address opens for the event’s team, for a guest who replied, and for everyone on the day', async () => {
  const at = (event_date: string, member: { member_type: string; guest_id?: string } | null, rsvp: string | null = null) =>
    eventForMember(
      db({ guests: rsvp ? { rsvp_status: rsvp } : null }),
      { event_date, venue_name: 'The Hall', venue_address: '1 Street', venue_latitude: 14.6, venue_longitude: 121 },
      member,
    );
  const guest = { member_type: 'guest', guest_id: 'g' };
  assert.equal((await at('2099-01-01', { member_type: 'coordinator' })).venue_address, '1 Street');
  assert.equal((await at('2099-01-01', guest, 'attending')).venue_address, '1 Street');
  assert.equal((await at('2020-01-01', guest, 'pending')).venue_address, '1 Street');
  const waiting = await at('2099-01-01', guest, 'pending');
  assert.equal(waiting.venue_address, null);
  assert.equal(waiting.venue_latitude, null);
  assert.equal(waiting.venue_name, 'The Hall');
  assert.equal((await at('2099-01-01', { member_type: 'guest' })).venue_address, null, 'no guest row, no reply');
});

test('both addresses ask, and a refusal reads like an event that does not exist', () => {
  const api = join(__dirname, '..', 'app', 'api', 'v1', 'events', '[eventId]');
  const guests = readFileSync(join(api, 'guests', 'route.ts'), 'utf8');
  const answers = [...guests.matchAll(/apiErrorResponse\(404, ([^)]*)\)/g)].map((m) => m[1]);
  assert.equal(answers.length, 2);
  assert.equal(new Set(answers).size, 1, 'the two 404s differ');
  assert.ok(guests.indexOf('await mayReadGuestList(admin, eventUuid, auth.userId)') < guests.indexOf(".from('guests')"));
  assert.match(readFileSync(join(api, 'route.ts'), 'utf8'), /await eventForMember\(\s*admin,\s*data,/);
});
