/**
 * 🖼 A PAGE LEFT OPEN STILL SHOWS ITS PHOTOS (27 Dec 2026). The addresses of the Hub's pictures end after an hour. One that
 * fails asks the guest's own route for a fresh one, once; Save goes through their own save route. Three doors over one
 * stand-in database: what the page draws (`getGuestLiveGallery`, `getGuestOwnShots`), the fresh address, and Save.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const need = createRequire(import.meta.url);
type Row = Record<string, unknown>;
const ME = 'g-me';
const TOKEN = 'token-me';
let db: Record<string, Row[]> = {};
let blur: string[] = [];
let refused = new Set<string>();
/** The stored file Save read. */
let served: string[] = [];

/** Answers the filters it is sent, and holds back the columns it was not asked for. */
function from(table: string) {
  let rows = [...(db[table] ?? [])];
  let columns = '*';
  const answer = () => {
    if (refused.has(table)) return { data: null, error: { message: 'refused' }, count: null };
    const names = columns.split(',').map((c) => c.trim().replace(/[!(].*$/, ''));
    const data = rows.map((r) => Object.fromEntries(names.map((n) => (n.includes(':') ? [n.split(':')[0]!, r[n.split(':')[1]!]] : [n, r[n]]))));
    return { data, error: null, count: rows.length };
  };
  const q: Record<string, unknown> = {};
  const at = (r: Row, c: string) => (c.includes('.') ? (r[c.split('.')[0]!] as Row | null)?.[c.split('.')[1]!] : r[c]);
  q.select = (c: string) => ((columns = c), q);
  q.eq = (c: string, v: unknown) => ((rows = rows.filter((r) => at(r, c) === v)), q);
  q.is = (c: string, v: unknown) => ((rows = rows.filter((r) => (at(r, c) ?? null) === v)), q);
  q.in = (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(at(r, c)))), q);
  for (const m of ['or', 'order', 'limit', 'not', 'update', 'gte', 'lte']) q[m] = () => q;
  q.maybeSingle = async () => ({ ...answer(), data: answer().data?.[0] ?? null });
  q.then = (go: (a: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(answer()).then(go, no);
  return q;
}
const admin = {
  from,
  rpc: async (_: string, a: { p_source_ids?: string[] }) => (refused.has('blur') ? { data: null, error: { message: 'refused' } } : { data: (a.p_source_ids ?? []).filter((id) => blur.includes(id)).map((source_id) => ({ source_id })), error: null }),
};
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => admin };
    if (request.endsWith('lib/uploads')) return { displayUrlForStoredAsset: async (k: string | null) => k, parseStoredAsset: (k: string) => ({ kind: 'r2', bucket: 'b', key: k }) };
    if (request.endsWith('lib/r2')) return { getR2Client: () => ({ send: async (c: { input: { Key: string } }) => (served.push(c.input.Key), { Body: { transformToByteArray: async () => new Uint8Array([1]) } }) }) };
    if (request.endsWith('lib/papic-derivatives')) return { stripPhotoMetadata: async (b: Uint8Array) => (served.push('location removed'), Buffer.from(b)) };
    return load.call(this, request, ...rest);
  };
}
const { getGuestLiveGallery, getGuestOwnShots } = need('./guest-live-gallery') as typeof import('./guest-live-gallery');
const { freshShotAddress } = need('./fresh-shot-address.server') as typeof import('./fresh-shot-address.server');
const save = need('../app/papic/me/[token]/photo/route') as typeof import('../app/papic/me/[token]/photo/route');
const { freshShotUrl } = need('../app/[slug]/_components/fresh-shot-url') as typeof import('../app/[slug]/_components/fresh-shot-url');
const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const shot = (over: Row = {}): Row => ({
  photo_id: 's-1', capture_id: 's-1', event_id: 'ev-1', moderation_state: 'clean', hidden_at: null, photo_type: 'photo', media_type: 'photo',
  thumb_r2_key: 'small', display_r2_key: 'middle', poster_r2_key: null, clip_web_r2_key: null, r2_object_key: 'ORIGINAL', full_res_dropped_at: null,
  captured_at: '2026-12-06T10:00:00+00:00', guest_id: 'g-somebody', paparazzi_seats: { guest_id: 'g-somebody' }, ...over,
});
const tag = (source_table: string, over: Row = {}): Row => ({ source_id: 's-1', source_table, event_id: 'ev-1', guest_id: ME, removed_at: null, created_at: '2026-12-06', ...over });
const LANES = [
  { id: 's-1', sourceTable: 'papic_photos' as const },
  { id: 's-1', sourceTable: 'papic_guest_captures' as const },
];
type Lane = (typeof LANES)[number];
/** One shot in one lane, on an event whose day is `ago` days back. */
function set(lane: Lane, over: Row = {}, o: { tagged?: Row | false; ago?: number } = {}) {
  db = {
    events: [{ event_id: 'ev-1', event_date: day(-(o.ago ?? 0)), event_end_date: null, venue_latitude: null, venue_longitude: null }],
    guests: [{ guest_id: ME, event_id: 'ev-1', qr_token: TOKEN, deleted_at: null }],
    photo_tags: o.tagged === false ? [] : [tag(lane.sourceTable, o.tagged ?? {})],
    [lane.sourceTable]: [shot(over)],
  };
}
const drawn = async () => (await getGuestLiveGallery('ev-1', ME))?.photos.map((p) => p.url);
const mine = async () => (await getGuestOwnShots('ev-1', ME))?.shots.map((p) => p.url);
const saved = async (lane: Lane) => {
  served = [];
  const url = `https://x.test/papic/me/${TOKEN}/photo?id=s-1&src=${lane.sourceTable === 'papic_photos' ? 'seat' : 'guest'}`;
  const res = await save.GET(new Request(url), { params: Promise.resolve({ token: TOKEN }) });
  return { status: res.status, served };
};
beforeEach(() => {
  blur = [];
  refused = new Set();
  // Midday at the venue, whatever hour this runs: the event's day is open.
  test.mock.timers.reset();
  test.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T04:00:00Z') });
});

