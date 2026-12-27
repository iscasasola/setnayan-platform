/**
 * 📸 A GUEST'S SAVE ALL IS WHAT IT SAYS (27 Dec 2026). Two doors over one stand-in database: the list the button counts
 * (`readOwnSaveAll`) and the address each file is fetched from (`/papic/me/[token]/photo`). Whatever is listed is handed
 * over, in the size the list said; whatever that address refuses is not listed. Then the words and the rounds.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NEW_ROUND, afterBatch, nextToSave, saveAllAtATime, saveAllLabel, saveSizeWords, savedSoFar, whatIsSaved, type OwnSave } from './guest-save-all';

(globalThis as { React?: unknown }).React = React;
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
const { readOwnSaveAll } = need('./guest-save-all.server') as typeof import('./guest-save-all.server');
const photoDoor = need('../app/papic/me/[token]/photo/route') as typeof import('../app/papic/me/[token]/photo/route');

const LANES = ['papic_photos', 'papic_guest_captures'] as const;
type Lane = (typeof LANES)[number];
const row = (id: string, over: Row = {}): Row => ({
  photo_id: id, capture_id: id, event_id: 'ev-1', moderation_state: 'clean', hidden_at: null, photo_type: 'photo', media_type: 'photo',
  thumb_r2_key: 'small', display_r2_key: 'smaller copy', clip_web_r2_key: null, r2_object_key: 'ORIGINAL', full_res_dropped_at: null,
  captured_at: '2026-12-06T10:00:00+00:00', guest_id: ME, paparazzi_seats: { guest_id: ME }, ...over,
});
const by = (who: string): Row => ({ guest_id: who, paparazzi_seats: { guest_id: who } });
function set(lane: Lane, rows: Row[], tags: Row[] = []) {
  db = {
    guests: [{ guest_id: ME, event_id: 'ev-1', qr_token: TOKEN, deleted_at: null }],
    photo_tags: tags.map((t) => ({ source_table: lane, event_id: 'ev-1', guest_id: ME, removed_at: null, created_at: '2026-12-06', ...t })),
    [lane]: rows,
  };
}
const read = () => readOwnSaveAll('ev-1', ME, TOKEN);
const list = async () => (await read())?.items;
/** What the address hands over: 'full', 'smaller', or nothing. */
async function handed(lane: Lane, id: string) {
  served = [];
  const url = `https://x.test/papic/me/${TOKEN}/photo?id=${id}&src=${lane === 'papic_photos' ? 'seat' : 'guest'}`;
  const res = await photoDoor.GET(new Request(url), { params: Promise.resolve({ token: TOKEN }) });
  if (res.status !== 200) return null;
  return served[0] === 'ORIGINAL' && served[1] === 'location removed' ? 'full' : 'smaller';
}
beforeEach(() => {
  blur = [];
  refused = new Set();
});

test('every photo listed is handed over in the size the list says, and what is refused is not listed', async () => {
  const baked = { faceblock_baked_at: '2026-12-06', safe_thumb_r2_key: 'b', safe_tile_r2_key: 'blurred', safe_display_r2_key: null, wall_safe_r2_key: null };
  const cases: Array<[string, Row, { tag?: Row; blurred?: boolean }, 'full' | 'smaller' | null]> = [
    ['a shot of mine nobody is tagged in', {}, {}, 'full'],
    ['a photo of me by somebody else', by('g-other'), { tag: {} }, 'full'],
    ['its full size is no longer kept', { full_res_dropped_at: '2027-03-09' }, {}, 'smaller'],
    ['mine, and it must be blurred', baked, { blurred: true }, 'smaller'],
    ['mine, must be blurred, no blurred copy', {}, { blurred: true }, null],
    ['of me, must be blurred, no blurred copy', by('g-other'), { tag: {}, blurred: true }, null],
    ['mine, held back', { moderation_state: 'pending' }, {}, null],
    ['mine, taken back', { hidden_at: '2026-12-07' }, {}, null],
    ['I said it is not me', by('g-other'), { tag: { removed_at: '2026-12-07' } }, null],
    ['somebody else’s, not of me', by('g-other'), {}, null],
  ];
  for (const lane of LANES)
    for (const [what, over, o, size] of cases) {
      blur = o.blurred ? ['s-1'] : [];
      set(lane, [row('s-1', over)], o.tag ? [{ source_id: 's-1', ...o.tag }] : []);
      const got = await list();
      assert.deepEqual(got?.map((i) => (i.full ? 'full' : 'smaller')), size ? [size] : [], `${lane}: ${what}, listed`);
      assert.equal(await handed(lane, 's-1'), size, `${lane}: ${what}, handed over`);
      if (size) assert.equal(got![0]!.url, `/papic/me/${TOKEN}/photo?id=s-1&src=${lane === 'papic_photos' ? 'seat' : 'guest'}`);
    }
});

