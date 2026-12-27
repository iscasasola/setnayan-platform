/**
 * a-list-behind-a-key-reaches-its-end.test.ts — `readAllByKey` against a server that gives at most 1,000 rows at a time,
 * and the two photo lists that rest on it: whole, or not used.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllByKey, readAllByKeyFor } from './read-all-pages';
import { loadConsentVetoedPapicIds, publicKeyForCapture } from '../app/[slug]/_components/editorial/consent-veto';

type Row = Record<string, unknown>;
type Asked = { table: string; ids: number };
type Opts = { refuse?: { table: string; request: number }; short?: string; onAnswer?: (table: string, nth: number) => void };

/** At most 1,000 rows an answer, the filtered total beside them, and no more than 600 ids in one address. */
function server(tables: Record<string, Row[]>, blursAll: boolean, opts: Opts = {}) {
  const asked: Asked[] = [];
  const from = (table: string) => {
    const keep: ((r: Row) => boolean)[] = [];
    let order: string | null = null;
    let max = 1000;
    let ids = 0;
    let counted = false;
    const q: Record<string, unknown> = {
      select: (_: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q),
      eq: (c: string, v: unknown) => (keep.push((r) => !(c in r) || r[c] === v), q),
      is: () => q,
      not: () => q,
      in: (c: string, v: string[]) => ((ids = v.length), keep.push((r) => v.includes(r[c] as string)), q),
      gt: (c: string, v: string) => (keep.push((r) => (r[c] as string) > v), q),
      order: (c: string) => ((order = c), q),
      limit: (n: number) => ((max = Math.min(n, 1000)), q),
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => {
        asked.push({ table, ids });
        const nth = asked.filter((a) => a.table === table).length;
        const answer = () => {
          if (ids > 600) return { data: null, error: { message: 'Bad Request' }, count: null };
          if (opts.refuse?.table === table && opts.refuse.request === nth) return { data: null, error: { message: 'no' }, count: null };
          const rows = (tables[table] ?? []).filter((r) => keep.every((k) => k(r)));
          if (order) rows.sort((a, b) => ((a[order!] as string) < (b[order!] as string) ? -1 : 1));
          const data = opts.short === table && nth > 1 ? [] : rows.slice(0, max);
          return { data, error: null, count: counted ? rows.length : null };
        };
        const a = answer();
        opts.onAnswer?.(table, nth);
        return Promise.resolve(a).then(ok, no);
      },
    };
    return q;
  };
  return { db: { from, rpc: async () => ({ data: blursAll, error: null }) } as unknown as SupabaseClient, asked };
}
const key = (p: string, i: number) => `${p}${String(i).padStart(5, '0')}`;
const make = (n: number, f: (i: number) => Row) => Array.from({ length: n }, (_, i) => f(i));
const load = (db: SupabaseClient) => loadConsentVetoedPapicIds(db as never, 'e');

const readPhotos = (db: SupabaseClient) =>
  readAllByKey<Row>('photo_id', (after, size) => {
    let q = db.from('papic_photos').select('photo_id', { count: 'exact' });
    if (after) q = q.gt('photo_id', after);
    return q.order('photo_id').limit(size);
  });

test('an ordinary list is one request; 1,001 rows are two, each row once', async () => {
  for (const [n, requests] of [[0, 1], [300, 1], [1000, 1], [1001, 2], [2500, 3]] as const) {
    const s = server({ papic_photos: make(n, (i) => ({ photo_id: key('p', i) })) }, false);
    const read = await readPhotos(s.db);
    assert.equal(read.complete, true);
    assert.equal(new Set(read.rows.map((r) => r.photo_id)).size, n);
    assert.equal(read.rows.length, n);
    assert.equal(s.asked.length, requests, `${n} rows`);
  }
});

test('a row that goes while the list is read makes no other row go missing', async () => {
  const photos = make(1500, (i) => ({ photo_id: key('p', i) }));
  const s = server({ papic_photos: photos }, false, { onAnswer: (_, nth) => void (nth === 1 && photos.splice(0, 5)) });
  const read = await readPhotos(s.db);
  assert.equal(read.complete, true);
  const got = new Set(read.rows.map((r) => r.photo_id));
  for (const p of photos) assert.ok(got.has(p.photo_id), `${p.photo_id} was skipped`);
});

