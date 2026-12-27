/**
 * guest-hub-speed.harness.ts — RUNS THE GUEST'S OWN PAGES, THE REAL ONES, AGAINST A DATABASE THAT COUNTS.
 * Not a test: `lib/guest-hub-speed.test.ts` runs this file in its own process and reads the JSON it prints.
 *
 * WHY (walk F7, 2026-12-08): opening a personal link took 2.0–4.5 s, a guest's hub or Me 2–4 s; the house budget is
 * 0.7 s. A guest waits for round trips IN SINGLE FILE, so what this measures is DEPTH — how many round trips had to
 * come back, one after another, before the answer could leave. Wall time is depth × the database's round trip.
 *
 * Unlike `guest-page-reads.harness.ts` (which mirrors the page's order by hand), this calls the real code:
 *   · `GET` of `app/[slug]/redeem/route.ts`            — the personal link, up to its redirect;
 *   · the default export of `app/[slug]/find-seat/page.tsx` — a seated guest holding their pass, and a stranger;
 *   · the Event Hub's body (`InvitationBody`, found in what `app/[slug]/page.tsx` returns) — the hub and Me;
 *   · `loadGuestContext` — the guest's own reads, on the day;
 *   · the default export of `app/[slug]/seat/page.tsx`, drawn to its last async component — the pass, and a table's sign.
 * …with `server-only`, `next/headers` and `next/font` stood in (`guest-hub-speed.*.cjs`), React's `cache()` one memo
 * per view, and `fetch` answering like PostgREST from the small world below after `GUEST_HUB_SPEED_LAT_MS` (default
 * 2 ms; the depth does not depend on it). Each view runs twice and reports the second (warm) run.
 *
 * HOW DEPTH IS COUNTED (2026-12-12): by cause, not by clock. Each request's depth is one more than the deepest
 * response the code that sent it had waited on — followed through every await, `.then`, resolve and `Promise.all`
 * (see "Causal depth" below). Until 2026-12-12 it was `returned + 1` off one global counter, so on a loaded CI runner
 * a request that really runs beside a sibling, sent a moment after the sibling's timer fired, counted one deeper
 * (#8974 failed findSeatStranger 7, #8933 hub and Me 9; re-runs passed).
 *
 * Run it yourself with a real round trip for timings: `GUEST_HUB_SPEED_LAT_MS=30 tsx lib/guest-hub-speed.harness.ts`.
 * Prove the depth ignores timing: `GUEST_HUB_SPEED_JITTER_MS=6` adds 0–6 ms at random to each round trip; every
 * depth, call count and fingerprint must come out the same.
 */
import Module from 'node:module';
import { AsyncResource, createHook, executionAsyncId } from 'node:async_hooks';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const LAT = Number(process.env.GUEST_HUB_SPEED_LAT_MS ?? 2);
const JITTER = Number(process.env.GUEST_HUB_SPEED_JITTER_MS ?? 0);

// ── Causal depth: how many responses, one after another, each piece of running code has waited on ─────────────
/* Every async resource (promise, timer, immediate, …) knows the deepest response that caused it:
 *   · made   → what the code making it knew, and what its trigger (the promise it chains from) knows;
 *   · run    → a reaction runs knowing what the promise it waited on knew when it settled;
 *   · settle → a promise resolved by some code learns what that code knew (deferreds, thenables, async returns).
 * Knowledge only flows along these edges, never along the clock, so siblings started together stay level however
 * the runner schedules their timers. `Promise.all`/`allSettled` settle from whichever input finished last, which
 * would forget the others; they are wrapped to learn every input's depth. `race`/`any` settle from the winner,
 * which is what the code waited on. */