test('a shot I took and am in is one file; every tagged photo counts, not the first two dozen', async () => {
  const many = Array.from({ length: 130 }, (_, i) => row(`t-${i}`, by('g-other')));
  set('papic_guest_captures', [row('s-1'), ...many], [{ source_id: 's-1' }, ...many.map((m) => ({ source_id: m.capture_id }))]);
  const got = (await list())!;
  assert.equal(got.length, 131);
  assert.deepEqual(got.filter((i) => i.mine).map((i) => i.key), ['papic_guest_captures:s-1']);
});

test('more than the list holds: the newest, and it says there are older ones', async () => {
  const many = Array.from({ length: 502 }, (_, i) => row(`m-${String(i).padStart(3, '0')}`, { captured_at: `2026-12-06T10:${String(i % 60).padStart(2, '0')}:00+00:00` }));
  set('papic_guest_captures', many.slice(0, 500));
  assert.deepEqual([(await read())!.items.length, (await read())!.more], [500, false]);
  set('papic_guest_captures', many);
  assert.deepEqual([(await read())!.items.length, (await read())!.more], [500, true]);
});

test('the camera’s "Save to Photos" saves what I took, in the same size, by the same address', async () => {
  set('papic_guest_captures', [row('mine'), row('late', { full_res_dropped_at: '2027-03-09' }), row('of-me', by('g-other'))], [{ source_id: 'of-me' }]);
  const { readOwnSaveCopies } = need('./papic-own-save-copies') as typeof import('./papic-own-save-copies');
  db.papic_guest_captures = db.papic_guest_captures!.map((r) => ({ ...r, client_capture_id: r.guest_id === ME ? `phone-${r.capture_id as string}` : null }));
  const all = (await list())!.filter((i) => i.mine);
  const copies = (await readOwnSaveCopies('ev-1', ME))!;
  assert.ok(all.length > 1 && all.some((i) => i.full));
  assert.deepEqual(copies.map((c) => [c.url, c.full, c.media]), all.map((i) => [i.url, i.full, i.media]));
  for (const c of copies) assert.equal(c.clientId, all.find((i) => i.key.endsWith(`:${c.id}`))!.key.startsWith('papic_guest') ? `phone-${c.id}` : null);
  for (const t of ['guests', 'papic_guest_captures', 'papic_photos', 'blur']) {
    refused = new Set([t]);
    assert.equal(await readOwnSaveCopies('ev-1', ME), null, t);
  }
});

test('a video of mine is the web copy; one without it, or that needs a blur, is not counted', async () => {
  const clip = { photo_type: 'clip', media_type: 'clip', clip_web_r2_key: 'web copy' };
  for (const lane of LANES) {
    set(lane, [row('s-1', clip), row('s-2', { ...clip, clip_web_r2_key: null }), row('s-3', clip)]);
    blur = ['s-3'];
    const got = (await list())!;
    assert.deepEqual(got.map((i) => [i.key, i.media, i.full]), [[`${lane}:s-1`, 'clip', false]]);
    assert.match(got[0]!.url, /^\/api\/papic\/my-shots-save\?event=ev-1&fresh=s-1&src=(seat|guest)&clip=1$/);
  }
});

test('a read that is refused is no list at all, never a short one', async () => {
  for (const what of ['papic_guest_captures', 'papic_photos', 'photo_tags', 'blur']) {
    set('papic_guest_captures', [row('s-1')], [{ source_id: 's-1' }]);
    refused = new Set([what]);
    assert.equal(await read(), null, what);
  }
});

const item = (key: string, over: Partial<OwnSave> = {}): OwnSave => ({ key, media: 'photo', mine: true, full: true, url: `/${key}`, ...over });

