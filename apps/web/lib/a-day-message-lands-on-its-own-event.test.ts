/**
 * a-day-message-lands-on-its-own-event.test.ts — A GUEST'S MESSAGE REACHES THE COORDINATOR OF THE EVENT IT WAS WRITTEN ON,
 * NEVER ANOTHER (#8909 review 1, blocker B1 — the papic guest-capture blocker of 23 Oct 2026, same fix).
 *
 * ⚖ One browser can hold passes to two weddings: the active pass (the last invitation opened) and the pass book (every
 * other one). The day-message route used to read `readGuestSession()` with no event — the ACTIVE pass — so a guest on
 * wedding X's Event Hub, whose active pass was wedding Y's, wrote to Y's coordinator, under Y's guest row.
 *
 * Held here against the REAL route and the REAL cookie reader (cookies, auth and database answered by stand-ins — the
 * harness of `the-reply-is-sent-as-who-the-hub-says.test.ts`):
 *   1 · active pass on Y, X's pass in the book, the door on X's page sends → the writer is called for X's guest ON X;
 *   2 · the door on an event this browser holds NO pass for (Z) → 409 other_event; the writer is never called;
 *   3 · no event named → 400; the writer is never called (the door always names it);
 *   4 · the notices the writer wrote each get their phone notice through the one push gate (`pushForBellRow`), for
 *       the event the message was written on;
 *   5 · once the writer has written the row, the route answers 200 whatever follows (#8909 review 2, item 3): a push
 *       that throws, and a `to` it cannot read, never answer 500 — the guest's retry would send the message twice.
 *       The gate's own level check sits inside its try.
 *
 * Sabotages seen red (each restored): the route back on `readGuestSession()` (1 and 2 red) · the mismatch check removed
 * (2 red) · `p_event_id` dropped from the RPC call (1 red) · the push loop removed (4 red) · `allSettled` back to
 * `Promise.all` (5 red) · the `if (!to) return … 500` restored (5 red) · the gate's `try {` moved back below its level
 * check (5 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage = AsyncLocalStorage;
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://db.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-0123456789abcdef';
process.env.GUEST_SESSION_SECRET = 'a-guest-session-secret-for-tests-only-0123456789';

let jar = new Map<string, string>();
const store = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  has: (name: string) => jar.has(name),
  set: () => undefined,
  delete: () => undefined,
};
type Pushed = { userId: string; type: string; title: string; body: string | null; relatedUrl: string | null; eventId: string | null };
const pushed: Pushed[] = [];
/** Test 5: the push gate throws (a later change letting one escape), and the writer answers a `to` nobody can read. */
let pushThrows = false;
let rpcTo: unknown = 'coordinator';
{
  const Module = require('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = Module._load;
  Module._load = function (request: string, ...rest: unknown[]) {
    if (request === 'next/headers') return { cookies: async () => store, headers: async () => new Headers() };
    if (request === 'server-only') return {};
    // The one push gate, recorded (its own gate and template are held by every-push-goes-through-the-template.test.ts).
    if (request === '@/lib/notification-emit') {
      return {
        pushForBellRow: async (n: Pushed) => {
          if (pushThrows) throw new Error('push gate fell over');
          pushed.push(n);
        },
      };
    }
    // The day is open (the clock itself is held by its own tests); this file is about WHICH event.
    if (request === '@/lib/event-clock.server') return { eventClockNow: () => ({ theDayOpen: true }) };
    return real.call(this, request, ...rest);
  };
}

const { signGuestSession, forgetRecentGuestSessionChecksForTest, GUEST_SESSION_COOKIE_NAME, signGuestPassBook } =
  require('./guest-session') as typeof import('./guest-session');
const { GUEST_PASS_BOOK_COOKIE_NAME } = require('./guest-pass-book') as typeof import('./guest-pass-book');
const { POST } = require('../app/api/guest/day-message/route') as typeof import('../app/api/guest/day-message/route');

const EVENT_X = '00000000-0000-4000-8000-0000000000e1'; // the page the guest is on
const EVENT_Y = '00000000-0000-4000-8000-0000000000e2'; // the active pass's wedding
const EVENT_Z = '00000000-0000-4000-8000-0000000000e3'; // a wedding this browser holds no pass for
const GUEST_ON_X = '00000000-0000-4000-8000-00000000a001';
const GUEST_ON_Y = '00000000-0000-4000-8000-00000000a002';
const COORDINATOR_OF_X = '00000000-0000-4000-8000-0000000000c1';
const guests = [
  { guest_id: GUEST_ON_X, event_id: EVENT_X, qr_token: 'qr_tok_x_aaaaaaaaaaaaaaaaaaaaaaaa', slug: 'x-wedding' },
  { guest_id: GUEST_ON_Y, event_id: EVENT_Y, qr_token: 'qr_tok_y_bbbbbbbbbbbbbbbbbbbbbbbb', slug: 'y-wedding' },
];

type RpcCall = { p_guest_id: string; p_event_id?: string; p_body: string };
const rpcCalls: RpcCall[] = [];

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (url.includes('/auth/v1/user')) return json({ message: 'no session' }, 401);
  const u = new URL(url);
  const eq = (k: string) => {
    const v = u.searchParams.get(k);
    return v?.startsWith('eq.') ? v.slice(3) : null;
  };
  if (u.pathname.endsWith('/rest/v1/guests')) {
    const one = eq('guest_id');
    return json(
      guests.filter((g) => !one || g.guest_id === one).map((g) => ({ guest_id: g.guest_id, qr_token: g.qr_token, events: { slug: g.slug } })),
    );
  }
  if (u.pathname.endsWith('/rest/v1/events')) {
    return json({ event_date: '2026-12-08', event_end_date: null, venue_latitude: null, venue_longitude: null });
  }
  if (u.pathname.endsWith('/rest/v1/rpc/guest_send_day_message')) {
    const args = JSON.parse(String(init?.body ?? (input instanceof Request ? await input.text() : '{}'))) as RpcCall;
    rpcCalls.push(args);
    const guest = guests.find((g) => g.guest_id === args.p_guest_id);
    if (!guest || guest.event_id !== args.p_event_id) return json({ message: 'daymsg:other_event' }, 400);
    return json({
      status: 'ok',
      to: rpcTo,
      event_id: guest.event_id,
      told: 1,
      notified: [{ user_id: COORDINATOR_OF_X, related_url: `/vendor-dashboard/on-the-day?event=${guest.event_id}` }],
      title: 'Message from Ana',
      body: args.p_body,
    });
  }
  if (u.pathname.endsWith('/rest/v1/event_members') || u.pathname.endsWith('/rest/v1/event_moderators')) return json([]);
  return realFetch(input as RequestInfo, init);
}) as typeof fetch;

