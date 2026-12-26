/**
 * 📷 MY SHOTS COUNTS THE SEAT'S SHOTS (live fault 6 Dec 2026, the owner's own event, iPhone Safari). A seat camera that
 * had taken shots said "0 from this phone": the own-shots read asked only `papic_guest_captures`, while a seat's shots
 * are recorded into `papic_photos` (`recordSeatCapture`, `paparazzi_seat_id`). Proven here against a stubbed client:
 *   · a seat's shots are counted and listed, newest first, merged with a guest's own;
 *   · the seat half carries the same filters as the guest half (clean · not hidden · a photo, or a video with its web copy);
 *   · a refused read of EITHER half is a failed read (null), never a short list or a 0;
 *   · the seat camera page reads them and hands the failure to the sheet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path, { join } from 'node:path';
import { createRequire } from 'node:module';
import type { readOwnShots as ReadOwnShots } from '@/lib/guest-live-gallery';

// `server-only` does not resolve under the unit runner: stub it, then load the reader.
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const SERVER_ONLY_STUB = path.join(process.cwd(), '__server_only_stub_my_shots__.js');
{
  const stub = new CjsModule(SERVER_ONLY_STUB);
  stub.filename = SERVER_ONLY_STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[SERVER_ONLY_STUB] = stub;
  const originalResolve = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return SERVER_ONLY_STUB;
    return originalResolve.call(this, request, ...rest);
  };
}
const readOwnShots: typeof ReadOwnShots = async (...args) => (await import('@/lib/guest-live-gallery')).readOwnShots(...args);

type Result = { data: unknown; error: unknown; count?: number | null };
type Call = { table: string; method: string; args: unknown[] };

/** A thenable query builder per table — every filter is recorded and returns the builder. */
function stubAdmin(results: Record<string, Result>) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      const builder: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'neq', 'is', 'in', 'order', 'limit', 'not', 'or']) {
        builder[m] = (...args: unknown[]) => {
          calls.push({ table, method: m, args });
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => unknown) =>
        Promise.resolve(results[table] ?? { data: [], error: null, count: 0 }).then(resolve);
      return builder;
    },
    // The blur gate: nobody needs a blur.
    async rpc() {
      return { data: [], error: null };
    },
  };
  return { client: client as unknown as Parameters<typeof readOwnShots>[0], calls };
}

const photo = (id: string, at: string) => ({ photo_id: id, thumb_r2_key: `https://media.example/${id}.webp`, display_r2_key: null, captured_at: at });
const capture = (id: string, at: string) => ({ capture_id: id, thumb_r2_key: `https://media.example/${id}.webp`, display_r2_key: null, captured_at: at });

test('a seat holder who has shot sees those shots — not "0 from this phone"', async () => {
  const { client } = stubAdmin({
    papic_photos: { data: [photo('p2', '2026-12-06T08:53:40Z'), photo('p1', '2026-12-06T08:53:14Z')], error: null, count: 2 },
  });
  const got = await readOwnShots(client, 'ev-1', { guestId: null, seatIds: ['seat-1'] }, 30);
  assert.ok(got, 'the read failed');
  assert.equal(got.total, 2);
  assert.deepEqual(got.shots.map((s) => s.id), ['p2', 'p1']);
});

test('a guest who also holds a seat sees both, newest first, counted together', async () => {
  const { client } = stubAdmin({
    papic_guest_captures: { data: [capture('c1', '2026-12-06T09:00:00Z')], error: null, count: 1 },
    papic_photos: { data: [photo('p1', '2026-12-06T10:00:00Z'), photo('p0', '2026-12-06T08:00:00Z')], error: null, count: 2 },
  });
  const got = await readOwnShots(client, 'ev-1', { guestId: 'g-1', seatIds: ['seat-1'] }, 30);
  assert.ok(got);
  assert.equal(got.total, 3);
  assert.deepEqual(got.shots.map((s) => s.id), ['p1', 'c1', 'p0']);
});

test('the seat half carries the guest half’s filters — clean, a photo or a playable video, not hidden, this event, these seats', async () => {
  const { client, calls } = stubAdmin({ papic_photos: { data: [], error: null, count: 0 } });
  await readOwnShots(client, 'ev-1', { guestId: null, seatIds: ['seat-1'] }, 30);
  const seat = calls.filter((c) => c.table === 'papic_photos');
  const has = (method: string, args: unknown[]) =>
    seat.some((c) => c.method === method && JSON.stringify(c.args) === JSON.stringify(args));
  assert.ok(has('eq', ['event_id', 'ev-1']), 'not scoped to the event');
  assert.ok(has('in', ['paparazzi_seat_id', ['seat-1']]), 'not scoped to the seat');
  assert.ok(has('eq', ['moderation_state', 'clean']), 'an unscreened shot could show');
  assert.ok(has('or', ['photo_type.eq.photo,clip_web_r2_key.not.is.null']), 'a video with no web copy would be counted and never drawn');
  assert.ok(has('is', ['hidden_at', null]), 'a hidden shot would show');
  assert.ok(!calls.some((c) => c.table === 'papic_guest_captures'), 'a seat with no guest asked the guest table');
});

