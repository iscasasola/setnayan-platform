/**
 * every-address-route-asks-the-door.test.ts — THE DAY'S SCREENS ASK THE SAME DOOR AS THE PAGE.
 *
 * A route that takes an event's address and answers with something of the event asks the event's own door first
 * (`askTheEventsDoor`, or `canViewSlugEvent` itself). The few that do not stand on the list below, each with its reason.
 *
 *   1 · the sweep: every route that takes an address asks the door, or is on the list; the list may only shrink.
 *   2 · the door's answers, one by one.
 *   3 · each screen's route: unread is 503, "no" says nothing of the event, a closed event is never in the edge cache.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// ── 1 · the sweep ────────────────────────────────────────────────────────────

const STANDS_ASIDE: Record<string, string> = {
  'app/[slug]/announcement/route.ts': 'answers only a current pass of this event (`holdsThisEventsCurrentPass`), on an open event too',
  'app/[slug]/icon/[spec]/route.ts': 'its one reader, `loadEventIconSource`, asks `canViewSlugEvent`',
  'app/[slug]/manifest.webmanifest/route.ts': 'its one reader, `loadEventIconSource`, asks `canViewSlugEvent`',
  'app/[slug]/open-as-pass/route.ts': 'opens the pass of the account’s own seat; it answers a redirect',
  'app/[slug]/redeem/route.ts': 'IS the way in: it takes the guest’s own key and answers a redirect',
  'app/[slug]/seat/claim/route.ts': 'IS the way in: it takes the guest’s own key and answers a redirect',
  'app/[slug]/sign-out/route.ts': 'clears this browser’s pass; it answers a redirect',
  'app/api/hub/seen/route.ts': 'takes a visit in and gives nothing of the event back',
  'app/api/og/realstory-slug/[slug]/route.ts': 'a picture for strangers: `ogCardVisibleToStrangers`, else the brand picture',
  'app/api/og/recap/[slug]/route.ts': 'a picture for strangers: `ogCardVisibleToStrangers`, else the brand picture',
  'app/api/og/u/[slug]/route.ts': 'a person’s page, not an event’s',
  'app/api/papic/guest-share-choice/route.ts': 'answers the pass’s own guest; the address is only refreshed',
  'app/api/slugs/check/route.ts': 'says whether an address is free, to somebody choosing one',
  'app/api/std/view/route.ts': 'takes a visit in and gives nothing of the event back',
  'app/api/website/qr/[slug]/route.ts': 'a code that holds the address it was asked with',
  'app/i/[slug]/join/route.ts': 'a shop’s invite, not an event',
  'app/join/[eventId]/connect/route.ts': 'takes the event’s id and the account’s own invitation; it answers a redirect',
  'app/papic/me/[token]/session/route.ts': 'takes the guest’s own key; it answers a redirect',
  'app/v/[slug]/review/route.ts': 'a shop’s page, not an event’s',
};

function routes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const at = join(dir, d.name);
    if (d.isDirectory()) return routes(at);
    return d.name === 'route.ts' ? [relative(WEB, at)] : [];
  });
}
const takesAnAddress = (rel: string) => rel.includes('[slug]') || /\('slug'|loadEventShell|eventIdForSlug/.test(read(rel));
const asksTheDoor = (rel: string) => /(askTheEventsDoor|canViewSlugEvent)\(/.test(read(rel));

test('1 · every route that takes an event’s address asks the door, or stands on the list with its reason', () => {
  const found = routes(join(WEB, 'app')).filter(takesAnAddress);
  assert.ok(found.length >= 20, `the sweep sees only ${found.length} routes — it is not looking`);
  const unasked = found.filter((r) => !asksTheDoor(r) && !(r in STANDS_ASIDE));
  assert.deepEqual(unasked, [], 'call `askTheEventsDoor` before the first answer (app/[slug]/_lib/event-door.server.ts)');
});

test('1 · the list only shrinks: 19 at most, every line still needed', () => {
  const names = Object.keys(STANDS_ASIDE);
  assert.ok(names.length <= 19, `${names.length} lines: a new route asks the door instead of joining the list`);
  const found = new Set(routes(join(WEB, 'app')).filter(takesAnAddress));
  for (const n of names) assert.ok(found.has(n) && !asksTheDoor(n), `${n} needs no line any more`);
});

test('1 · the app icon and its file read the event through a reader that asks the door', () => {
  assert.match(read('app/[slug]/_lib/icon-source.ts'), /if \(!\(await canViewSlugEvent\(row\.event_id, row\.landing_page_visibility\)\)\) return null;/);
  for (const f of ['app/[slug]/icon/[spec]/route.ts', 'app/[slug]/manifest.webmanifest/route.ts']) assert.match(read(f), /await loadEventIconSource\(slug\)/);
});

test('1 · the run of show takes the event’s id and asks the same door', () => {
  const route = read('app/api/live/run-of-show/[eventId]/route.ts');
  const asked = route.indexOf('await askTheDoorOf({ eventId, visibility, liveMediaPublic: false })');
  assert.ok(asked > 0 && asked < route.indexOf('rememberedLiveRead(`run-of-show'), 'the door is asked before the lines are read');
  assert.match(route, /door\.kind === 'unread'\)[^;]*503[^;]*;\s*if \(door\.kind === 'no'\)[^;]*404/);
  assert.doesNotMatch(route, /verifyActivePass|canViewSlugEvent/, 'no second door beside it');
});

// ── 2 · the door ─────────────────────────────────────────────────────────────

const world = {
  event: { data: null as Record<string, unknown> | null, error: null as { code: string; message: string } | null },
  pass: null as { payload: { event_id: string; guest_id: string; qr_token: string }; expiresAtSeconds: number } | null,
  listed: 'yes' as 'yes' | 'no' | 'unread',
  askedAs: [] as string[],
  /** What the pass resolver answers for this event (`readGuestSession`: the account rule, and the pass book). */
  resolved: null as { event_id: string; guest_id: string; qr_token: string } | null,
  may: false,
  cookies: [] as { name: string; value: string }[],
  user: { data: { user: null as { id: string } | null }, error: null as { name: string; status?: number } | null },
  readsFail: false,
};
const chain = (answer: () => unknown): unknown =>
  new Proxy(() => undefined, {
    get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => unknown) => Promise.resolve(answer()).then(ok) : () => chain(answer)),
    apply: () => chain(answer),
  });
