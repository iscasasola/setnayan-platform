/**
 * GUARD — THE DAY'S TICKET AND MEMORIES WORK WITH NO SIGNAL (walk of the Event Hub, 8 Dec 2026, row 21).
 *
 * The walk found the saved Event Hub missing three things a guest needs at a no-signal venue door: the ticket picture
 * (`/api/guest/pass-card`, `/api/guest/qr` — the worker skipped every `/api/` address), the Gallery tab's shell and the
 * 3D walk (`/venue`). `public/sw.js` keeps them now, under the saved copy's rules (`lib/offline-copies.ts`). Each rule
 * below is one test, run against the REAL worker in a `vm` (as `sw-offline-copies.test.ts` does) with a fake
 * CacheStorage, a fake server whose answers depend on WHOSE cookies ask (the ticket route names nobody in its address),
 * and fake pages that each have a client id:
 *   1. the ticket is kept beside the guest's own sealed page, under a key naming the guest, and opens with no signal;
 *   2. NO CROSS-GUEST LEAK: with no signal it opens only to a page the worker knows is that guest's — never to a page it
 *      cannot vouch for, never to another guest's — and another guest's answer never overwrites it;
 *   3. a revoked or rotated pass does not keep working offline: a refusal, a broken seal, sign-out, another viewer and
 *      the end of the window each erase it;
 *   4. nothing else under `/api/` is kept (a plus-one's card, the host's zip), and no authenticated non-guest page
 *      (dashboard, supplier, admin) is kept beyond the owner-approved EV3 day pages;
 *   5. the Gallery's shell and the 3D walk are kept, and `/venue?t=…` opens the bare copy;
 *   6. no photo file is ever put in the saved copy, and a no-signal Gallery says so (`PHOTOS_NEED_A_SIGNAL`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { StoredResponse } from '@/lib/stored-response.test-helper';
import {
  GUEST_PASS_ROUTES,
  OFFLINE_COPIES_CACHE,
  OFFLINE_PASS_MAX_BYTES,
  OFFLINE_REGISTRY_PATH,
  PHOTOS_NEED_A_SIGNAL,
  guestHubSavePaths,
  guestPassAddress,
  guestPassAddressesIn,
} from '@/lib/offline-copies';
import { GUEST_QR_ROUTE, PASS_CARD_ROUTE, PASS_CARDS_ZIP_ROUTE, passRouteForEvent } from '@/lib/pass-card';

const SW_FILE = process.env.SW_OFFLINE_FROM || path.join(import.meta.dirname, '..', 'public', 'sw.js');
const ORIGIN = 'https://www.setnayan.com';
const SLUG = 'ana-ben';
const BASE = `/${SLUG}`;
const EVENT_ID = '0e0e0e0e-0000-4000-8000-000000000001';
const ANA = 'g-0e0e0e0e-0000-4000-8000-0000000000aa';
const BEN = 'g-0e0e0e0e-0000-4000-8000-0000000000bb';
const TICKET = passRouteForEvent(PASS_CARD_ROUTE, EVENT_ID);
const CODE = passRouteForEvent(GUEST_QR_ROUTE, EVENT_ID);
const PLUS_ONE = passRouteForEvent(`${PASS_CARD_ROUTE}?guest=0e0e0e0e-0000-4000-8000-0000000000cc`, EVENT_ID);
const HOUR = 3_600_000;
const CHROME_UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
/** Every page this guest's bar offers on The Day — Me (with the ticket), the Gallery among them. */
const HUB_PAGES = guestHubSavePaths(BASE, ['live', 'home', 'gallery', 'details']);

type Keyish = string | { url: string };
const keyOf = (k: Keyish) => (typeof k === 'string' ? new URL(k, ORIGIN).href : k.url);