const knows = new Map<number, number>();
const triggerOf = new Map<number, number>();
const idOfPromise = new WeakMap<object, number>();
const known = (id: number) => knows.get(id) ?? 0;
const learn = (id: number, depth: number) => {
  if (depth > known(id)) knows.set(id, depth);
};
createHook({
  init(id, _type, trigger, resource) {
    triggerOf.set(id, trigger);
    if (resource instanceof Promise) idOfPromise.set(resource, id);
    knows.set(id, Math.max(known(executionAsyncId()), known(trigger)));
  },
  before(id) {
    learn(id, known(triggerOf.get(id) ?? 0));
  },
  promiseResolve(id) {
    learn(id, known(executionAsyncId()));
  },
  destroy(id) {
    knows.delete(id);
    triggerOf.delete(id);
  },
}).enable();
/** A context that has waited on nothing: each view starts from it, so one view's depth never leaks into the next. */
const NOTHING = new AsyncResource('guest-hub-speed.nothing').asyncId();
for (const name of ['all', 'allSettled'] as const) {
  const combine = Promise[name] as (items: Iterable<unknown>) => Promise<unknown>;
  (Promise as unknown as Record<string, unknown>)[name] = function (items: Iterable<unknown>) {
    const inputs = Array.from(items, (x) => Promise.resolve(x));
    const learnAll = () => {
      for (const p of inputs) learn(executionAsyncId(), known(idOfPromise.get(p) ?? 0));
    };
    return combine.call(Promise, inputs).then(
      (value) => (learnAll(), value),
      (error: unknown) => {
        learnAll();
        throw error;
      },
    );
  };
}

type Resolve = (request: string, ...rest: unknown[]) => string;
const moduleInternals = Module as unknown as {
  _resolveFilename: Resolve;
  _extensions: Record<string, (m: { exports: unknown }) => void>;
};
const resolveFilename = moduleInternals._resolveFilename;
moduleInternals._resolveFilename = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'server-only') return join(__dirname, 'guest-page-reads.empty.cjs');
  if (request === 'next/headers') return join(__dirname, 'guest-hub-speed.headers.cjs');
  if (request === 'next/font/local' || request === 'next/font/google') return join(__dirname, 'guest-hub-speed.font.cjs');
  return resolveFilename.call(this, request, ...rest);
} as Resolve;
// Style sheets and pictures are bundler inputs; here a class name is its own key.
const classNames = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : String(k)) });
for (const ext of ['.css', '.svg', '.png', '.jpg', '.webp', '.woff2']) {
  moduleInternals._extensions[ext] = (m) => {
    m.exports = ext === '.css' ? classNames : 'asset';
  };
}

// ── One memo per view, standing in for React's per-request cache() ─────────
let viewMemo = new Map<unknown, Array<{ args: unknown[]; value: unknown }>>();
const react = require('react') as { cache: unknown };
(globalThis as { React?: unknown }).React = react;
react.cache = <A extends unknown[], T>(fn: (...args: A) => T) =>
  (...args: A): T => {
    let slots = viewMemo.get(fn);
    if (!slots) viewMemo.set(fn, (slots = []));
    const hit = slots.find((s) => s.args.length === args.length && s.args.every((a, i) => Object.is(a, args[i])));
    if (hit) return hit.value as T;
    const value = fn(...args);
    slots.push({ args, value });
    return value;
  };