/** This browser: Y's pass active (the last invitation opened), X's in the pass book. Signed out. */
async function twoPasses() {
  jar = new Map();
  forgetRecentGuestSessionChecksForTest();
  rpcCalls.length = 0;
  pushed.length = 0;
  pushThrows = false;
  rpcTo = 'coordinator';
  const y = guests[1]!;
  const x = guests[0]!;
  jar.set(GUEST_SESSION_COOKIE_NAME, await signGuestSession({ guest_id: y.guest_id, event_id: y.event_id, qr_token: y.qr_token }));
  jar.set(
    GUEST_PASS_BOOK_COOKIE_NAME,
    await signGuestPassBook([
      { slug: x.slug, guest_id: x.guest_id, event_id: x.event_id, qr_token: x.qr_token, exp: Math.floor(Date.now() / 1000) + 3600 },
    ]),
  );
}

const send = (payload: Record<string, unknown>) =>
  POST(new Request('https://setnayan.test/api/guest/day-message', { method: 'POST', body: JSON.stringify(payload) }));

test('1 · active pass on Y, the door on X → written for X’s guest ON X, never Y', async () => {
  await twoPasses();
  const res = await send({ body: 'Where is the parking?', event_id: EVENT_X });
  assert.equal(res.status, 200, `refused: ${await res.clone().text()}`);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0]!.p_guest_id, GUEST_ON_X, 'the message was written as the active pass’s guest');
  assert.equal(rpcCalls[0]!.p_event_id, EVENT_X, 'the writer was not told the page’s event');
});