test('a photo they are in: the page, the fresh address and Save agree; Save is full size with the location removed', async () => {
  for (const lane of LANES) {
    set(lane);
    assert.deepEqual(await drawn(), ['small']);
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'small');
    assert.deepEqual(await saved(lane), { status: 200, served: ['ORIGINAL', 'location removed'] });
    set(lane, { thumb_r2_key: null });
    assert.deepEqual(await drawn(), ['middle']);
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'middle');
  }
});

test('a photo that must be blurred: the blurred stand-in at all three, or nothing where there is none', async () => {
  for (const lane of LANES) {
    blur = ['s-1'];
    set(lane, { faceblock_baked_at: '2026-12-06', safe_thumb_r2_key: 'blurred-small', safe_tile_r2_key: 'blurred-tile', safe_display_r2_key: null, wall_safe_r2_key: null });
    assert.deepEqual(await drawn(), ['blurred-small']);
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'blurred-small');
    assert.deepEqual(await saved(lane), { status: 200, served: ['blurred-tile'] });
    set(lane);
    assert.deepEqual(await drawn(), []);
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'gone');
    assert.deepEqual(await saved(lane), { status: 404, served: [] });
  }
});

test('held back, taken back, another’s or deleted: refused at all three', async () => {
  const cases: Array<[string, Row, { tagged?: Row | false }?]> = [
    ['not checked yet', { moderation_state: 'unscreened' }],
    ['held back by the check', { moderation_state: 'nsfw_blocked' }],
    ['held back for somebody in it', { moderation_state: 'consent_withheld' }],
    ['taken back', { hidden_at: '2026-12-07' }],
    ['"Not me" was pressed', {}, { tagged: { removed_at: '2026-12-07' } }],
    ['another guest’s tag', {}, { tagged: { guest_id: 'g-somebody' } }],
    ['nobody’s tag', {}, { tagged: false }],
    ['another event’s photo', { event_id: 'ev-2' }, { tagged: { event_id: 'ev-2' } }],
  ];
  for (const lane of LANES) {
    for (const [what, over, o] of cases) {
      set(lane, over, o);
      assert.deepEqual(await drawn(), [], what);
      assert.equal(await freshShotAddress('ev-1', ME, lane), 'gone', what);
      assert.deepEqual(await saved(lane), { status: 404, served: [] }, what);
    }
    db[lane.sourceTable] = [];
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'gone', 'deleted');
    assert.equal((await saved(lane)).status, 404, 'deleted');
  }
});