(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage = (require('node:async_hooks') as { AsyncLocalStorage: unknown }).AsyncLocalStorage;
const dataCache = new Map<string, unknown>();
(globalThis as { __incrementalCache?: unknown }).__incrementalCache = {
  isOnDemandRevalidate: false,
  async generateSimpleCacheKey(key: string) {
    return key;
  },
  async get(key: string) {
    const value = dataCache.get(key);
    return value ? { value, isStale: false } : null;
  },
  async set(key: string, value: unknown) {
    dataCache.set(key, value);
  },
};
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-long-enough-to-sign-0123456789';
process.env.GUEST_SESSION_SECRET = 'test-guest-session-secret-0123456789-abcdefghijklmnop';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
const jar = new Map<string, string>();
(globalThis as { __guestHubSpeedJar?: Map<string, string> }).__guestHubSpeedJar = jar;

// ── The small world: one public wedding, today, one seated guest ───────────
const EVENT_ID = '00000000-0000-4000-8000-0000000000e1';
const GUEST_ID = '00000000-0000-4000-8000-0000000000a1';
const PLUS_ONE_ID = '00000000-0000-4000-8000-0000000000b2';
const SLUG = 'maria-and-jose';
const OTHER_EVENT_ID = '00000000-0000-4000-8000-0000000000e2';
const OTHER_TOKEN = 'qr0harness0token00000000000000cc';
const OTHER_TABLE_TOKEN = 'qr0harness0table00000000000000t9';
/** The couple hid "Your seat" on every stage ("What guests see"). */
const HIDDEN_SEAT = { event_id: '00000000-0000-4000-8000-0000000000e1', widget_type: 'hero', config_json: { part_show: { seat: { save_the_date: false, rsvp: false, event: false, editorial: false } } } };
const TABLE_TOKEN = 'qr0harness0table00000000000000t1';
const TOKEN = 'qr0harness0token00000000000000aa';
const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // Manila
/** The stand-in event's landing is open to everyone (a row the fake database serves; nothing writes it). */
const OPEN_TO_ALL = 'public';
type Row = Record<string, unknown>;
const STORE: Record<string, Row[]> = {
  events: [
    {
      event_id: EVENT_ID,
      public_id: 'S89E-0000000001',
      slug: SLUG,
      display_name: 'Maria & Jose',
      event_type: 'wedding',
      event_date: today,
      event_end_date: null,
      event_date_precision: 'day',
      landing_page_visibility: OPEN_TO_ALL,
      archived: false,
      venue_name: 'San Agustin Church',
    },
  ],
  guests: [
    {
      guest_id: GUEST_ID,
      event_id: EVENT_ID,
      qr_token: TOKEN,
      first_name: 'Ana',
      last_name: 'Reyes',
      display_name: 'Ana Reyes',
      rsvp_status: 'attending',
      plus_one_of_guest_id: null,
      plus_one_name_confirmed_at: null,
      deleted_at: null,
      custom_tags: [],
      scan_tracking_opt_out: false,
      meal_preference: 'beef',
      mobile: '09170000000',
      plus_one_allowed: false,
      role: 'guest',
    },
    /* Ana brings Ben — a named plus-one seat row who is coming (lib/extra-seats.ts `companionNames`), so the pass's
       "party of N" line has someone to count (find-seat's party line, held by lib/guest-hub-speed.test.ts). */
    {
      guest_id: PLUS_ONE_ID,
      event_id: EVENT_ID,
      qr_token: 'qr0harness0token00000000000000bb',
      first_name: 'Ben',
      last_name: 'Cruz',
      display_name: 'Ben Cruz',
      rsvp_status: 'attending',
      plus_one_of_guest_id: GUEST_ID,
      plus_one_name_confirmed_at: '2026-01-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
      deleted_at: null,
      custom_tags: [],
      scan_tracking_opt_out: false,
      meal_preference: null,
      mobile: null,
      plus_one_allowed: false,
      role: 'guest',
    },
  ],
  event_seat_assignments: [{ event_id: EVENT_ID, guest_id: GUEST_ID, table_id: 't1', seat_number: 1 }],
  event_tables: [{ table_id: 't1', event_id: EVENT_ID, qr_token: TABLE_TOKEN, table_label: 'Table 1', capacity: 8, shape: 'round', pos_x: 0, pos_y: 0 }],
};

let sent: number[] = [];
/** When the first read of the answer being drawn left (ms) — see `began`. */
let firstReadAt = 0;
/** Was one guest's seat, or one table's, asked for? (The pulse reads the whole plan, for its stamp alone.) */
let seatAsked = false;
/** Tables that answer with an error just now — a scenario's one read that fails alone. */
let refused: ReadonlySet<string> = new Set();

function project(row: Row, select: string): Row {
  if (!select || select === '*') return { ...row };
  const cols = select.split(',').map((c) => c.trim()).filter((c) => c && !c.includes('('));
  return Object.fromEntries(cols.map((c) => [c.split(':').pop()!.trim(), row[c.split(':').pop()!.trim()] ?? null]));
}
function matches(row: Row, params: URLSearchParams): boolean {
  for (const [key, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(key) || key.includes('.')) continue;
    const [op, ...rest] = raw.split('.');
    const value = rest.join('.');
    const cell = row[key];
    if (op === 'eq' && String(cell) !== value) return false;
    if (op === 'ilike' && String(cell ?? '').toLowerCase() !== value.toLowerCase()) return false;
    if (op === 'is' && !((value === 'null' && cell == null) || String(cell) === value)) return false;
    if (op === 'in' && !value.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(cell))) return false;
  }
  return true;
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  const step = known(executionAsyncId()) + 1;
  sent.push(step);
  firstReadAt ||= Date.now();
  if (url.pathname.endsWith('/event_seat_assignments') && (url.searchParams.has('guest_id') || url.searchParams.has('table_id'))) seatAsked = true;
  await new Promise((r) => setTimeout(r, LAT + Math.random() * JITTER));
  learn(executionAsyncId(), step); // the Response this returns carries its depth to whoever awaits it
  const path = url.pathname.replace(/^\/rest\/v1\//, '');
  const method = (init?.method ?? 'GET').toUpperCase();
  if (url.pathname.startsWith('/auth/')) return new Response(JSON.stringify({ message: 'no session' }), { status: 401 });
  const single = new Headers(init?.headers).get('accept')?.includes('vnd.pgrst.object') ?? false;
  if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': '*/0' } });
  if (refused.has(path) || refused.has(`${path}?${(url.searchParams.get('select') ?? '').replace(/\s/g, '')}`))
    return new Response(JSON.stringify({ code: 'XX000', message: 'refused by the scenario' }), { status: 400, headers: { 'content-type': 'application/json' } });
  let body: unknown = single ? null : [];
  if (path === 'rpc/event_public_stamp') body = [{ event_id: EVENT_ID, rev: 1 }];
  else if (path === 'rpc/event_entitlement_facts') body = { orders: [], comp_skus: [], host_internal: false, founder_seat: false, basket: [] };
  else if (path.startsWith('rpc/')) body = /skus|granting/.test(path) ? [] : false;
  else if (method === 'GET' && STORE[path]) {
    const hits = STORE[path]!.filter((r) => matches(r, url.searchParams)).map((r) => project(r, url.searchParams.get('select') ?? '*'));
    body = single ? (hits[0] ?? null) : hits;
  }
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  // Like PostgREST: one window of a list, and how many rows there are when the reader asks.
  if (method === 'GET' && Array.isArray(body)) {
    const total = body.length;
    const from = Number(url.searchParams.get('offset') ?? 0);
    body = body.slice(from, from + Number(url.searchParams.get('limit') ?? 1000));
    const given = (body as unknown[]).length;
    if (new Headers(init?.headers).get('prefer')?.includes('count=exact')) headers['content-range'] = `${given ? `${from}-${from + given - 1}` : '*'}/${total}`;
  }
  return new Response(JSON.stringify(body), { status: method === 'POST' ? 201 : 200, headers });
}) as typeof fetch;