test('the size is said before the press, and only a size that is true', () => {
  const clip = item('c', { media: 'clip', full: false });
  assert.equal(saveSizeWords([item('a'), item('b'), clip], 'Mar 8, 2027'), 'Keep them. Full size until Mar 8, 2027.');
  assert.equal(saveSizeWords([item('a')], null), 'Keep them in full size.');
  assert.equal(saveSizeWords([item('a', { full: false }), item('b', { full: false })], null), 'Your photos are saved as the smaller copies.');
  assert.doesNotMatch(saveSizeWords([item('a', { full: false })], 'Mar 8, 2027')!, /[Ff]ull size/);
  assert.equal(saveSizeWords([item('a'), item('b', { full: false })], 'Mar 8, 2027'), 'Keep them. Full size until Mar 8, 2027. 1 of 2 photos is saved as a smaller copy.');
  assert.equal(saveSizeWords([clip], 'Mar 8, 2027'), null);
});

test('a round: the count is the files, what did not load is said and offered again', () => {
  const all = [item('a'), item('b'), item('c'), item('d', { media: 'clip', full: false })];
  assert.equal(whatIsSaved(all), '3 photos and 1 video');
  assert.equal(saveAllLabel(all, NEW_ROUND), 'Save all · 3 photos and 1 video');
  assert.equal(savedSoFar(all, NEW_ROUND), null);
  const one = afterBatch(NEW_ROUND, { saved: ['a'], missed: ['b'], gone: [] });
  assert.deepEqual(nextToSave(all, one).map((i) => i.key), ['c', 'd'], 'what was not tried comes before what did not load');
  assert.equal(saveAllLabel(all, one), 'Save the rest · 1 photo and 1 video');
  assert.equal(saveAllAtATime(all, NEW_ROUND), null);
  const many = Array.from({ length: 47 }, (_, i) => item(`m${i}`));
  assert.equal(saveAllAtATime(many, NEW_ROUND), 'They are saved up to 20 at a time.', 'a press that cannot take all of them says so first');
  assert.equal(saveAllAtATime(many, afterBatch(NEW_ROUND, { saved: many.slice(0, 27).map((i) => i.key), missed: [], gone: [] })), null);
  const two = afterBatch(one, { saved: ['c'], missed: [], gone: ['d'] });
  assert.deepEqual(nextToSave(all, two).map((i) => i.key), ['b']);
  assert.equal(saveAllLabel(all, two), 'Try 1 again');
  assert.equal(savedSoFar(all, two), '2 of 4 saved. 1 didn’t load. 1 is no longer here.');
  const three = afterBatch(two, { saved: ['b'], missed: [], gone: [] });
  assert.equal(saveAllLabel(all, three), 'Saved');
  assert.equal(savedSoFar(all, three), '3 of 4 saved. 1 is no longer here.');
});

test('the page: the number of things shot, the button and the size come from the one list', () => {
  const { WereYouThere } = need('../app/[slug]/_components/story/were-you-there') as typeof import('../app/[slug]/_components/story/were-you-there');
  const saves = [...'abcdefgh'].map((k) => item(k)).concat(item('of-me', { mine: false }), item('v', { media: 'clip', full: false }));
  const draw = (own: Row) =>
    renderToStaticMarkup(
      createElement(WereYouThere, {
        own: { signedIn: true, appearsIn: [], shot: [], said: [], tableLabel: null, ...own } as never,
        anchors: [], windowMs: 0, eventId: 'ev-1', eventName: 'Ligaya & Dante', occasion: 'wedding', host: 'couple', storyCard: null, keptUntil: 'Mar 8, 2027',
      }),
    );
  const html = draw({ saves: { items: saves, more: false } });
  assert.match(html, /data-save-all-own="10"/);
  assert.match(html, /Save all · 9 photos and 1 video/);
  assert.match(html, />9<\/dd><dt[^>]*>things you shot/);
  assert.match(html, /Full size until Mar 8, 2027/);
  assert.match(draw({ saves: { items: saves.filter((s) => s.mine), more: false } }), /data-save-all-own="9"/, 'a guest who only took photos has the button too');
  assert.doesNotMatch(html, /data-older-ones/);
  const older = draw({ saves: { items: saves, more: true } });
  assert.match(older, /These are your newest 10\. Older ones are under Me, in your photos\./);
  assert.match(older, />9\+<\/dd>/);
  const late = draw({ saves: { items: saves.map((s) => ({ ...s, full: false })), more: false } });
  assert.match(late, /saved as the smaller copies/);
  assert.doesNotMatch(late, /[Ff]ull size|After that date/);
});
