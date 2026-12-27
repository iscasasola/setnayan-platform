/**
 * A PASS COUNTS ONLY WITH ITS COMPANION (lib/guest-pass-here.ts, 27 Dec 2026). The real middleware and the real reader are
 * run over a browser's cookies; the page's own hand (`endPassHere`) removes the companion.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage = AsyncLocalStorage;
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://db.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-0123456789abcdef';
process.env.GUEST_SESSION_SECRET = 'a-guest-session-secret-for-tests-only-0123456789';

const SITE = 'https://www.setnayan.com';
type Cookie = { value: string; httpOnly?: boolean; maxAge?: number };
/** The browser. */
let jar = new Map<string, Cookie>();
/** The cookies of the request being answered, as the route behind the middleware reads them. */
let asked = new Map<string, string>();
let afters: Array<() => unknown> = [];
let reads = 0;
let calls: Array<{ url: string; cookie: string }> = [];

const store = {
  get: (name: string) => (asked.has(name) ? { name, value: asked.get(name)! } : undefined),
  getAll: () => [...asked].map(([name, value]) => ({ name, value })),
  has: (name: string) => asked.has(name),
  set: (c: Cookie & { name: string }) => void jar.set(c.name, c),
  delete: (name: string) => void jar.delete(name),
};
{
  const Module = require('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = Module._load;
  Module._load = function (request: string, ...rest: unknown[]) {
    if (request === 'next/headers') return { cookies: async () => store, headers: async () => new Headers() };
    if (request === 'server-only') return {};
    if (request === 'next/server') return { ...(real.call(this, request, ...rest) as object), after: (fn: () => unknown) => void afters.push(fn) };
    return real.call(this, request, ...rest);
  };
}
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  reads += 1;
  if (url.startsWith(SITE)) calls.push({ url, cookie: new Headers(init?.headers).get('cookie') ?? '' });
  const token = /qr_token=eq\.([^&]+)/.exec(url)?.[1];
  const slug = url.includes('event_public_stamp') ? (JSON.parse(String(init?.body)) as { p_slug: string }).p_slug : null;
  const event = slug ? Object.keys(SLUGS).find((id) => SLUGS[id] === slug) : null;
  const day = { event_id: EVENT, event_date: '2027-06-01', event_end_date: null, launch_mode: null, manual_phase: null, std_invitation_launch_date: null };
  const body = slug ? [{ event_id: event, rev: 7 }] : url.includes('/rest/v1/events?') ? [day] : url.includes('/rest/v1/guests?') ? [{ qr_token: token ?? tokenOf(url) }] : [];
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

const { NextRequest } = require('next/server') as typeof import('next/server');
const gs = require('./guest-session') as typeof import('./guest-session');
const { forgetHubStampsForTest } = require('./hub-view-route') as typeof import('./hub-view-route');
const { middleware } = require('../middleware') as typeof import('../middleware');
const { PASS_HERE_PREFIX, PASS_LEFT_PREFIX, PASS_LEFT_SECONDS, endPassHere, passHereName, notTheirPress, passHereValue, signsOutNow } = require('./guest-pass-here') as typeof import('./guest-pass-here');

const pass = (n: number, event: string) => ({ guest_id: `00000000-0000-4000-8000-00000000a00${n}`, event_id: event, qr_token: `qr_tok_${n}_aaaaaaaaaaaaaaaaaaaaaaaa` });
const EVENT = '00000000-0000-4000-8000-0000000000e1';
const OTHER = '00000000-0000-4000-8000-0000000000e2';
const FIRST = pass(1, EVENT);
const SECOND = pass(2, EVENT);
const ELSEWHERE = pass(3, OTHER);
const SLUGS: Record<string, string> = { [EVENT]: 'ana-and-ben', [OTHER]: 'cora-and-dan' };
const tokenOf = (url: string) => [FIRST, SECOND, ELSEWHERE].find((p) => url.includes(p.guest_id))?.qr_token;

/** The guest opens their own link: the real pass write, over what this request carried. */
async function opensLink(p: typeof FIRST) {
  await through(`/${SLUGS[p.event_id]}/redeem?invite=x`);
  await gs.setGuestSession(p, { slug: SLUGS[p.event_id] });
}
/** One request through the real middleware: the answer's cookies land in the browser, the route sees what was forwarded. */
async function through(path: string, method = 'GET') {
  const res = await send(path, method);
  arrives(res);
  return res;
}
function arrives(res: Awaited<ReturnType<typeof middleware>>) {
  for (const c of res.cookies.getAll()) {
    if (c.maxAge === 0 || c.value === '') jar.delete(c.name);
    else jar.set(c.name, { value: c.value, httpOnly: c.httpOnly, maxAge: c.maxAge });
  }
}
/** The request alone: its answer is still on the way. */
async function send(path: string, method = 'GET') {
  const cookie = [...jar].map(([k, v]) => `${k}=${v.value}`).join('; ');
  afters = [];
  const res = await middleware(new NextRequest(new URL(path, SITE), { method, headers: cookie ? { cookie } : {} }));
  // Next's own rule: with an override list, a header not on it is gone; without one, the request goes on as it came.
  const overrides = res.headers.get('x-middleware-override-headers');
  const forwarded = overrides === null ? cookie : (res.headers.get('x-middleware-request-cookie') ?? '');
  asked = new Map(forwarded.split('; ').filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), decodeURIComponent(c.slice(c.indexOf('=') + 1))]));
  return res;
}
const whoAsks = async (eventId = EVENT) => {
  const held = await gs.readGuestSession({ eventId });
  return held?.event_id === eventId ? held.guest_id : null;
};
/** The page's own hand on the browser's cookies: it sees and removes only what a script may. */
const page = {
  get cookie() {
    return [...jar].filter(([, c]) => !c.httpOnly).map(([k, c]) => `${k}=${c.value}`).join('; ');
  },
  set cookie(text: string) {
    const name = text.slice(0, text.indexOf('='));
    if (jar.get(name)?.httpOnly) return;
    if (/Max-Age=0/.test(text)) jar.delete(name);
    else jar.set(name, { value: text.slice(name.length + 1, text.indexOf(';')) });
  },
};