/** A stable fingerprint of what a view returned — so a run can be compared with another tree's. */
function plain(v: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof v === 'function') return `fn:${(v as { name?: string }).name ?? ''}`;
  if (typeof v === 'symbol') return String(v);
  if (!v || typeof v !== 'object') return v;
  if (seen.has(v)) return '[cycle]';
  seen.add(v);
  if (Array.isArray(v)) return v.map((x) => plain(x, seen));
  const o = v as Record<string, unknown>;
  return Object.fromEntries(Object.keys(o).filter((k) => k !== '_owner' && k !== '_store').sort().map((k) => [k, plain(o[k], seen)]));
}
function outcomeOf(r: unknown): string {
  if (r instanceof Response) return `${r.status} ${(r.headers.get('location') ?? '').replace(/k=[^&]+/, 'k=<code>')}`;
  const json = JSON.stringify(plain(r)).replace(/"renderedAt":"[^"]+"/g, '"renderedAt":"<t>"');
  return `sha:${createHash('sha256').update(json).digest('hex').slice(0, 12)}`;
}

/** The first value a prop named `key` holds anywhere in a rendered tree — what a page HANDED a component. */
function propIn(node: unknown, key: string, seen = new WeakSet<object>()): unknown {
  if (!node || typeof node !== 'object') return undefined;
  if (seen.has(node)) return undefined;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = propIn(n, key, seen);
      if (hit !== undefined) return hit;
    }
    return undefined;
  }
  const props = (node as { props?: Record<string, unknown> }).props;
  if (!props || typeof props !== 'object') return undefined;
  if (key in props && props[key] !== undefined) return props[key];
  for (const v of Object.values(props)) {
    const hit = propIn(v, key, seen);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** Every word in a drawn tree — so a test can tell the pass from "open this from your invitation". */
function words(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(words).join(' ');
  const kids = (node as { props?: { children?: unknown } } | null)?.props?.children;
  return kids === undefined ? '' : words(kids);
}
/** `forgot` — how many of the event's live answers were dropped before the measured run (see `forgetLiveAnswers`). */
type ViewReport = { depth: number; calls: number; ms: number; outcome: string; forgot: number; facts?: Record<string, unknown> };
/**
 * The event's live answers are remembered for a few seconds (`lib/live-day-cache.ts`), by the wall clock. Whether the
 * warm run found one was a matter of how long the first run took: a slow runner read find-seat's pulse again and
 * counted 10 deep, a quick one 8 (2026-12-27). Every run starts with those answers gone, as a guest who opens the page
 * alone meets it: the deeper case is the one held, never the lucky one. What is remembered for longer stays warm.
 */
function forgetLiveAnswers() {
  let forgot = 0;
  for (const key of dataCache.keys()) if (key.includes('-live-day,')) forgot += Number(dataCache.delete(key));
  return forgot;
}
async function view(
  run: () => Promise<unknown>,
  facts?: (returned: unknown) => Record<string, unknown>,
): Promise<ViewReport> {
  let report: ViewReport = { depth: 0, calls: 0, ms: 0, outcome: '', forgot: 0 };
  for (let round = 0; round < 2; round++) {
    viewMemo = new Map();
    const forgot = forgetLiveAnswers();
    sent = [];
    const fresh = new AsyncResource('guest-hub-speed.view', { triggerAsyncId: NOTHING });
    knows.set(fresh.asyncId(), 0);
    const t0 = performance.now();
    let outcome: string;
    let seen: Record<string, unknown> | undefined;
    try {
      const returnedValue = await fresh.runInAsyncScope(run);
      outcome = outcomeOf(returnedValue);
      seen = facts?.(returnedValue);
    } catch (error) {
      const e = error as { digest?: string; message?: string };
      outcome = `threw ${e.digest ?? e.message}`;
    }
    const ms = Math.round(performance.now() - t0);
    report = { depth: Math.max(0, ...sent), calls: sent.length, ms, outcome, forgot, ...(seen ? { facts: seen } : {}) };
  }
  return report;
}

/**
 * Draw what a page returned the way React's server does, as far as reads go: every async component is called with its
 * props, siblings side by side, and what it returns is drawn in turn. `through` names the plain components to look
 * inside of; any other (a client component, a picture) is left as handed over.
 */
async function drawn(node: unknown, through: ReadonlySet<string>): Promise<unknown> {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) return Promise.all(node.map((n) => drawn(n, through)));
  const el = node as { type?: unknown; props?: Record<string, unknown> };
  if (!el.props || typeof el.props !== 'object') return node;
  if (typeof el.type === 'function' && (el.type.constructor.name === 'AsyncFunction' || through.has(el.type.name)))
    return drawn(await (el.type as (p: unknown) => unknown)(el.props), through);
  const slots = await Promise.all(Object.entries(el.props).map(async ([k, v]) => [k, await drawn(v, through)] as const));
  return { ...el, props: Object.fromEntries(slots) };
}