const stubs: Record<string, unknown> = {
  'server-only': {},
  'next/headers': { cookies: async () => ({ get: (n: string) => world.cookies.find((c) => c.name === n), getAll: () => world.cookies }) },
  '@/lib/supabase/admin': {
    createAdminClient: () => ({
      from: (t: string) => chain(() => (t === 'events' ? world.event : { data: [], error: world.readsFail ? { code: 'X', message: 'x' } : null })),
    }),
  },
  '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => world.user } }) },
  '@/lib/guest-session': { PASS_POLL_MS: 60_000, verifyActivePass: async () => world.pass, passIsOnTheList: async () => world.listed, readGuestSession: async () => world.resolved },
  '@/lib/slug-access': { canViewSlugEvent: async (_e: string, v: string) => (world.askedAs.push(v), world.may) },
  '@/lib/live-day-cache': {
    rememberedLiveRead: async (_k: string, _e: string, load: () => Promise<unknown>) => {
      try {
        return await load();
      } catch (e) {
        if (e && typeof e === 'object' && 'only' in e) return (e as { only: unknown }).only;
        throw e;
      }
    },
    notRemembered: (only: unknown) => {
      throw { only };
    },
  },
};
type Loader = { _load: (request: string, ...rest: unknown[]) => unknown };
const M = Module as unknown as Loader;
const realLoad = M._load;
M._load = (request, ...rest) => (request in stubs ? stubs[request] : realLoad(request, ...rest));
const { askTheEventsDoor } = require('../app/[slug]/_lib/event-door.server') as typeof import('../app/[slug]/_lib/event-door.server');
M._load = realLoad;

const SOON = Date.now() / 1000 + 3600;
function set(visibility: string | null, over: Partial<typeof world> = {}) {
  Object.assign(world, {
    event: { data: visibility ? { event_id: 'e1', landing_page_visibility: visibility, scheduled_launch_at: null, live_media_public: false } : null, error: null },
    resolved: null, askedAs: [], pass: null, listed: 'yes', may: false, cookies: [], user: { data: { user: null }, error: null }, readsFail: false,
  }, over);
  // Each `set` is another sign-in: a "yes" remembered for one is never the next one's.
  world.cookies = world.cookies.map((c) => ({ ...c, value: `${c.value}-${(signIns += 1)}` }));
}
let signIns = 0;
const passOf = (event_id: string, expiresAtSeconds = SOON) => ({ payload: { event_id, guest_id: 'g1', qr_token: 'q1' }, expiresAtSeconds });
const signedIn = { cookies: [{ name: 'sb-lab-auth-token', value: 'x' }], user: { data: { user: { id: 'u1' } }, error: null } };
const ask = () => askTheEventsDoor('Maria-And-Juan');