function boot() {
  const stores = new Map<string, Map<string, StoredResponse>>();
  const open = (name: string) => {
    let s = stores.get(name);
    if (!s) stores.set(name, (s = new Map()));
    return {
      match: async (k: Keyish) => s!.get(new URL(keyOf(k), ORIGIN).href)?.clone(),
      put: async (k: Keyish, res: Response) => {
        s!.set(new URL(keyOf(k), ORIGIN).href, new StoredResponse(await res.arrayBuffer(), { status: res.status, headers: res.headers }));
      },
      delete: async (k: Keyish) => s!.delete(new URL(keyOf(k), ORIGIN).href),
      addAll: async (urls: string[]) => {
        for (const u of urls) s!.set(new URL(u, ORIGIN).href, new StoredResponse(`shell ${u}`, { headers: { 'Content-Type': 'text/html' } }));
      },
      keys: async () => [...s!.keys()].map((u) => new Request(u)),
    };
  };
  const caches = {
    has: async (name: string) => stores.has(name),
    open: async (name: string) => open(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (k: Keyish) => {
      for (const s of stores.values()) {
        const hit = s.get(new URL(keyOf(k), ORIGIN).href);
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  const clock = { now: Date.parse('2026-12-12T08:00:00+08:00') };
  class FakeDate extends Date {
    constructor(...a: unknown[]) {
      if (a.length) super(...(a as [string]));
      else super(clock.now);
    }
    static override now() {
      return clock.now;
    }
  }
  /** The fake server: WHOSE cookies ask (the ticket route answers the caller's own pass), and what it refuses. */
  const server = {
    viewer: ANA as string | null,
    down: false,
    sent: [] as string[],
    /** The guest's pass was revoked / they said "can't come": the ticket route answers 404. */
    revoked: false,
    /** A rotated QR / a removed guest: the hub page is drawn for a stranger (no seal). */
    unsealed: false,
    /** The ticket route answers something far bigger than any ticket. */
    huge: false,
  };
  const navigator = { onLine: true, userAgent: CHROME_UA };
  const listeners: Record<string, Array<(ev: Record<string, unknown>) => void>> = {};
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    navigator,
    addEventListener: (type: string, fn: (ev: Record<string, unknown>) => void) => void (listeners[type] ??= []).push(fn),
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
    registration: {},
  };
  const basic = (res: Response, at: URL) => {
    Object.defineProperty(res, 'type', { value: 'basic' });
    Object.defineProperty(res, 'url', { value: at.href });
    Object.defineProperty(res, 'redirected', { value: false });
    return res;
  };
  const makeContext = () =>
    vm.createContext({
      self,
      caches,
      fetch: async (req: Keyish) => {
        const url = new URL(keyOf(req), ORIGIN);
        const address = url.pathname + url.search;
        server.sent.push(address);
        if (server.down) throw new TypeError('Failed to fetch');
        if (url.pathname.startsWith('/_next/static/')) {
          return basic(new Response(`code ${url.pathname}`, { status: 200, headers: { 'Content-Type': 'application/javascript' } }), url);
        }
        if (url.pathname.startsWith('/api/guest/')) {
          if (!server.viewer) return basic(new Response('Open your invitation link first.', { status: 401 }), url);
          if (server.revoked) return basic(new Response('Not found', { status: 404 }), url);
          const bytes = server.huge ? new Uint8Array(OFFLINE_PASS_MAX_BYTES + 1) : new TextEncoder().encode(`ticket ${server.viewer} ${address}`);
          return basic(new Response(bytes, { status: 200, headers: { 'Content-Type': 'image/png', 'Content-Disposition': 'attachment; filename="ana-ticket.png"' } }), url);
        }
        if (!server.viewer) {
          const res = new Response('', { status: 307, headers: { Location: '/login' } });
          Object.defineProperty(res, 'type', { value: 'opaqueredirect' });
          return res;
        }
        if (address === `${BASE}/announcement`) {
          return basic(new Response(JSON.stringify({ body: 'Phones down' }), { status: 200, headers: { 'Content-Type': 'application/json' } }), url);
        }
        const seal = !server.unsealed ? `<div data-hub-saved="" data-sn-copy-viewer="${server.viewer}" hidden></div>` : '';
        // Me draws the guest's own ticket and code — and a plus-one's card, which is never theirs to keep offline.
        const me = address === `${BASE}?tab=me`
          ? `<img src="${TICKET}" data-ticket-picture="loading"><a href="${CODE}" download>Save my code</a>` +
            `<img src="${PLUS_ONE.replace('&', '&amp;')}">`
          : '';
        const gallery = address === `${BASE}?tab=gallery` ? '<img src="https://pub-x.r2.dev/papic/photo-1.jpg"><p>Gallery shell</p>' : '';
        const html = `<html><body data-viewer="${server.viewer}">${address}${seal}${me}${gallery}</body></html>`;
        return basic(new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }), url);
      },
      Request,
      Response,
      Headers,
      URL,
      Date: FakeDate,
      // Short waits run at once; the worker's long ones (the 6 s lie-fi wait) are real timers it clears when the
      // network answers first — so a test's instant answer is the network's, never the saved copy's.
      setTimeout: (fn: () => void, ms?: number) => (ms && ms >= 5000 ? setTimeout(fn, ms).unref() : setImmediate(fn)),
      clearTimeout: (h: unknown) => {
        if (h && typeof h === 'object' && 'hasRef' in h) clearTimeout(h as ReturnType<typeof setTimeout>);
      },
      console,
    });
  let context = makeContext();
  vm.runInContext(readFileSync(SW_FILE, 'utf8'), context, { filename: 'sw.js' });

  const dispatch = async (type: string, init: Record<string, unknown> = {}) => {
    const waits: Promise<unknown>[] = [];
    let responded: Promise<Response> | undefined;
    const ev = { ...init, waitUntil: (p: Promise<unknown>) => void waits.push(p), respondWith: (p: Promise<Response>) => void (responded = p) };
    for (const fn of listeners[type] ?? []) fn(ev);
    let response: Response | undefined;
    let threw = false;
    try {
      response = responded ? await responded : undefined;
    } catch {
      threw = true;
    }
    await Promise.all(waits);
    await new Promise((r) => setTimeout(r, 10));
    return { responded: responded !== undefined, response, threw };
  };
  /** A page (client `clientId`) posts a message; resolves with the worker's answer. */
  const post = async (data: Record<string, unknown>, clientId = 'page-ana') => {
    let answer: unknown;
    await dispatch('message', { data, ports: [{ postMessage: (m: unknown) => void (answer = m) }], source: { id: clientId, url: `${ORIGIN}${BASE}` } });
    return answer as { ok: boolean; savedAt: number | null; failed: string[]; refused?: boolean } | undefined;
  };
  /** A navigation that becomes the page `clientId`. */
  const nav = async (p: string, clientId = 'page-nav', init: Record<string, unknown> = {}) => {
    const r = await dispatch('fetch', {
      resultingClientId: clientId,
      clientId: '',
      request: { method: 'GET', url: new URL(p, ORIGIN).href, destination: 'document', mode: 'navigate', referrer: '', headers: new Headers(), ...init },
    });
    const body = r.response ? await r.response.clone().text() : null;
    return { ...r, body, copy: r.response?.headers.get('X-Setnayan-Saved-Copy') ?? null };
  };
  /** A page's `<img>` (or a save link's fetch): a subresource request from the page `clientId`. */
  const img = async (p: string, clientId: string) => {
    const r = await dispatch('fetch', {
      clientId,
      request: { method: 'GET', url: new URL(p, ORIGIN).href, destination: 'image', mode: 'no-cors', referrer: '', headers: new Headers() },
    });
    return { ...r, body: r.response ? await r.response.clone().text() : null };
  };
  /** The page `clientId` (a guest's own hub page, drawn for `viewer`) saves the guest's whole hub. */
  const hubSave = (viewer = ANA, clientId = 'page-ana', extra: Record<string, unknown> = {}) =>
    post({ type: 'OFFLINE_SAVE', viewer, eventId: SLUG, until: clock.now + 30 * HOUR, paths: HUB_PAGES, ...extra }, clientId);
  const kept = () => [...(stores.get(OFFLINE_COPIES_CACHE)?.keys() ?? [])].map((u) => decodeURIComponent(u.replace(ORIGIN, ''))).sort();
  const registry = async () => {
    const r = await caches.match(`${ORIGIN}${OFFLINE_REGISTRY_PATH}`);
    return r ? JSON.parse(await r.text()) : null;
  };
  const restart = () => {
    for (const k of Object.keys(listeners)) delete listeners[k];
    context = makeContext();
    vm.runInContext(readFileSync(SW_FILE, 'utf8'), context, { filename: 'sw.js' });
  };
  return { dispatch, post, nav, img, hubSave, kept, registry, restart, server, navigator, clock, stores, context: () => context };
}

const passKey = (viewer: string, address: string) => `/__setnayan-sw/offline/pass/${viewer}${address}`;

// ── the rule, in one place ───────────────────────────────────────────────────────────────────────────────────────────

test('the worker and lib agree on which ticket addresses may be kept — and the pages draw exactly those', () => {
  const w = boot();
  const ctx = w.context() as unknown as {
    guestPassAddress: (a: string) => string | null;
    guestPassAddressesIn: (h: string) => string[];
  };
  const table = [
    PASS_CARD_ROUTE, GUEST_QR_ROUTE, TICKET, CODE, PLUS_ONE, PASS_CARDS_ZIP_ROUTE, `${PASS_CARDS_ZIP_ROUTE}?event=${EVENT_ID}`,
    `${TICKET}&design=classic`, `${TICKET}&v=abc`, `${PASS_CARD_ROUTE}?event=x`, `${PASS_CARD_ROUTE}?event=../../etc`,
    '/api/guest/request-ticket', '/api/guest/wallet', `/api/guest/pass-card/`, `/api/guest/qr?event=${EVENT_ID}#x`,
    `/api/website/qr/guest/${EVENT_ID}`, `/dashboard/${EVENT_ID}`, '/api/guest/qr?event=',
  ];
  for (const a of table) assert.equal(ctx.guestPassAddress(a), guestPassAddress(a), `sw.js and lib disagree about ${a}`);
  assert.deepEqual(table.filter((a) => guestPassAddress(a)), [PASS_CARD_ROUTE, GUEST_QR_ROUTE, TICKET, CODE]);
  // The page's own addresses are exactly what `app/[slug]/page.tsx` draws (`passRouteForEvent`) — and are kept.
  assert.deepEqual([...GUEST_PASS_ROUTES], [PASS_CARD_ROUTE, GUEST_QR_ROUTE], 'the kept routes are not the ticket’s own');
  const html = `<img src="${TICKET}"><a href="${CODE}"></a><img src="${PLUS_ONE.replace('&', '&amp;')}">` +
    `<script>self.__next_f.push([1,"{\\"src\\":\\"${TICKET}\\"}"])</script>`;
  assert.deepEqual(guestPassAddressesIn(html), [TICKET, CODE]);
  assert.deepEqual([...ctx.guestPassAddressesIn(html)], [TICKET, CODE]);
  assert.deepEqual(guestPassAddressesIn(`<img src="${PLUS_ONE.replace('&', '&amp;')}">`), [], 'a plus-one’s card would be kept');
  const src = readFileSync(SW_FILE, 'utf8');
  assert.match(src, new RegExp(`const OFFLINE_PASS_MAX_BYTES = 4 \\* 1024 \\* 1024;`));
  assert.equal(OFFLINE_PASS_MAX_BYTES, 4 * 1024 * 1024, 'the ticket’s size cap in sw.js is not lib’s');
  // The page that draws the ticket names these routes (A4-B11) — if it stops, this rule keeps nothing.
  const page = readFileSync(path.join(import.meta.dirname, '[slug]', 'page.tsx'), 'utf8');
  assert.match(page, /src=\{passRouteForEvent\(PASS_CARD_ROUTE, event\.event_id\)\}/, 'Me no longer draws the ticket at its own route');
});

// ── 1 · kept beside the guest's own sealed page, opened with no signal ──────────────────────────────────────────────

test('the guest’s ticket and code are kept with their saved hub, under a key naming them, and open with no signal', async () => {
  const w = boot();
  await w.dispatch('install');
  const r = await w.hubSave();
  assert.equal(r?.ok, true, `the hub save did not land: ${JSON.stringify(r)}`);
  const kept = w.kept();
  assert.ok(kept.includes(passKey(ANA, TICKET)), `the ticket was not kept: ${kept.join(' ')}`);
  assert.ok(kept.includes(passKey(ANA, CODE)), `the code was not kept: ${kept.join(' ')}`);
  assert.ok(!kept.some((k) => k.includes('guest=')), 'a plus-one’s card was kept');
  assert.ok(!kept.some((k) => k === TICKET || k === CODE), 'a ticket was kept under its bare address (any guest’s ask would find it)');
  const reg = await w.registry();
  assert.deepEqual(Object.keys(reg.events[SLUG].passes).sort(), [CODE, TICKET].sort());
  // No signal: the guest opens Me from the saved copy; that page's ticket and code are the kept pictures.
  w.server.down = true;
  const me = await w.nav(`${BASE}?tab=me`, 'page-offline-me');
  assert.ok(me.copy, `Me did not open from the copy: ${me.body}`);
  for (const a of [TICKET, CODE]) {
    const pic = await w.img(a, 'page-offline-me');
    assert.equal(pic.responded, true, `${a}: not answered with no signal`);
    assert.equal(pic.body, `ticket ${ANA} ${a}`, `${a}: the saved Me did not get the guest’s own picture`);
    assert.equal(pic.response?.headers.get('Content-Type'), 'image/png');
  }
  // A cold worker on a phone that says it is offline: the page that told it who it is still gets its ticket.
  w.restart();
  w.navigator.onLine = false;
  await w.post({ type: 'OFFLINE_VIEWER', viewer: ANA }, 'page-cold');
  assert.equal((await w.img(TICKET, 'page-cold')).body, `ticket ${ANA} ${TICKET}`);
});

test('with signal the ticket is the network’s answer — and that answer refreshes the kept picture for its own page', async () => {
  const w = boot();
  await w.hubSave();
  const at = (await w.registry()).events[SLUG].passes[TICKET];
  w.clock.now += HOUR;
  const online = await w.img(TICKET, 'page-ana');
  assert.equal(online.responded, true);
  assert.equal(online.body, `ticket ${ANA} ${TICKET}`);
  assert.ok((await w.registry()).events[SLUG].passes[TICKET] > at, 'the network’s answer did not refresh the kept ticket');
});

// ── 2 · no cross-guest leak ─────────────────────────────────────────────────────────────────────────────────────────

test('NO CROSS-GUEST LEAK · with no signal the ticket opens only to a page the worker knows is that guest’s', async () => {
  const w = boot();
  await w.hubSave();
  w.server.down = true;
  // A page the worker never opened a copy into and never heard from (a stranger's page left open on this phone).
  for (const stranger of ['page-unknown', '']) {
    const r = await w.img(TICKET, stranger);
    assert.ok(!r.body?.includes(ANA), `a page the worker cannot vouch for (${stranger || 'no client id'}) got Ana’s ticket`);
  }
  // A page that says it is somebody else's.
  await w.post({ type: 'OFFLINE_VIEWER', viewer: BEN }, 'page-ben');
  const ben = await w.img(TICKET, 'page-ben');
  assert.ok(!ben.body?.includes(ANA), 'Ben’s page got Ana’s ticket');
  // …and Ben's page saying who it is erased Ana's copies (ONE VIEWER): Ana's own page gets nothing now either.
  assert.ok(!w.kept().some((k) => k.includes(ANA)), `Ana’s ticket survived another viewer: ${w.kept().join(' ')}`);
  const anaAfter = await w.img(TICKET, 'page-ana');
  assert.ok(!anaAfter.body?.includes(ANA), 'the erased ticket was still opened');
});

test('NO CROSS-GUEST LEAK · another guest’s answer (the same address, other cookies) never becomes the kept picture', async () => {
  const w = boot();
  await w.hubSave();
  // Ben's invite link was opened on this phone: the browser's cookie is Ben's now, but the worker still keeps Ana's.
  w.server.viewer = BEN;
  w.clock.now += HOUR;
  const r = await w.img(TICKET, 'page-unknown');
  assert.equal(r.body, `ticket ${BEN} ${TICKET}`, 'with signal the stranger’s page did not get the network’s answer');
  w.server.down = true;
  await w.post({ type: 'OFFLINE_VIEWER', viewer: ANA }, 'page-ana-2');
  const ana = await w.img(TICKET, 'page-ana-2');
  assert.equal(ana.body, `ticket ${ANA} ${TICKET}`, 'Ana’s kept ticket was overwritten by Ben’s');
  // A save by the browser's cookies whose sealed page is someone else's never keeps a ticket for the asking viewer.
  w.server.down = false;
  w.server.viewer = BEN;
  const mixed = await w.hubSave(ANA, 'page-ana-2', { force: true });
  assert.equal(mixed?.ok, false, 'a save whose pages were drawn for someone else said it landed');
  assert.ok(!w.kept().some((k) => k.includes('/pass/')), `a ticket was kept from someone else’s cookies: ${w.kept().join(' ')}`);
});

test('a ticket is fetched only in a save where the guest’s own sealed page was just fetched (the cookies are theirs)', async () => {
  const w = boot();
  const rooms = [`${BASE}/find-seat`, `${BASE}/announcement`];
  await w.post({ type: 'OFFLINE_SAVE', viewer: ANA, eventId: SLUG, until: w.clock.now + 30 * HOUR, paths: rooms });
  assert.ok(!w.server.sent.some((s) => s.startsWith('/api/')), `a room-only save fetched a ticket: ${w.server.sent.join(' ')}`);
  // Ana's ticket is kept; then the browser's cookies become Ben's. A forced save that fetches no sealed page of Ana's
  // (rooms only) must not re-fetch "Ana's" ticket — with Ben's cookies it would be Ben's picture under Ana's name.
  await w.hubSave();
  w.server.viewer = BEN;
  w.server.sent.length = 0;
  await w.post({ type: 'OFFLINE_SAVE', viewer: ANA, eventId: SLUG, until: w.clock.now + 30 * HOUR, paths: rooms, force: true });
  assert.ok(!w.server.sent.some((s) => s.startsWith('/api/')), `a save with no sealed page re-fetched the ticket: ${w.server.sent.join(' ')}`);
  w.server.down = true;
  await w.post({ type: 'OFFLINE_VIEWER', viewer: ANA }, 'page-ana-3');
  assert.equal((await w.img(TICKET, 'page-ana-3')).body, `ticket ${ANA} ${TICKET}`, 'Ana’s kept ticket is no longer hers');
});

// ── 3 · a revoked or rotated pass does not keep working offline ─────────────────────────────────────────────────────

test('REVOKED · the route refusing the guest’s own page erases the kept ticket — no signal then opens nothing', async () => {
  for (const refusal of ['revoked', 'signed-out'] as const) {
    const w = boot();
    await w.hubSave();
    if (refusal === 'revoked') w.server.revoked = true;
    else w.server.viewer = null;
    w.clock.now += HOUR;
    const r = await w.img(TICKET, 'page-ana');
    assert.ok(r.response && r.response.status >= 400, `${refusal}: the refusal was not passed to the page`);
    assert.ok(!w.kept().includes(passKey(ANA, TICKET)), `${refusal}: the refused ticket is still kept`);
    w.server.down = true;
    assert.ok(!(await w.img(TICKET, 'page-ana')).body?.includes(ANA), `${refusal}: the refused ticket opened offline`);
  }
});

test('REVOKED · a save that is refused the ticket keeps none (and that is not a failed save)', async () => {
  const w = boot();
  w.server.revoked = true;
  const r = await w.hubSave();
  assert.equal(r?.ok, true, `"no ticket for you" made the save fail: ${JSON.stringify(r)}`);
  assert.ok(!w.kept().some((k) => k.includes('/pass/')));
  // …and a ticket kept before the refusal goes on the next save.
  const w2 = boot();
  await w2.hubSave();
  w2.server.revoked = true;
  await w2.hubSave(ANA, 'page-ana', { force: true });
  assert.ok(!w2.kept().some((k) => k.includes('/pass/')), 'a refused ticket survived the next save');
});

test('ROTATED · a hub page drawn for a stranger (rotated QR, removed guest) erases the event’s ticket with it', async () => {
  const w = boot();
  await w.hubSave();
  w.server.unsealed = true;
  w.clock.now += HOUR;
  await w.nav(`${BASE}?tab=me`, 'page-ana');
  assert.ok(!w.kept().some((k) => k.includes('/pass/')), `the ticket survived a broken seal: ${w.kept().join(' ')}`);
});

test('sign-out, another viewer and the end of the window each erase the ticket', async () => {
  const signOut = boot();
  await signOut.hubSave();
  await signOut.nav(`${BASE}/sign-out`, 'page-x', { method: 'POST' });
  assert.ok(!signOut.kept().some((k) => k.includes('/pass/')), 'the guest’s sign-out left the ticket');

  const account = boot();
  await account.hubSave();
  await account.nav('/auth/sign-out', 'page-x');
  assert.ok(!account.kept().some((k) => k.includes('/pass/')), 'an account sign-out left the ticket');

  const other = boot();
  await other.hubSave();
  await other.post({ type: 'OFFLINE_VIEWER', viewer: 'user-somebody-else-01' }, 'page-dashboard');
  assert.ok(!other.kept().some((k) => k.includes('/pass/')), 'another viewer left the ticket');

  const late = boot();
  await late.hubSave();
  late.clock.now += 31 * HOUR; // past `until`
  await late.dispatch('activate');
  assert.ok(!late.kept().some((k) => k.includes('/pass/')), 'the ticket outlived the event’s window');
  late.server.down = true;
  assert.ok(!(await late.img(TICKET, 'page-ana')).body?.includes(ANA), 'an expired ticket opened');
});

test('a picture far bigger than a ticket is not kept, and the save says it failed', async () => {
  const w = boot();
  w.server.huge = true;
  const r = await w.hubSave();
  assert.equal(r?.ok, false, 'a save whose ticket was not kept said it landed');
  assert.ok(r?.failed.includes(TICKET), `the failed save does not name the ticket: ${JSON.stringify(r)}`);
  assert.ok(!w.kept().some((k) => k.includes('/pass/')));
});

// ── 4 · nothing else is kept ────────────────────────────────────────────────────────────────────────────────────────

test('no other /api/ address is kept or answered — a plus-one’s card, the host’s zip, the request ticket', async () => {
  const w = boot();
  await w.hubSave();
  for (const a of [PLUS_ONE, `${PASS_CARDS_ZIP_ROUTE}?event=${EVENT_ID}`, '/api/guest/request-ticket', `${TICKET}&design=classic`]) {
    const r = await w.img(a, 'page-ana');
    assert.equal(r.responded, false, `${a}: the worker answered an address it must leave to the browser`);
  }
  assert.ok(!w.kept().some((k) => k.includes('guest=') || k.includes('/all') || k.includes('request-ticket')));
});

test('no authenticated non-guest page is kept beyond the owner-approved day pages — dashboard, supplier, admin', async () => {
  const w = boot();
  w.server.viewer = 'user-ana-0000000001';
  const pages = [
    `/dashboard/${EVENT_ID}/guests`, `/dashboard/${EVENT_ID}/budget`, `/dashboard/${EVENT_ID}/invitation`,
    '/vendor-dashboard', '/vendor-dashboard/messages', '/vendor-dashboard/billing', '/admin', '/admin/payments',
  ];
  for (const p of pages) {
    const r = await w.post({ type: 'OFFLINE_SAVE', viewer: 'user-ana-0000000001', eventId: EVENT_ID, until: w.clock.now + 30 * HOUR, paths: [p] });
    assert.equal(r?.refused, true, `${p}: a save of it was not refused`);
  }
  assert.ok(!w.kept().some((k) => !k.startsWith('/__setnayan-sw')), `a non-guest page was kept: ${w.kept().join(' ')}`);
  w.server.down = true;
  for (const p of pages) {
    const r = await w.nav(p, 'page-x');
    assert.equal(r.copy, null, `${p}: opened from a copy`);
  }
});

// ── 5 · the Gallery's shell and the 3D walk ─────────────────────────────────────────────────────────────────────────

test('the Gallery’s shell and the 3D walk are kept, and `/venue?t=…` opens the bare copy with no signal', async () => {
  const w = boot();
  const r = await w.hubSave();
  assert.equal(r?.ok, true);
  assert.ok(w.kept().includes(`${BASE}?tab=gallery`), 'the Gallery’s shell was not kept');
  assert.ok(w.kept().includes(`${BASE}/venue`), 'the 3D walk was not kept');
  assert.ok(!w.server.sent.some((s) => s.includes('/venue?')), 'the 3D walk was saved with a token in its address');
  w.server.down = true;
  const gallery = await w.nav(`${BASE}?tab=gallery`, 'page-g');
  assert.ok(gallery.copy && gallery.body?.includes('Gallery shell'), `the Gallery did not open with no signal: ${gallery.body}`);
  for (const p of [`${BASE}/venue`, `${BASE}/venue?t=tok-ana-123456`, `/ana${BASE}/venue?t=tok-ana-123456`]) {
    const venue = await w.nav(p, 'page-v');
    assert.ok(venue.copy && venue.body?.includes(`${BASE}/venue`), `${p}: the 3D walk did not open with no signal: ${venue.body}`);
  }
  // With signal, `/venue?t=…` is the network's (its own seat), and never writes the copy.
  w.server.down = false;
  const before = (await w.registry()).events[SLUG].pages[`${BASE}/venue`];
  w.clock.now += HOUR;
  const on = await w.nav(`${BASE}/venue?t=tok-ana-123456`, 'page-v2');
  assert.equal(on.copy, null);
  assert.equal((await w.registry()).events[SLUG].pages[`${BASE}/venue`], before, 'the tokened address wrote the copy');
});

// ── 6 · photos are never kept, and a no-signal Gallery says so ──────────────────────────────────────────────────────

test('no photo file is ever put in the saved copy — and a no-signal Gallery says “Photos need a signal.”', async () => {
  const w = boot();
  await w.hubSave();
  assert.ok(!w.kept().some((k) => /\.(jpe?g|png|webp|heic|mp4)$/i.test(k) || k.includes('r2.dev')), `a photo was kept: ${w.kept().join(' ')}`);
  assert.equal(PHOTOS_NEED_A_SIGNAL, 'Photos need a signal.');
  // 🪤 tsconfig keeps JSX as `React.createElement` — `React` on the global BEFORE the component's module loads.
  (globalThis as { React?: typeof React }).React = React;
  const { HubSavedMarkView } = await import('./_components/offline-ready/hub-saved-mark');
  const mark = { tone: 'amber' as const, text: 'No signal · showing the copy from 2:10 PM' };
  const withNote = renderToStaticMarkup(createElement(HubSavedMarkView, { viewer: ANA, mark, busy: false, note: PHOTOS_NEED_A_SIGNAL }));
  assert.match(withNote, /No signal · showing the copy from 2:10 PM/);
  assert.match(withNote, /<p data-offline-note=""[^>]*>Photos need a signal\.<\/p>/);
  const without = renderToStaticMarkup(createElement(HubSavedMarkView, { viewer: ANA, mark, busy: false }));
  assert.ok(!without.includes('Photos need a signal'));
  // The hub mark draws the line only on the Gallery, and only with no signal or on the saved copy.
  const hook = readFileSync(path.join(import.meta.dirname, '_components', 'offline-ready', 'hub-saved-mark.tsx'), 'utf8');
  assert.match(hook, /onGallery && \(copy\.onCopy !== null \|\| !copy\.online\) \? PHOTOS_NEED_A_SIGNAL : null/);
});