beforeEach(async () => {
  jar = new Map();
  asked = new Map();
  calls = [];
  gs.forgetRecentGuestSessionChecksForTest();
});

const ADDRESSES: Array<[string, string]> = [
  ['GET', '/ana-and-ben'],
  ['GET', '/ana-and-ben?tab=me'],
  ['GET', '/ana-and-ben/find-seat'],
  ['GET', '/ana-and-ben/live-pulse'],
  ['GET', '/papic/guest'],
  ['GET', '/api/guest/pass-card'],
  ['POST', '/api/papic/guest-capture'],
  ['POST', '/api/papic/senders'],
  ['POST', '/ana-and-ben'],
];

test('the first request after it counts for nobody, whichever address it is; before it, every one is the guest', async () => {
  for (const [method, path] of ADDRESSES) {
    jar = new Map();
    await opensLink(FIRST);
    await through(path, method);
    assert.equal(await whoAsks(), FIRST.guest_id, `${method} ${path} lost a guest who never signed out`);
    assert.equal(endPassHere(EVENT, page), true);
    assert.ok(jar.has(gs.GUEST_SESSION_COOKIE_NAME), 'a script cannot take the pass itself');
    const answer = await through(path, method);
    const saved = answer.headers.get('x-middleware-rewrite');
    if (saved === null) assert.equal(asked.has(gs.GUEST_SESSION_COOKIE_NAME), false, `${method} ${path} still carried the pass`);
    else {
      // The hub's stored copies are named by the viewer: this one must be the copy a stranger gets.
      jar = new Map();
      const stranger = (await through(path, method)).headers.get('x-middleware-rewrite');
      assert.match(saved, /\/ana-and-ben\/cached\//);
      assert.equal(new URL(saved).pathname, new URL(stranger!).pathname, `${method} ${path} answered with the guest's own copy`);
      jar = new Map();
      await opensLink(FIRST);
      endPassHere(EVENT, page);
      await through(path, method);
    }
    assert.equal(await whoAsks(), null, `${method} ${path} still answered as the guest`);
  }
});

test('a reader the middleware did not run before asks for the companion itself', async () => {
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  asked = new Map([...jar].map(([k, c]) => [k, c.value]));
  assert.equal(await whoAsks(), null);
  assert.equal(await gs.verifyActivePass((n) => asked.get(n)), null);
  await through('/ana-and-ben/sign-out', 'POST');
  assert.equal((await gs.readGuestPassStanding({ eventId: EVENT, leaving: true })).session?.guest_id, FIRST.guest_id, 'the sign-out itself must know whose it is');
});

test('a plain read ends it: the pass leaves the browser, and the event’s own sign-out runs once behind it', async () => {
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  await through('/ana-and-ben');
  for (const fn of afters) await fn();
  assert.deepEqual([...jar.keys()].filter((k) => /^setnayan_(guest|here)/.test(k)), []);
  assert.deepEqual(calls.map((c) => c.url), [`${SITE}/ana-and-ben/sign-out`]);
  const sent = await gs.verifyGuestSessionToken(calls[0]!.cookie.replace(`${gs.GUEST_SESSION_COOKIE_NAME}=`, ''));
  assert.equal(sent?.payload.guest_id, FIRST.guest_id);
  await through('/ana-and-ben');
  for (const fn of afters) await fn();
  assert.equal(calls.length, 1, 'it was finished twice');
});

/** Every answer's own work behind it, and the event sign-outs asked for since. */
async function finished() {
  for (const fn of afters) await fn();
  return calls.map((c) => c.url);
}

test('the event’s own sign-out follows a press and nothing else: a second guest on the same phone', async () => {
  // Before the first one's pass is refreshed, and with that refresh on its way or just landed.
  for (const refresh of ['none', 'lands first', 'lands last'] as const) {
    jar = new Map([[gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, inDays(5), true), httpOnly: true }], [passHereName(EVENT), { value: await passHereValue(FIRST) }]]);
    const late = refresh === 'none' ? null : await send('/ana-and-ben');
    assert.ok(!late || late.cookies.getAll().some((c) => c.name === gs.GUEST_SESSION_COOKIE_NAME), 'this page was to renew the pass');
    if (late && refresh === 'lands first') arrives(late);
    await opensLink(SECOND);
    assert.deepEqual(await finished(), [], refresh);
    if (late && refresh === 'lands last') arrives(late);
    for (const [method, path] of ADDRESSES) {
      await through(path, method);
      assert.deepEqual(await finished(), [], `${refresh}: ${method} ${path}`);
      if (refresh !== 'lands last') assert.equal(await whoAsks(), SECOND.guest_id, `${refresh}: ${method} ${path}`);
    }
  }
});