test('2 · an event open to strangers answers everyone, and may be kept in the edge cache', async () => {
  for (const v of ['public', 'unlisted']) {
    set(v);
    assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: true });
  }
});

test('2 · a closed event answers a listed guest’s pass and whoever its pages let in — never kept in the edge cache', async () => {
  for (const v of ['private', 'invited_accounts']) {
    set(v);
    assert.deepEqual(await ask(), { kind: 'no' });
    set(v, { pass: passOf('e1') });
    assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
    set(v, { may: true });
    assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
  }
  set('something-new');
  assert.deepEqual(await ask(), { kind: 'no' }, 'a value nobody opened is closed');
});

test('2 · another event’s pass, an old pass and a guest no longer on the list are "no"', async () => {
  set('private', { pass: passOf('e2') });
  assert.deepEqual(await ask(), { kind: 'no' });
  set('private', { pass: passOf('e1', 1) });
  assert.deepEqual(await ask(), { kind: 'no' });
  set('private', { pass: passOf('e1'), listed: 'no' });
  assert.deepEqual(await ask(), { kind: 'no' });
});

test('2 · signed in, the account outranks the pass: another person’s pass opens nothing, one’s own does', async () => {
  set('private', { ...signedIn, pass: passOf('e1') });
  assert.deepEqual(await ask(), { kind: 'no' }, 'the resolver set the pass aside, as on the page');
  set('private', { ...signedIn, pass: passOf('e1'), resolved: passOf('e1').payload });
  assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
});

test('2 · a phone with several passes is asked for this event’s own', async () => {
  set('private', { pass: passOf('e2'), resolved: passOf('e1').payload });
  assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
  set('private', { pass: passOf('e2'), resolved: passOf('e1').payload, listed: 'no' });
  assert.deepEqual(await ask(), { kind: 'no' });
});

test('2 · no such event is the same "no"', async () => {
  set(null);
  assert.deepEqual(await ask(), { kind: 'no' });
});

test('2 · a read that did not come back is "unread", never "no"', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    set('private', { event: { data: null, error: { code: 'PGRST003', message: 'busy' } } });
    assert.deepEqual(await ask(), { kind: 'unread' });
    set('private', { pass: passOf('e1'), listed: 'unread' });
    assert.deepEqual(await ask(), { kind: 'unread' });
    set('private', { ...signedIn, readsFail: true });
    assert.deepEqual(await ask(), { kind: 'unread' });
    set('private', { ...signedIn, user: { data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } } });
    assert.deepEqual(await ask(), { kind: 'unread' });
  } finally {
    console.error = quiet;
  }
  set('private', signedIn);
  assert.deepEqual(await ask(), { kind: 'no' }, 'somebody signed in whose reads came back is a real "no"');
  set('private', { ...signedIn, user: { data: { user: null }, error: { name: 'AuthSessionMissingError', status: 400 } } });
  assert.deepEqual(await ask(), { kind: 'no' });
});

test('2 · a "yes" to a signed-in phone stands for a minute, for that sign-in and that event only; a "no" is asked again', async () => {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const phone = (value: string) => ({ cookies: [{ name: 'sb-lab-auth-token', value }], user: signedIn.user });
    set('private', { ...phone('minute-a'), may: true });
    for (let i = 0; i < 3; i++) assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
    const first = world.cookies;
    assert.equal(world.askedAs.length, 1, 'three polls inside the minute are one question');
    world.may = false;
    world.cookies = phone('minute-b').cookies;
    assert.deepEqual(await ask(), { kind: 'no' }, 'another sign-in is asked for itself');
    world.cookies = first;
    now += 61_000;
    assert.deepEqual([await ask(), await ask()], [{ kind: 'no' }, { kind: 'no' }]);
    assert.equal(world.askedAs.length, 4, 'after the minute it is asked again, and a "no" every time');
    world.may = true;
    assert.deepEqual(await ask(), { kind: 'in', eventId: 'e1', open: false });
  } finally {
    Date.now = realNow;
  }
});

