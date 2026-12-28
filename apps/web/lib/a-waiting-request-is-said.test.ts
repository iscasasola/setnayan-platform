/**
 * ⏳ A REQUEST THAT WAITS IS SAID, AND NOTHING FROM IT IS SHOWN (`lib/waiting-request.server.ts`), and the join page says
 * what works before anybody types a name.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { SeatToConnect } from '@/lib/event-account-link';
import type { RequestKeyRead } from '@/lib/request-key.server';

type Row = Record<string, unknown>;
const EVENT = 'e0000000-0000-4000-8000-000000000001';
/** What `readRememberedRequest` hands back, in its own type: a made-up shape would pass here and fail on the page. */
let remembered: Pick<RequestKeyRead, 'state'> | null = null;
let rows: Record<string, Row[]> = {};
let failing = '';
const picked: string[] = [];
/** What the invitation's own door would find for this account (`findSeatToConnect`). */
let seat: Pick<SeatToConnect, 'via' | 'refusal' | 'name'> | null = null;

{
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = {
    'server-only': {},
    '@/lib/request-key.server': { readRememberedRequest: async () => remembered },
    '@/lib/event-account-link': { findSeatToConnect: async () => seat },
    '@/lib/supabase/error-detect': { logQueryError: () => undefined },
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
}

const db = {
  from(table: string) {
    const asks: ((r: Row) => boolean)[] = [];
    const q = {
      select: (c: string) => (picked.push(`${table}:${c}`), q),
      eq: (c: string, v: unknown) => (asks.push((r) => r[c] === v), q),
      is: (c: string, v: unknown) => (asks.push((r) => (r[c] ?? null) === v), q),
      ilike: (c: string, v: string) => (asks.push((r) => String(r[c] ?? '').toLowerCase() === v.replace(/\\(.)/g, '$1').toLowerCase()), q.limit()),
      limit: async () => (failing === table ? { data: null, error: { message: 'refused' } } : { data: (rows[table] ?? []).filter((r) => asks.every((a) => a(r))), error: null }),
    };
    return q;
  },
};
const ask = async (user: Row) => (await import('./waiting-request.server')).waitingRequestOf(db as never, EVENT, user as never);
const request = { guest_id: 'g1', event_id: EVENT, entry_source: 'self_added_unlisted', email: 'ana_lab@join.test' };
const ana = { id: 'u1', email: 'Ana_Lab@join.test', email_confirmed_at: '2026-12-01' };

test('1 · the account whose address is on a waiting request is told that one waits — and only that', async () => {
  rows = { guests: [request] };
  assert.deepEqual(await ask(ana), { here: false });
  assert.deepEqual(picked, ['guest_claims:target_guest_id', 'guests:guest_id, email'], 'nothing the asker wrote is read but the address that is compared');
  assert.equal(await ask({ ...ana, email_confirmed_at: null }), null, 'an address nobody confirmed');
  assert.equal(await ask({ id: 'u2', email: 'anaxlab@join.test', email_confirmed_at: '2026-12-01' }), null, 'an underscore is a letter, not a wildcard');
  assert.equal(await ask({ id: 'u2' }), null, 'an account without an address');
});

test('2 · let in, or declined: nothing waits', async () => {
  rows = { guests: [{ ...request, entry_source: 'host_seeded' }] };
  assert.equal(await ask(ana), null);
  rows = { guests: [{ ...request, deleted_at: '2026-12-02' }] };
  assert.equal(await ask(ana), null);
});

test('3 · the account that asked is known without an address; the browser that asked has the door', async () => {
  rows = { guests: [{ ...request, email: null }], guest_claims: [{ event_id: EVENT, claimer_user_id: 'u1', status: 'pending_review', target_guest_id: 'g1' }] };
  assert.deepEqual(await ask({ id: 'u1' }), { here: false });
  assert.equal(await ask({ id: 'u3' }), null);
  remembered = { state: { kind: 'pending' } };
  assert.deepEqual(await ask({ id: 'u3' }), { here: true });
  remembered = { state: { kind: 'declined' } };
  assert.equal(await ask({ id: 'u3' }), null);
  remembered = null;
});

test('4 · a read that fails says nothing', async () => {
  rows = { guests: [request] };
  failing = 'guests';
  assert.equal(await ask(ana), null);
  failing = '';
});

test('5 · signed out with no live link, the join page answers before it draws a name', () => {
  const page = readFileSync('app/join/[eventId]/page.tsx', 'utf8');
  const said = page.indexOf('inviteLinkIsLive(admin, eventId)');
  assert.ok(said > 0 && said < page.indexOf('<JoinFlow\n'));
  const landing = readFileSync('app/[slug]/_components/private-landing.tsx', 'utf8');
  assert.match(landing, /waitingRequest\?\.here && event\.slug/, 'the door to the request is for the browser that sent it');
});

test('6 · an account on the list whose invitation is not opened is told so, only where the door would open', async () => {
  const invited = async (user: Row) => (await import('./waiting-request.server')).invitationWaitsFor(db as never, EVENT, user as never);
  rows = {};
  seat = { via: 'email', refusal: null, name: 'Ana Lab' };
  assert.equal(await invited(ana), true, 'a yes, and nothing of the seat');
  assert.equal(await invited({ ...ana, email_confirmed_at: null }), false, 'an address nobody confirmed');
  rows = { event_members: [{ id: 'm1', event_id: EVENT, user_id: 'u1' }] };
  assert.equal(await invited(ana), false, 'already inside, or left: that door sends them straight back');
  rows = {};
  failing = 'event_members';
  assert.equal(await invited(ana), false, 'a read that fails');
  failing = '';
  for (const none of [null, { ...seat, via: 'cookie' as const }, { ...seat, refusal: 'manager' as const }]) {
    seat = none;
    assert.equal(await invited(ana), false);
  }
});