test('2 · the door on an event this browser holds no pass for → 409 other_event; nothing written', async () => {
  await twoPasses();
  const res = await send({ body: 'Hello', event_id: EVENT_Z });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: 'other_event' });
  assert.equal(rpcCalls.length, 0, 'the active pass (Y) wrote for an event it is not on');
  assert.equal(pushed.length, 0);
});

test('3 · no event named → 400; nothing written', async () => {
  await twoPasses();
  for (const payload of [{ body: 'Hello' }, { body: 'Hello', event_id: 'not-a-uuid' }]) {
    const res = await send(payload);
    assert.equal(res.status, 400);
  }
  assert.equal(rpcCalls.length, 0);
});

test('4 · every notice the writer wrote gets its phone notice, through the one gate, for the message’s event', async () => {
  await twoPasses();
  const res = await send({ body: 'The aisle is blocked', event_id: EVENT_X });
  assert.equal(res.status, 200);
  assert.deepEqual(pushed, [
    {
      userId: COORDINATOR_OF_X,
      type: 'guest_day_message',
      title: 'Message from Ana',
      body: 'The aisle is blocked',
      relatedUrl: `/vendor-dashboard/on-the-day?event=${EVENT_X}`,
      eventId: EVENT_X,
    },
  ]);
});

test('5 · once the row is written the route answers 200: a push that throws, a `to` it cannot read', async () => {
  await twoPasses();
  pushThrows = true;
  const thrown = await send({ body: 'Where are the restrooms?', event_id: EVENT_X });
  assert.equal(thrown.status, 200, 'a push that threw after the write answered an error — the retry sends it twice');
  assert.deepEqual(await thrown.json(), { ok: true, to: 'coordinator' });
  assert.equal(rpcCalls.length, 1);

  await twoPasses();
  rpcTo = 'somebody';
  const unread = await send({ body: 'Where are the restrooms?', event_id: EVENT_X });
  assert.equal(unread.status, 200, 'an unreadable `to` after the write answered an error — the retry sends it twice');
  assert.deepEqual(await unread.json(), { ok: true, to: null });
  assert.equal(pushed.length, 1, 'the notices were not pushed');

  // Nothing after the writer answers anything but 200.
  const route = read('app/api/guest/day-message/route.ts');
  const after = route.slice(route.indexOf("rpc('guest_send_day_message'"));
  const afterError = after.slice(after.indexOf('if (error) {'));
  const tail = afterError.slice(afterError.indexOf('}') + 1);
  assert.doesNotMatch(tail, /status: 5\d\d/, 'the route can answer 5xx after the message is written');
  assert.doesNotMatch(tail, /Promise\.all\(/, 'one push that rejects fails the send');

  // The one gate keeps even its level check inside its try (it runs after a row is written, for every caller).
  const emit = read('lib/notification-emit.ts');
  const gate = emit.slice(emit.indexOf('export async function pushForBellRow('), emit.indexOf('\n}\n', emit.indexOf('export async function pushForBellRow(')));
  assert.ok(gate.length > 200, 'anti-vacuity: the gate was not found');
  const tryAt = gate.indexOf('try {');
  assert.ok(tryAt > 0 && tryAt < gate.indexOf('isAnyPushConfigured()'), 'the level check can throw past the gate');
  assert.ok(tryAt < gate.indexOf('pushDecision('), 'the level check can throw past the gate');
});