test('2 · a block answers whom it is drawn for: on an open event, the wall is never a stranger’s and the stream only when opened', async () => {
  const wall = () => askTheEventsDoor('Maria-And-Juan', 'wall');
  const stream = () => askTheEventsDoor('Maria-And-Juan', 'stream');
  for (const v of ['public', 'unlisted']) {
    set(v);
    assert.deepEqual([await wall(), await stream()], [{ kind: 'no' }, { kind: 'no' }]);
    assert.deepEqual(world.askedAs, ['private', 'private'], 'whoever is more than a stranger is asked by the closed event’s question');
    world.event.data!.live_media_public = true;
    assert.deepEqual([await wall(), await stream()], [{ kind: 'no' }, { kind: 'in', eventId: 'e1', open: true }]);
    for (const known of [{ pass: passOf('e1') }, { may: true }]) {
      set(v, known);
      assert.deepEqual([await wall(), await stream()], [{ kind: 'in', eventId: 'e1', open: false }, { kind: 'in', eventId: 'e1', open: false }]);
    }
  }
  set('private');
  world.event.data!.live_media_public = true;
  assert.deepEqual([await wall(), await stream()], [{ kind: 'no' }, { kind: 'no' }], 'a closed event stays closed');
});

// ── 3 · the screens ──────────────────────────────────────────────────────────

const SCREENS = ['app/[slug]/live-wall/route.ts', 'app/api/live/[slug]/watch/route.ts', 'app/api/seat-lookup/[slug]/route.ts', 'app/api/venue-scene/[slug]/route.ts'];

test('3 · each screen asks before it reads, and says 503 when the door could not be read', () => {
  for (const f of SCREENS) {
    const src = read(f);
    const get = src.slice(src.indexOf('export async function GET'));
    const at = get.indexOf('await askTheEventsDoor(slug');
    assert.ok(at > 0, `${f} does not ask`);
    for (const later of ['createAdminClient()', 'rememberedLiveRead(']) {
      const n = get.indexOf(later);
      assert.ok(n === -1 || n > at, `${f}: ${later} comes before the door`);
    }
    assert.match(get, /if \(door\.kind === 'unread'\) return NextResponse\.json\([^;]*status: 503/);
    assert.match(get, /if \(door\.kind === 'no'\) return NextResponse\.json\(/);
  }
});

test('3 · a shared answer is remembered by the event the door named, and kept at the edge only for an open event', () => {
  for (const f of SCREENS.slice(0, 2)) {
    const src = read(f);
    assert.match(src, /rememberedLiveRead\(`live-\w+-v\d+:\$\{eventId\}`, eventId, /);
    assert.equal((src.match(/\? EDGE/g) ?? []).length, 1);
    assert.match(src, /headers: door\.open && [^,]*\? EDGE : NOT_HELD/);
  }
});

test('3 · the wall and the stream name their block, and the page’s own rule says who sees it', () => {
  assert.match(read(SCREENS[0]!), /await askTheEventsDoor\(slug, 'wall'\)/);
  assert.match(read(SCREENS[1]!), /await askTheEventsDoor\(slug, 'stream'\)/);
  assert.match(read('app/[slug]/_lib/event-door.server.ts'), /block !== 'stream' \|\| liveMediaVisibleTo\('anonymous', liveMediaPublic\)/);
  assert.match(read('lib/site-body-plan.ts'), /liveMediaVisible: liveMediaVisibleTo\(identity, liveMediaPublic\),/);
  // The page: a visitor without a pass meets the wall only from inside (a host, a coordinator, a booked shop).
  const body = read('app/[slug]/_components/site-body.tsx');
  assert.match(body, /const insideAllowed = viewerIsHost \|\| vendorCapability !== null;/);
  assert.match(body, /\{insideAllowed && dayOfPhase === 'live' && plan\.liveMediaVisible && liveWall \? \(/);
  assert.match(body, /\{plan\.liveMediaVisible && watchLive \? \(/);
});

test('3 · a refused phone stops asking for the stream; an outage is asked again', () => {
  const embed = read('app/[slug]/_components/watch-live-embed.tsx');
  assert.match(embed, /if \(res\.status === 404\) return setRefused\(true\);\s*if \(!res\.ok\) return;/);
  assert.match(embed, /if \(!slug \|\| refused \|\|/);
});