test('the closed gallery: from two days after, the Hub draws no "Memories of you" and gets no fresh address; their own shots stay', async () => {
  // The Hub's own window: the day, and the day after it.
  assert.match(read('app/[slug]/_lib/loaders.ts'), /const guestLiveGallery =\s*dayOfPhase === 'live' \|\| dayOfPhase === 'post'/);
  for (const lane of LANES) {
    for (const [ago, open] of [[-3, false], [0, true], [1, true], [2, false], [40, false]] as const) {
      set(lane, {}, { ago });
      assert.equal(await freshShotAddress('ev-1', ME, lane), open ? 'small' : 'gone', `${ago} days after`);
      set(lane, { guest_id: ME, paparazzi_seats: { guest_id: ME } }, { tagged: false, ago });
      assert.deepEqual(await mine(), ['small']);
      assert.equal(await freshShotAddress('ev-1', ME, lane), 'small', `their own, ${ago} days after`);
    }
  }
});

test('videos: their own (its still, and the video itself); never somebody else’s, and never one that needs a blur', async () => {
  const film = { photo_type: 'clip', media_type: 'clip', poster_r2_key: 'still', clip_web_r2_key: 'film' };
  const own = { guest_id: ME, paparazzi_seats: { guest_id: ME } };
  for (const lane of LANES) {
    set(lane, { ...film, ...own }, { tagged: false });
    assert.deepEqual(await mine(), ['still']);
    assert.equal(await freshShotAddress('ev-1', ME, lane), 'still');
    assert.equal(await freshShotAddress('ev-1', ME, lane, true), 'film');
    blur = ['s-1'];
    assert.deepEqual(await mine(), []);
    for (const clip of [false, true]) assert.equal(await freshShotAddress('ev-1', ME, lane, clip), 'gone');
    blur = [];
    for (const over of [film, { ...film, ...own, clip_web_r2_key: null }]) {
      set(lane, over);
      for (const clip of [false, true]) assert.equal(await freshShotAddress('ev-1', ME, lane, clip), 'gone');
    }
    set(lane, own);
    assert.equal(await freshShotAddress('ev-1', ME, lane, true), 'gone', 'a photo asked for as a video');
  }
});

test('a read that failed says so: never "gone", never an address', async () => {
  for (const what of ['photo_tags', 'papic_photos', 'events', 'blur']) {
    set(LANES[0]!);
    refused = new Set([what]);
    assert.equal(await freshShotAddress('ev-1', ME, LANES[0]!), null, what);
  }
});

test('the route: their own pass first, then a passing address nobody keeps', () => {
  const route = read('app/api/papic/my-shots-save/route.ts');
  const steps = ['if (!UUID.test(eventId) || !freshOk', 'await readGuestSession({ eventId })', 'if (!session || session.event_id !== eventId)', 'freshShotAddress(eventId, session.guest_id, shot,', "if (address === 'gone')", 'NextResponse.redirect(address, { status: 302, headers: NOT_HELD })'].map((x) => route.indexOf(x));
  assert.ok(steps.every((n, i) => n > 0 && (i === 0 || n > steps[i - 1]!)), steps.join());
  assert.match(route, /NOT_HELD = \{ 'Cache-Control': 'private, no-store' \}/);
  assert.equal(freshShotUrl('ev', { id: 's', sourceTable: 'papic_photos' }), '/api/papic/my-shots-save?event=ev&fresh=s&src=seat');
  assert.equal(freshShotUrl('ev', { id: 's', sourceTable: 'papic_guest_captures' }, true), '/api/papic/my-shots-save?event=ev&fresh=s&src=guest&clip=1');
});

test('once per address, and with no signal only when there is one again', () => {
  const hook = read('app/_components/gallery/use-asks-again.ts');
  const steps = ['failed.current === url) return', 'failed.current = url;', 'withSignal(() => setAgain(url))'].map((x) => hook.indexOf(x));
  assert.ok(steps.every((n, i) => n > 0 && (i === 0 || n > steps[i - 1]!)), steps.join());
  assert.doesNotMatch(hook, /setInterval|setTimeout/);
  const memories = read('app/[slug]/_components/photos-of-you-gallery.tsx');
  assert.doesNotMatch(memories, /<img src=\{p\.url\}/);
  assert.match(memories, /url=\{qrToken \? ownShotSaveUrl\(qrToken, opened\) : opened\.url\}/);
  assert.match(read('app/[slug]/_components/site-body.tsx'), /<PhotosOfYouGallery[\s\S]{0,900}qrToken=\{guest\.qr_token \|\| null\}/);
  const own = read('app/[slug]/_components/your-shot-tile.tsx');
  assert.match(own, /<img \{\.\.\.picture\}/);
  assert.match(own, /url=\{clipUrl \? \(freshClip \?\? clipUrl\) : saveUrl\}/);
});