test('a refused, short or uncounted answer is not the whole list', async () => {
  const photos = make(1500, (i) => ({ photo_id: key('p', i) }));
  assert.equal((await readPhotos(server({ papic_photos: photos }, false, { refuse: { table: 'papic_photos', request: 2 } }).db)).complete, false);
  assert.equal((await readPhotos(server({ papic_photos: photos }, false, { short: 'papic_photos' }).db)).complete, false);
  assert.equal((await readAllByKey<Row>('id', async () => ({ data: [{ id: 'a' }], error: null }))).complete, false);
  assert.equal((await readAllByKeyFor<Row>([], 'id', async () => assert.fail('nothing to ask'))).complete, true);
});

const GUESTS = make(700, (i) => ({ guest_id: key('g', i) }));
const TAGS = make(1400, (i) => ({ tag_id: key('t', i), source_id: key('p', i), guest_id: key('g', i % 700) }));

test('the photo list: 700 guests and 1,400 tags are read to their end, a part of the ids at a time', async () => {
  const s = server({ guests: GUESTS, photo_tags: TAGS, papic_photos: [] }, false);
  const v = await load(s.db);
  assert.equal(v.failed, false);
  assert.equal(v.ids.size, 1400);
  assert.ok(s.asked.every((a) => a.ids <= 100), 'the ids go in parts');
  const oneGuest = make(1001, (i) => ({ tag_id: key('t', i), source_id: key('p', i), guest_id: 'g00000' }));
  assert.equal((await load(server({ guests: [GUESTS[0]!], photo_tags: oneGuest }, false).db)).ids.size, 1001);
  assert.equal((await load(server({ guests: make(1001, (i) => ({ guest_id: key('g', i) })), photo_tags: [{ tag_id: 't', source_id: 'last', guest_id: key('g', 1000) }] }, false).db)).ids.has('last'), true);
});

test('the photo list for the whole event is read to its end too, in both tables', async () => {
  const s = server({ papic_photos: make(1001, (i) => ({ photo_id: key('p', i) })), papic_guest_captures: make(1001, (i) => ({ capture_id: key('c', i) })), guests: [] }, true);
  const v = await load(s.db);
  assert.equal(v.failed, false);
  assert.equal(v.ids.size, 2002);
});

test('⚖ the rule: a list that is not whole answers for no photo at all', async () => {
  const two = { guests: make(1500, (i) => ({ guest_id: key('g', i) })), photo_tags: make(1500, (i) => ({ tag_id: key('t', i), source_id: key('p', i), guest_id: 'g00000' })) };
  const all = { papic_photos: make(1500, (i) => ({ photo_id: key('p', i) })), papic_guest_captures: [], guests: [] };
  const cases: [string, Record<string, Row[]>, boolean, Opts][] = [
    ['guests, second page refused', two, false, { refuse: { table: 'guests', request: 2 } }],
    ['guests, second page empty', two, false, { short: 'guests' }],
    ['tags, second page refused', two, false, { refuse: { table: 'photo_tags', request: 2 } }],
    ['tags, second page empty', two, false, { short: 'photo_tags' }],
    ['tags, a later part of the ids refused', two, false, { refuse: { table: 'photo_tags', request: 5 } }],
    ['event, second page refused', all, true, { refuse: { table: 'papic_photos', request: 2 } }],
    ['event, second page empty', all, true, { short: 'papic_photos' }],
  ];
  for (const [what, tables, blursAll, opts] of cases) {
    const v = await load(server(tables, blursAll, opts).db);
    assert.equal(v.failed, true, what);
    for (const id of ['p00000', 'p01499', 'anything']) assert.equal(publicKeyForCapture(v, id, 'r2://media/x.jpg'), null, `${what}: ${id}`);
  }
});

test('⚖ the story desk’s list keeps the same rule', async () => {
  const Mod = require('node:module') as { _load: (r: string, ...rest: unknown[]) => unknown };
  const real = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request === 'server-only' || request === 'client-only' ? {} : real.call(this, request, ...rest);
  };
  const { vetoedCaptureIds } = await import('../app/dashboard/[eventId]/story/_lib/load-desk');
  const ask = (opts?: Opts) => vetoedCaptureIds(server({ guests: GUESTS, photo_tags: make(1001, (i) => ({ tag_id: key('t', i), source_id: key('c', i), guest_id: 'g00000' })) }, false, opts).db as never, 'e');
  assert.equal((await ask())?.size, 1001);
  assert.equal(await ask({ refuse: { table: 'photo_tags', request: 2 } }), null);
  assert.equal(await ask({ short: 'photo_tags' }), null);
  assert.equal(await ask({ refuse: { table: 'guests', request: 1 } }), null);
  const desk = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/story/_lib/load-desk.ts'), 'utf8');
  assert.match(desk, /taggedGuestOptedOut: veto === null \|\| \(capId \? veto\.has\(capId\) : true\)/);
});
