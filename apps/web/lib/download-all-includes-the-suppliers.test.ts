/**
 * 🤝 Download all includes the photos and clips the couple's suppliers took (owner 2026-12-31, "Include them"): the ones
 * Memories shows, in a folder with each supplier's name. A read that fails is said, never a list short of a supplier.
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPPLIERS_KEY, UNSORTED_KEY, entryName, planDownloadAll, type DownloadFile } from '@/lib/papic-download-all-core';

/* ── `server-only` shim (same as money-reads-are-honest.test.ts) ─────────── */
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = path.join(process.cwd(), '__server_only_stub_download_suppliers__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

let mod: typeof import('@/lib/papic-download-all.server');
before(async () => {
  mod = await import('@/lib/papic-download-all.server');
});

type Row = Record<string, unknown>;
/** A database that applies the filters it is asked for, so a filter that goes missing changes the answer. */
function fakeDb(tables: Record<string, Row[]>, refuse?: string): SupabaseClient {
  return {
    from(table: string) {
      let rows = tables[table] ?? [];
      const q = {
        select: () => q,
        order: () => q,
        eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), q),
        is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
        in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
        range: (a: number, b: number) => {
          const total = rows.length;
          return Promise.resolve(table === refuse ? { data: null, error: { message: 'refused' }, count: null } : { data: rows.slice(a, b + 1), error: null, count: total });
        },
        then: (ok: (v: unknown) => unknown) =>
          Promise.resolve(table === refuse ? { data: null, error: { message: 'refused' } } : { data: rows, error: null }).then(ok),
      };
      return q;
    },
  } as unknown as SupabaseClient;
}

const shot = (id: string, over: Row = {}): Row => ({
  capture_id: id,
  vendor_profile_id: 'v1',
  event_id: 'ev',
  media_type: 'photo',
  r2_object_key: `r2://setnayan-media/${id}.jpg`,
  poster_r2_key: null,
  hidden_at: null,
  nsfw_checked: true,
  consent_basis: 'event_consent',
  orig_bytes: 10,
  ...over,
});
const tables = () => ({
  vendor_papic_captures: [
    shot('shown'),
    shot('other-event', { event_id: 'ev2' }),
    shot('hidden', { hidden_at: '2027-01-01' }),
    shot('unscreened', { nsfw_checked: false }),
    shot('no-consent', { consent_basis: 'pending_dpo_ruling' }),
    shot('hidden-supplier', { vendor_profile_id: 'v2' }),
    shot('clip', { media_type: 'clip', poster_r2_key: 'r2://setnayan-media/p.jpg' }),
    shot('clip-no-poster', { media_type: 'clip' }),
    shot('nameless', { vendor_profile_id: 'v3' }),
  ],
  event_vendors: [
    { event_id: 'ev', linked_vendor_profile_id: 'v2', papic_captures_hidden: true },
    { event_id: 'ev', linked_vendor_profile_id: 'v1', papic_captures_hidden: false },
  ],
  vendor_profiles: [
    { vendor_profile_id: 'v1', business_name: ' Luna Photos ' },
    { vendor_profile_id: 'v3', business_name: null },
  ],
});

test('it takes exactly what Memories shows, with the supplier’s name', async () => {
  const rows = await mod.readSupplierCaptures(fakeDb(tables()), 'ev');
  assert.deepEqual(
    rows?.map((r) => [r.id, r.is_clip, r.supplier]),
    [
      ['shown', false, 'Luna Photos'],
      ['clip', true, 'Luna Photos'],
      ['nameless', false, 'Supplier'],
    ],
  );
});

test('any refused read says so — never a list short of a supplier', async () => {
  for (const table of ['vendor_papic_captures', 'event_vendors', 'vendor_profiles']) {
    assert.equal(await mod.readSupplierCaptures(fakeDb(tables(), table), 'ev'), null, table);
    assert.deepEqual(await mod.readDownloadPlan(planDb(table), 'ev'), { ok: false, reason: 'read_failed' }, table);
  }
});

/** The whole plan's database: the chapter reads answer with nothing. */
function planDb(refuse?: string): SupabaseClient {
  const db = fakeDb({ ...tables(), papic_photos: [], papic_guest_captures: [], events: [] }, refuse) as unknown as {
    from: (t: string) => Record<string, unknown>;
    rpc: () => Promise<unknown>;
  };
  const from = db.from;
  db.from = (t) => Object.assign(from(t), t === 'events' ? { maybeSingle: () => Promise.resolve({ data: { display_name: 'Maria & Jose' }, error: null }) } : {});
  db.rpc = () => Promise.resolve({ data: [], error: null });
  return db as unknown as SupabaseClient;
}

test('the plan the page shows and the route builds holds them', async () => {
  const t = await mod.readDownloadPlan(planDbSized(), 'ev');
  assert.ok(t.ok);
  assert.deepEqual(t.plan.parts.map((p) => [p.chapterKey, p.chapterLabel, p.files.map((f) => f.id)]), [
    [SUPPLIERS_KEY, 'Your suppliers', ['shown', 'nameless']],
  ]);
  assert.ok(t.plan.parts[0]!.files.every((f) => f.needsStrip), 'a supplier’s original leaves without its location too');
});

/** Photos only: a clip's size is asked of storage, which a unit test has none of. */
function planDbSized(): SupabaseClient {
  const db = planDb() as unknown as { from: (t: string) => { eq: (c: string, v: unknown) => unknown } };
  const from = db.from;
  db.from = (t) => {
    const q = from(t);
    if (t === 'vendor_papic_captures') q.eq('media_type', 'photo');
    return q;
  };
  return db as unknown as SupabaseClient;
}

const file = (id: string, at: string, supplier?: string): DownloadFile => ({
  id, kind: 'photo', ref: `r2://m/${id}`, needsStrip: true, ext: 'jpg', at, bytes: 5, chapters: [], ...(supplier === undefined ? {} : { supplier }),
});

test('they are one set after Unsorted, each supplier’s photos together', () => {
  const plan = planDownloadAll(
    [file('b2', '2027-02-14T03:00:00Z', 'Bea'), file('a1', '2027-02-14T04:00:00Z', 'Ana'), file('b1', '2027-02-14T01:00:00Z', 'Bea'), file('g', '2027-02-14T02:00:00Z')],
    [],
  );
  assert.deepEqual(plan.parts.map((p) => [p.chapterKey, p.files.map((f) => f.id)]), [
    [UNSORTED_KEY, ['g']],
    [SUPPLIERS_KEY, ['a1', 'b1', 'b2']],
  ]);
  assert.equal(plan.count, 4);
});

test('the folder is the supplier’s name, and no name can climb out of it', () => {
  const at = '2027-02-14T01:00:00Z';
  assert.equal(entryName(file('x', at, 'Luna Photos'), 0), 'Luna Photos/2027-02-14-0001-x.jpg');
  assert.equal(entryName(file('x', at, '../../etc'), 0), 'etc/2027-02-14-0001-x.jpg');
  assert.equal(entryName(file('x', at, 'A/B: Co.'), 0), 'A B Co/2027-02-14-0001-x.jpg');
  for (const bad of ['..', '', ' / ', '.']) assert.equal(entryName(file('x', at, bad), 0), 'Supplier/2027-02-14-0001-x.jpg');
  assert.equal(entryName(file('x', at), 0), '2027-02-14-0001-x.jpg', 'a guest’s photo stays at the top');
});