test('…two pages of one guest at the same moment, at the first companion and at a renewal', async () => {
  const renewal = async () => {
    jar = new Map([[gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, inDays(5), true), httpOnly: true }], [passHereName(EVENT), { value: await passHereValue(FIRST) }]]);
  };
  for (const phone of [() => oldPhone(), () => oldPhone(inDays(5)), renewal]) {
    for (const turned of [false, true]) {
      await phone();
      const both = [await send('/ana-and-ben'), await send('/ana-and-ben?tab=me')];
      for (const answer of turned ? both.reverse() : both) {
        arrives(answer);
        await through('/ana-and-ben/live-pulse');
        assert.equal(await whoAsks(), FIRST.guest_id);
        assert.deepEqual(await finished(), []);
      }
    }
  }
});

test('…a companion the browser lost: the pass may stop counting, nothing else happens', async () => {
  await opensLink(ELSEWHERE);
  await opensLink(FIRST);
  jar.delete(passHereName(EVENT));
  jar.delete(passHereName(OTHER));
  for (const [method, path] of [...ADDRESSES, ['GET', '/cora-and-dan']] as const) {
    await through(path, method);
    assert.equal(await whoAsks(), null, `${method} ${path}`);
    assert.deepEqual(await finished(), [], `${method} ${path}`);
  }
  // The same loss, with a note that belongs to another guest of the event.
  await opensLink(FIRST);
  jar.delete(passHereName(EVENT));
  jar.set(PASS_LEFT_PREFIX + EVENT, { value: await passHereValue(SECOND) });
  await through('/ana-and-ben');
  assert.deepEqual(await finished(), []);
});