async function main() {
  const { setGuestSession, forgetRecentGuestSessionChecksForTest, guestSessionTokenStillCurrent } = await import('@/lib/guest-session');
  const { GET } = await import('@/app/[slug]/redeem/route');
  const { NextRequest } = await import('next/server');
  const findSeat = (await import('@/app/[slug]/find-seat/page')).default as (p: unknown) => Promise<unknown>;
  const hubPage = (await import('@/app/[slug]/page')).default as (p: unknown) => Promise<unknown>;
  const seatPass = (await import('@/app/[slug]/seat/page')).default as (p: unknown) => Promise<unknown>;
  const L = await import('@/app/[slug]/_lib/loaders');
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const { startAhead } = await import('@/lib/start-ahead');

  /* The pass is made the way the redeem makes it (`setGuestSession`), once, before any view is measured — the
     harness never names the pass cookies itself (the-account-outranks-the-pass.test.ts). */
  jar.clear();
  await setGuestSession({ guest_id: GUEST_ID, event_id: EVENT_ID, qr_token: TOKEN }, { slug: SLUG });
  const pass = new Map(jar);
  const holdingThePass = () => {
    jar.clear();
    for (const [name, value] of pass) jar.set(name, value);
  };
  /** The hub's body is the async child the page hands to Suspense (`InvitationBody`); React would call it next. */
  const bodyOf = (node: unknown): { type: (p: unknown) => Promise<unknown>; props: unknown } | null => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const n of node) {
        const hit = bodyOf(n);
        if (hit) return hit;
      }
      return null;
    }
    const el = node as { type?: { name?: string }; props?: { children?: unknown } };
    if (typeof el.type === 'function' && el.type.name === 'InvitationBody') return el as never;
    return bodyOf(el.props?.children);
  };
  const hub = (search: Record<string, string>) => async () => {
    holdingThePass();
    const shell = await hubPage({ params: Promise.resolve({ slug: SLUG }), searchParams: Promise.resolve(search) });
    const body = bodyOf(shell);
    if (!body) throw new Error('the page handed no InvitationBody');
    return body.type(body.props);
  };

  const seat = (search: Record<string, string>, signedIn: boolean) => async () => {
    if (signedIn) holdingThePass();
    else jar.clear();
    return drawn(await seatPass({ params: Promise.resolve({ slug: SLUG }), searchParams: Promise.resolve(search) }), new Set(['SeatPassShell', 'SeatCouldNotLoad', 'PromptCard', 'SeatsShowOnTheDay', 'PublicTableView']));
  };

  const out = {
    redeem: await view(async () => {
      jar.clear();
      return GET(
        new NextRequest(`https://setnayan.test/${SLUG}/redeem?slug=${SLUG}&token=${TOKEN}`, {
          headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1' },
        }),
      );
    }),
    findSeat: await view(
      async () => {
        holdingThePass();
        return findSeat({ params: Promise.resolve({ slug: SLUG }), searchParams: Promise.resolve({}) });
      },
      // What the seated guest's door pass prints as their party (`pass.partyLine`).
      (page) => ({ party: (propIn(page, 'pass') as { partyLine?: string | null } | undefined)?.partyLine ?? null }),
    ),
    findSeatStranger: await view(async () => {
      jar.clear();
      return findSeat({ params: Promise.resolve({ slug: SLUG }), searchParams: Promise.resolve({}) });
    }),
    hub: await view(hub({})),
    me: await view(hub({ tab: 'me' })),
    guestContext: await view(async () => {
      const admin = createAdminClient() as never;
      const event = (await L.loadEventShell(SLUG)) as never;
      startAhead(L.loadDoorwayFacts(admin, EVENT_ID, 'wedding'));
      const schedule = startAhead(startAhead(L.loadLiveLayer(admin, event, 'live')).then((layer) => layer.scheduleBlocks));
      return L.loadGuestContext(admin, event, { event_id: EVENT_ID, guest_id: GUEST_ID, qr_token: TOKEN } as never, 'live', SLUG, schedule);
    }),
    seatPass: await view(seat({}, true), (page) => ({ said: words(page) })),
    seatTable: await view(seat({ t: TABLE_TOKEN }, false), (page) => ({ said: words(page) })),
  };
  /* ── The seat pass, answer by answer ── one world changed at a time, asked with nothing remembered; what is said, the
     whole drawn tree's fingerprint, and whether anything about a seat is in the tree or the log. */
  const SEAT_WORDS = ['Table 1', 'table_label', '"t1"', 'seat_number', 'Ben'];
  const answer = async (search: Record<string, string>, signedIn: boolean, change: () => void, refusedTables: string[] = [], passJustSeen = false) => {
    const kept = structuredClone(STORE);
    const logged: string[] = [];
    const { log, warn, error } = console;
    console.log = console.warn = console.error = (...a: unknown[]) => void logged.push(a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
    try {
      dataCache.clear();
      viewMemo = new Map();
      forgetRecentGuestSessionChecksForTest();
      if (passJustSeen) await guestSessionTokenStillCurrent(GUEST_ID, TOKEN); // a render remembers a good pass for 30 s
      viewMemo = new Map();
      change();
      seatAsked = false;
      firstReadAt = 0;
      refused = new Set(refusedTables);
      let page: unknown;
      let threw: string | null = null;
      try {
        page = await seat(search, signedIn)();
      } catch (e) {
        threw = (e as { digest?: string; message?: string }).digest ?? (e as Error).message;
      }
      await new Promise((r) => setTimeout(r, 5 * LAT + JITTER)); // a read started ahead may still be answering
      const tree = JSON.stringify(plain(page));
      const baseline = propIn(page, 'pulse') as { renderedAt: string } | undefined;
      return {
        outcome: threw ? `threw ${threw}` : outcomeOf(page),
        said: words(page).replace(/\s+/g, ' ').trim(),
        /* Does the refresher count from the page's start (true), or from later (false)? null — none is mounted. */
        began: baseline ? Date.parse(baseline.renderedAt) <= firstReadAt : null,
        seatAsked,
        seatInTree: SEAT_WORDS.filter((w) => (tree ?? '').includes(w)),
        seatInLog: SEAT_WORDS.filter((w) => logged.join('\n').includes(w)),
      };
    } finally {
      Object.assign(console, { log, warn, error });
      refused = new Set();
      for (const k of Object.keys(STORE)) if (!(k in kept)) delete STORE[k];
      Object.assign(STORE, kept);
      dataCache.clear();
    }
  };
  const nothing = () => {};
  const guest = (id: string) => STORE.guests!.find((g) => g.guest_id === id)!;
  const draft = () => void (STORE.events![0]!.event_date = '2099-12-18');
  const elsewhere = () => {
    STORE.guests!.push({ ...guest(GUEST_ID), guest_id: '00000000-0000-4000-8000-0000000000c3', event_id: OTHER_EVENT_ID, qr_token: OTHER_TOKEN });
    STORE.event_tables!.push({ ...STORE.event_tables![0]!, table_id: 't9', event_id: OTHER_EVENT_ID, qr_token: OTHER_TABLE_TOKEN });
  };
  const answers = {
    pass: await answer({}, true, nothing),
    passAlone: await answer({}, true, () => void (STORE.guests = STORE.guests!.filter((g) => g.guest_id !== PLUS_ONE_ID))),
    passArrived: await answer({}, true, () => void (STORE.guest_checkins = [{ event_id: EVENT_ID, guest_id: GUEST_ID, checked_in_at: `${today}T08:00:00Z` }])),
    passNotSeated: await answer({}, true, () => void (STORE.event_seat_assignments = [])),
    passNoTables: await answer({}, true, () => void (STORE.event_tables = [])),
    passDeclined: await answer({}, true, () => void (guest(GUEST_ID).rsvp_status = 'declined')),
    passDraft: await answer({}, true, draft),
    passEarly: await answer({}, true, () => (draft(), void (STORE.event_floor_plan = [{ event_id: EVENT_ID, published_at: '2026-01-01T00:00:00Z' }]))),
    passHidden: await answer({}, true, () => void (STORE.invitation_widgets = [HIDDEN_SEAT])),
    passRemovedGuest: await answer({}, true, () => void (guest(GUEST_ID).deleted_at = '2026-01-01T00:00:00Z')),
    passRemovedJustNow: await answer({}, true, () => void (guest(GUEST_ID).deleted_at = '2026-01-01T00:00:00Z'), [], true),
    passEnded: await answer({}, true, () => void (guest(GUEST_ID).qr_token = 'qr0harness0token00000000000000zz')),
    noPass: await answer({}, false, nothing),
    noEvent: await answer({}, true, () => void (STORE.events = [])),
    sign: await answer({ t: TABLE_TOKEN }, false, nothing),
    signDraft: await answer({ t: TABLE_TOKEN }, false, draft),
    signHidden: await answer({ t: TABLE_TOKEN }, false, () => void (STORE.invitation_widgets = [HIDDEN_SEAT])),
    signEmpty: await answer({ t: TABLE_TOKEN }, false, () => void (STORE.event_seat_assignments = [])),
    personalCode: await answer({ t: TOKEN }, false, nothing),
    removedGuestCode: await answer({ t: TOKEN }, false, () => void (guest(GUEST_ID).deleted_at = '2026-01-01T00:00:00Z')),
    wrongCode: await answer({ t: 'nothing-at-all' }, true, nothing),
    otherEventGuestCode: await answer({ t: OTHER_TOKEN }, true, elsewhere),
    otherEventTableCode: await answer({ t: OTHER_TABLE_TOKEN }, true, elsewhere),
    passCheckinRefused: await answer({}, true, nothing, ['guest_checkins']),
    passSeatRefused: await answer({}, true, nothing, ['event_seat_assignments?table_id,seat_number']),
    passTablesRefused: await answer({}, true, nothing, ['event_tables']),
    passGuestRefused: await answer({}, true, nothing, ['guests?guest_id,first_name,last_name,event_id,rsvp_status']),
    passRoomRefused: await answer({}, true, nothing, ['event_floor_plan?entrance_enabled,entrance_x,entrance_y', 'event_floor_plan?venue_width_m,venue_length_m', 'events?venue_entrance_x,venue_entrance_y']),
    passRuleRefused: await answer({}, true, nothing, ['event_floor_plan?published_at']),
    draftTablesRefused: await answer({}, true, draft, ['event_tables']),
    signSeatsRefused: await answer({ t: TABLE_TOKEN }, false, nothing, ['event_seat_assignments?guest_id,seat_number']),
    signGuestsRefused: await answer({ t: TABLE_TOKEN }, false, nothing, ['guests?guest_id,first_name,last_name']),
    codeRefused: await answer({ t: TABLE_TOKEN }, false, nothing, ['event_tables?table_id,table_label,event_id']),
    signRuleRefused: await answer({ t: TABLE_TOKEN }, false, nothing, ['event_floor_plan?published_at']),
  };
  process.stdout.write(`GUEST_HUB_SPEED ${JSON.stringify({ ...out, answers })}\n`);
}

main().then(
  () => process.exit(0),
  (error) => {
    process.stderr.write(`GUEST_HUB_SPEED_FAILED ${error instanceof Error ? error.stack : String(error)}\n`);
    process.exit(1);
  },
);