test('🎬 the guest’s own video is listed with its still and its web copy', async () => {
  const clip = (id: string, at: string) => ({
    capture_id: id, media_type: 'clip', thumb_r2_key: null, display_r2_key: null, captured_at: at,
    poster_r2_key: `https://media.example/${id}.jpg`, clip_web_r2_key: `https://media.example/${id}.mp4`, r2_object_key: 'https://media.example/raw.mov',
  });
  const both = { papic_guest_captures: { data: [clip('v1', '2026-12-06T09:00:00Z'), { ...capture('c1', '2026-12-06T08:00:00Z'), media_type: 'photo' }], error: null, count: 2 } };
  const { client, calls } = stubAdmin(both);
  const got = await readOwnShots(client, 'ev-1', { guestId: 'g-1', seatIds: [] }, 30);
  assert.ok(got);
  assert.deepEqual(got.shots.map((s) => [s.id, s.url, s.clipUrl ?? null]), [
    ['v1', 'https://media.example/v1.jpg', 'https://media.example/v1.mp4'],
    ['c1', 'https://media.example/c1.webp', null],
  ]);
  const asked = calls.filter((c) => c.table === 'papic_guest_captures');
  assert.ok(asked.some((c) => c.method === 'or' && c.args[0] === 'media_type.eq.photo,clip_web_r2_key.not.is.null'));
  assert.ok(!asked.some((c) => c.method === 'select' && String(c.args[0]).includes('r2_object_key')), 'the original of a video is never served to a guest');
});

test('🎬 a video plays where it is listed: the Hub’s tile, and the camera’s My shots', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  assert.match(read('lib/guest-live-gallery.ts'), /const clipKey = r\.isClip \? guestSafeKeyForCapture\(gate, tile, r\.clip, 'display'\) : null;\s*if \(!key \|\| \(r\.isClip && !clipKey\)\) return null;/, 'a video skips the blur gate');
  assert.match(read('app/[slug]/_components/your-shots-gallery.tsx'), /clipUrl=\{s\.clipUrl \?\? null\}/);
  assert.match(read('app/[slug]/_components/your-shot-tile.tsx'), /kind=\{clipUrl \? 'clip' : 'photo'\}/);
  assert.match(read('app/papic/guest/_components/papic-guest-capture.tsx'), /playUrl: sh\.clipUrl \?\? null/);
  assert.match(read('app/papic/guest/_components/my-shots-sheet.tsx'), /<video src=\{viewing\.playUrl\} poster=\{viewing\.url\} controls playsInline/);
  assert.match(read('app/papic/guest/_components/save-to-photos.tsx'), /shot\.media === 'clip' \? shot\.playUrl : shot\.url/, 'a video would be saved as its still');
});

test('a refused read of either half is a failed read — never a short list, never 0', async () => {
  const refused = { data: null, error: { message: 'permission denied' }, count: null };
  const seatDown = stubAdmin({
    papic_guest_captures: { data: [capture('c1', '2026-12-06T09:00:00Z')], error: null, count: 1 },
    papic_photos: refused,
  });
  assert.equal(await readOwnShots(seatDown.client, 'ev-1', { guestId: 'g-1', seatIds: ['seat-1'] }, 30), null);
  const guestDown = stubAdmin({ papic_guest_captures: refused, papic_photos: { data: [], error: null, count: 0 } });
  assert.equal(await readOwnShots(guestDown.client, 'ev-1', { guestId: 'g-1', seatIds: ['seat-1'] }, 30), null);
});

test('the Event Hub reads a guest\'s seat shots in the same round, joined through the seat — and a refused join is a failed read', async () => {
  const { client, calls } = stubAdmin({
    papic_guest_captures: { data: [capture('c1', '2026-12-06T09:00:00Z')], error: null, count: 1 },
    papic_photos: { data: [photo('p1', '2026-12-06T10:00:00Z')], error: null, count: 1 },
  });
  const got = await readOwnShots(client, 'ev-1', { guestId: 'g-1', seatIds: (await import('@/lib/guest-live-gallery')).SEATS_HELD_BY_THIS_GUEST }, 30);
  assert.ok(got, 'the read failed');
  assert.equal(got.total, 2);
  const seat = calls.filter((c) => c.table === 'papic_photos');
  const has = (method: string, args: unknown[]) =>
    seat.some((c) => c.method === method && JSON.stringify(c.args) === JSON.stringify(args));
  assert.ok(seat.some((c) => c.method === 'select' && String(c.args[0]).includes('paparazzi_seats!inner(guest_id)')), 'not joined through the seat');
  assert.ok(has('eq', ['paparazzi_seats.guest_id', 'g-1']), 'not scoped to this guest\'s seats');
  assert.ok(has('eq', ['event_id', 'ev-1']), 'not scoped to the event');
  assert.ok(!calls.some((c) => c.table === 'paparazzi_seats'), 'the seats were read first — a round the guest page cannot afford');
  const down = stubAdmin({
    papic_guest_captures: { data: [capture('c1', '2026-12-06T09:00:00Z')], error: null, count: 1 },
    papic_photos: { data: null, error: { message: 'permission denied' }, count: null },
  });
  assert.equal(await readOwnShots(down.client, 'ev-1', { guestId: 'g-1', seatIds: (await import('@/lib/guest-live-gallery')).SEATS_HELD_BY_THIS_GUEST }, 30), null);
});

test('an empty read is a real answer: zero shots, zero total', async () => {
  const { client } = stubAdmin({});
  assert.deepEqual(await readOwnShots(client, 'ev-1', { guestId: 'g-1', seatIds: [] }, 30), { shots: [], total: 0, next: null });
});

test('the seat camera page reads its own shots and hands a failed read to the sheet', () => {
  const page = readFileSync(join(__dirname, '..', 'app', 'papic', 'seat', '[token]', 'page.tsx'), 'utf8');
  assert.match(page, /getSeatOwnShots\(seat\.event_id as string, seat\.seat_id as string, OWN_SHOTS_SHOWN\)/);
  assert.match(page, /myShots=\{ownShots\?\.shots \?\? null\}/);
  assert.match(page, /myShotsUnread=\{ownShots === null\}/, 'a failed read would render as "0 from this phone"');
});