test('"This isn’t me": the pass ends on this phone, a late page brings nothing back, and nothing of that guest’s follows', async () => {
  assert.match(readFileSync(join(process.cwd(), 'app/[slug]/welcome/actions.ts'), 'utf8'), /async function abandonPlusOneInvite[\s\S]{0,600}clearGuestSession\(\{ slug, notMe: true \}\);/);
  const renewal = async () => {
    jar = new Map([[gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, inDays(5), true), httpOnly: true }], [passHereName(EVENT), { value: await passHereValue(FIRST) }]]);
  };
  for (const phone of [() => oldPhone(), renewal]) {
    calls = [];
    await phone();
    const late = await send('/ana-and-ben');
    await through('/ana-and-ben/welcome', 'POST');
    await gs.clearGuestSession({ eventId: EVENT, notMe: true });
    assert.deepEqual([...jar.keys()].filter((k) => /^setnayan_(guest|here)/.test(k)), []);
    assert.equal(jar.get(PASS_LEFT_PREFIX + EVENT)?.value, notTheirPress(await passHereValue(FIRST)));
    arrives(late);
    assert.ok(jar.has(gs.GUEST_SESSION_COOKIE_NAME), 'the late page did bring the pass');
    for (const [method, path] of ADDRESSES) {
      await through(path, method);
      assert.equal(await whoAsks(), null, `${method} ${path}`);
      assert.deepEqual(await finished(), [], `${method} ${path}`);
    }
    // The guest it stands for, with their own link: in again, and their own press is theirs.
    await opensLink(FIRST);
    await through('/ana-and-ben');
    assert.equal(await whoAsks(), FIRST.guest_id);
    assert.equal(endPassHere(EVENT, page), true);
    await through('/ana-and-ben');
    assert.deepEqual(await finished(), [`${SITE}/ana-and-ben/sign-out`]);
  }
});

test('"This isn’t me" never takes the place of the guest’s own press', async () => {
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  asked = new Map([...jar].map(([k, c]) => [k, c.value]));
  await gs.clearGuestSession({ eventId: EVENT, notMe: true });
  assert.equal(jar.get(PASS_LEFT_PREFIX + EVENT)?.value, await passHereValue(FIRST));
});

test('somebody who opens their own link afterwards gets their own pass and keeps it', async () => {
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  await opensLink(SECOND);
  for (const [method, path] of ADDRESSES) {
    await through(path, method);
    assert.equal(await whoAsks(), SECOND.guest_id, `${method} ${path}`);
  }
  // …and the first guest, back with their own link, is in again.
  endPassHere(EVENT, page);
  await opensLink(FIRST);
  await through('/ana-and-ben');
  assert.equal(await whoAsks(), FIRST.guest_id);
});

test('it only ever signs out: a companion put back by hand, or another guest’s, opens nothing', async () => {
  await opensLink(SECOND);
  const seconds = jar.get(passHereName(EVENT))!;
  jar = new Map();
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  for (const value of ['1', seconds.value]) {
    jar.set(passHereName(EVENT), { value });
    await through('/api/papic/guest-capture', 'POST');
    assert.equal(await whoAsks(), null, `opened by ${value}`);
  }
  jar = new Map([[passHereName(EVENT), seconds]]);
  await through('/ana-and-ben');
  assert.equal(await whoAsks(), null, 'a companion alone is no pass');
});

test('only the event signed out of: the other event’s pass stays and becomes the active one', async () => {
  await opensLink(ELSEWHERE);
  await opensLink(FIRST);
  endPassHere(EVENT, page);
  await through('/papic/guest');
  assert.equal((await gs.readGuestSession())?.guest_id, ELSEWHERE.guest_id);
  await through('/cora-and-dan');
  assert.equal(await whoAsks(OTHER), ELSEWHERE.guest_id);
  await through('/ana-and-ben');
  assert.equal((await gs.readGuestSession({ eventId: EVENT }))?.event_id ?? OTHER, OTHER);
});

test('a pass from before companions stands, and gets one on the next plain read with its expiry unchanged', async () => {
  const exp = Math.floor(Date.now() / 1000) + 50 * 86_400;
  jar.set(gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, exp), httpOnly: true });
  jar.set(gs.GUEST_PASS_BOOK_COOKIE_NAME, { value: await gs.signGuestPassBook([{ ...FIRST, slug: SLUGS[EVENT]!, exp }, { ...ELSEWHERE, slug: SLUGS[OTHER]!, exp }]), httpOnly: true });
  assert.equal(endPassHere(EVENT, page), false, 'nothing here can end it yet, so nothing is claimed');
  await through('/api/papic/guest-capture', 'POST');
  assert.equal(await whoAsks(), FIRST.guest_id);
  await through('/cora-and-dan', 'POST');
  assert.equal(await whoAsks(OTHER), ELSEWHERE.guest_id, 'a write on the other event’s pages lost its pass');
  assert.equal((await gs.readGuestSession())?.guest_id, ELSEWHERE.guest_id, 'the active pass is not that event’s');
  await through('/cora-and-dan');
  assert.equal(await whoAsks(OTHER), ELSEWHERE.guest_id, 'the other event’s pass was lost on the way');
  for (const p of [FIRST, ELSEWHERE]) assert.ok(jar.has(passHereName(p.event_id)));
  const verified = await gs.verifyGuestSessionToken(jar.get(gs.GUEST_SESSION_COOKIE_NAME)!.value);
  assert.equal(verified?.expiresAtSeconds, exp);
  assert.ok(jar.get(passHereName(OTHER))!.maxAge! > 49 * 86_400, 'the companion must live as long as its pass');
  await through('/ana-and-ben');
  assert.equal(await whoAsks(), FIRST.guest_id);
  assert.equal(endPassHere(EVENT, page), true);
  await through('/ana-and-ben');
  assert.equal(await whoAsks(), null);
});

const DAY = 86_400;
const inDays = (n: number) => Math.floor(Date.now() / 1000) + n * DAY;
/** A phone from before companions. */
const oldPhone = async (exp = inDays(50)) => {
  jar = new Map();
  jar.set(gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, exp), httpOnly: true });
  jar.set(gs.GUEST_PASS_BOOK_COOKIE_NAME, { value: await gs.signGuestPassBook([{ ...FIRST, slug: SLUGS[EVENT]!, exp }]), httpOnly: true });
};

test('a pass that was signed out never gets a companion by itself: not on any address, not at its renewal, not from an old book', async () => {
  for (const exp of [inDays(50), inDays(5)]) {
    for (const [method, path] of [...ADDRESSES].reverse()) {
      jar = new Map();
      jar.set(gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, exp, true), httpOnly: true });
      // The book as an older copy of the site would write it: it names no companions.
      jar.set(gs.GUEST_PASS_BOOK_COOKIE_NAME, { value: await gs.signGuestPassBook([{ ...FIRST, slug: SLUGS[EVENT]!, exp }]), httpOnly: true });
      await through(path, method);
      assert.equal(jar.has(passHereName(EVENT)), false, `${method} ${path} wrote one`);
      assert.equal(await whoAsks(), null, `${method} ${path}`);
    }
  }
});

test('a page already on its way at the press brings nothing back', async () => {
  // Three phones whose next page writes the pass: one from before companions, one at its renewal, one of both kinds at once.
  const renewal = async () => {
    jar = new Map([[gs.GUEST_SESSION_COOKIE_NAME, { value: await gs.signGuestSessionUntil(FIRST, inDays(5), true), httpOnly: true }], [passHereName(EVENT), { value: await passHereValue(FIRST) }]]);
  };
  for (const phone of [() => oldPhone(), renewal]) {
    await phone();
    const late = await send('/ana-and-ben');
    assert.ok(late.cookies.getAll().some((c) => c.name === passHereName(EVENT)), 'this page was to write the companion');
    const ended = endPassHere(EVENT, page);
    // With signal the sign-out route answers first; without it the page's own hand is all there is.
    if (!ended) {
      await through('/ana-and-ben/sign-out', 'POST');
      await gs.clearGuestSession({ eventId: EVENT });
    }
    arrives(late);
    assert.ok(jar.has(gs.GUEST_SESSION_COOKIE_NAME), 'the late page did bring the pass');
    await through('/api/papic/guest-capture', 'POST');
    assert.equal(await whoAsks(), null, 'a late page signed the guest in again');
    await through('/ana-and-ben');
    assert.deepEqual([...jar.keys()].filter((k) => /^setnayan_(guest|here)/.test(k)), [], 'and it is cleaned up');
    await opensLink(FIRST);
    await through('/ana-and-ben');
    assert.equal(await whoAsks(), FIRST.guest_id, 'the same guest, back with their own link the same day');
  }
});

test('two events in two tabs: signing out of one leaves the other in, whatever was on its way', async () => {
  await opensLink(FIRST);
  await opensLink(ELSEWHERE);
  const [lateA, lateB] = [await send('/ana-and-ben'), await send('/cora-and-dan')];
  endPassHere(EVENT, page);
  arrives(lateB);
  arrives(lateA);
  await through('/ana-and-ben');
  assert.equal(await whoAsks(), null);
  for (const path of ['/cora-and-dan', '/papic/guest']) {
    await through(path);
    assert.equal((await gs.readGuestSession({ eventId: OTHER }))?.guest_id, ELSEWHERE.guest_id, path);
  }
  assert.equal(endPassHere(OTHER, page), true, 'the other event can still be signed out of');
  await through('/cora-and-dan');
  assert.equal(await whoAsks(OTHER), null);
});

test('the usual visit costs nothing: no read, no request and no other page than before', async () => {
  const visit = async () => {
    gs.forgetRecentGuestSessionChecksForTest();
    forgetHubStampsForTest();
    reads = 0;
    const res = await through('/ana-and-ben');
    for (const fn of afters) await fn();
    const who = await whoAsks();
    return { who, reads, status: res.status, location: res.headers.get('location'), page: res.headers.get('x-middleware-rewrite'), next: res.headers.get('x-middleware-next') };
  };
  await oldPhone();
  await visit(); // what this process remembers of the event is warm from here on
  await oldPhone();
  const first = await visit();
  assert.match(first.page ?? '', /\/ana-and-ben\/cached\/.+/, 'this guest is answered from the stored copy');
  assert.ok(jar.has(passHereName(EVENT)), 'the first visit brought the companion');
  const second = await visit();
  assert.deepEqual(first, second, 'the first visit after the update differs from the next');
  assert.equal(first.who, FIRST.guest_id);
  assert.equal(first.location, null);
  await oldPhone();
  const written = (await send('/ana-and-ben')).cookies.getAll().filter((c) => /^setnayan_/.test(c.name));
  assert.ok(written.length > 0);
  await visit();
  assert.deepEqual((await send('/ana-and-ben')).cookies.getAll().filter((c) => /^setnayan_/.test(c.name)), [], 'a settled phone is written to on every page');
  assert.equal(calls.length, 0);
});

test('the page’s hand: nothing is claimed where cookies are refused or the browser keeps it', () => {
  assert.equal(endPassHere(EVENT, { cookie: '' }), false);
  const stuck = { get cookie() { return `${passHereName(EVENT)}=x`; }, set cookie(_: string) {} };
  assert.equal(endPassHere(EVENT, stuck), false);
  const refused = { get cookie(): string { throw new Error('refused'); }, set cookie(_: string) {} };
  assert.equal(endPassHere(EVENT, refused), false);
});

test('which presses: a guest sign-out that goes through now, never the first press that only asks', () => {
  const form = (action: string, attrs: Record<string, string> = {}) =>
    ({ getAttribute: () => action, hasAttribute: (n: string) => n in attrs, dataset: { asked: attrs['data-asked'] } }) as unknown as HTMLFormElement;
  assert.equal(signsOutNow(form('/ana-and-ben/sign-out')), true);
  assert.equal(signsOutNow(form('/ana/ana-and-ben/sign-out')), true);
  assert.equal(signsOutNow(form('/ana-and-ben/sign-out', { 'data-sign-out': '', 'data-asked': '0' })), false);
  assert.equal(signsOutNow(form('/ana-and-ben/sign-out', { 'data-sign-out': '', 'data-asked': '1' })), true);
  assert.equal(signsOutNow(form('/auth/sign-out')), false);
  assert.equal(signsOutNow(form('/ana-and-ben/invite/reply')), false);
});

test('the pass ends before the request is sent and before the saved pages are erased', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/[slug]/_components/sign-out-holds.tsx'), 'utf8'));
  const at = (words: string) => {
    const i = src.indexOf(words);
    assert.ok(i > -1, `${words} is gone`);
    return i;
  };
  assert.ok(at('endPassHere(eventId)') < at('ourServerAnswers(WAITS_MS)'));
  assert.ok(at('endPassHere(eventId)') < at('eraseSavedPages(path)'));
  assert.ok(at('if (!ended) return') < at('setOut(path'), 'signed out is said without being true');
});

test('the cookie page names both, with the days the code keeps them', () => {
  const page = readFileSync(join(process.cwd(), 'app/(shell)/cookies/page.tsx'), 'utf8');
  const row = (name: string) => page.slice(page.indexOf(`name: '${name}…'`)).split('  },')[0]!;
  assert.match(row(PASS_HERE_PREFIX), /keeps: '60 days'/);
  assert.equal(gs.GUEST_SESSION_COOKIE_MAX_AGE_SECONDS, 60 * 86_400);
  assert.match(row(PASS_LEFT_PREFIX), /keeps: '1 day'/);
  assert.equal(PASS_LEFT_SECONDS, 86_400);
});
