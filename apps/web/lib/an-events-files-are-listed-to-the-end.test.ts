/**
 * an-events-files-are-listed-to-the-end.test.ts — the list of an event's files is whole before the event is removed, or
 * nothing is removed and the person tries again. The list is EXECUTED against a server that gives at most 1,000 rows.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

type Row = Record<string, unknown>;
const E = '044f7e64-95aa-4dcb-84c1-7263bf494eaa';
const G = '11111111-2222-4333-8444-555555555555';
let tables: Record<string, Row[]> = {};
let refuse: { table: string; request: number } | null = null;
let short: string | null = null;
let asked: string[] = [];
const ADMIN = {
  from: (table: string) => {
    let after = '';
    let key = '';
    let max = 1000;
    const nth = () => asked.filter((t) => t === table).length;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: () => q,
      gt: (_: string, v: string) => ((after = v), q),
      order: (c: string) => ((key = c), q),
      limit: (n: number) => ((max = Math.min(n, 1000)), q),
      maybeSingle: async () => (asked.push(table), refuse?.table === table ? { data: null, error: { message: 'no' } } : { data: { event_id: E }, error: null }),
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => {
        asked.push(table);
        if (refuse?.table === table && refuse.request === nth()) return Promise.resolve({ data: null, error: { message: 'no' }, count: null }).then(ok, no);
        const left = (tables[table] ?? []).filter((r) => String(r[key]) > after).sort((a, b) => (String(a[key]) < String(b[key]) ? -1 : 1));
        return Promise.resolve({ data: short === table && nth() > 1 ? [] : left.slice(0, max), error: null, count: left.length }).then(ok, no);
      },
    };
    return q;
  },
};
{
  const Mod = require('node:module') as { _load: (r: string, ...rest: unknown[]) => unknown };
  const real = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === '@/lib/supabase/admin') return { createAdminClient: () => ADMIN };
    return real.call(this, request, ...rest);
  };
}
const n5 = (i: number) => String(i).padStart(5, '0');
const PHOTOS = Array.from({ length: 1001 }, (_, i) => ({ photo_id: `p${n5(i)}`, r2_object_key: `r2://setnayan-media/papic/event-${E}/seat-s/${n5(i)}.jpg` }));
const SHOTS = Array.from({ length: 1001 }, (_, i) => ({ capture_id: `c${n5(i)}`, guest_id: G, r2_object_key: `r2://setnayan-media/papic/guest-${G}/${n5(i)}.jpg` }));
let logged: string[] = [];
async function collect() {
  asked = [];
  logged = [];
  const { collectEventMediaRefs } = await import('./event-media-sweep');
  const { error } = console;
  console.error = (...a: unknown[]) => void logged.push(String(a[0]));
  try {
    return await collectEventMediaRefs(E);
  } finally {
    console.error = error;
  }
}

test('1,001 photos in one table are 1,001 files on the list', async () => {
  tables = { papic_photos: PHOTOS };
  const refs = await collect();
  assert.equal(refs?.length, 1001);
  assert.ok(refs?.some((r) => r.key.endsWith('/01000.jpg')), 'the last one is there');
  assert.equal(asked.filter((t) => t === 'papic_photos').length, 2);
  assert.equal(asked.filter((t) => t === 'papic_guest_captures').length, 1, 'an ordinary list is one request');
});

test('the guests’ own table is listed to the end the same way', async () => {
  tables = { papic_guest_captures: SHOTS };
  await collect();
  assert.equal(asked.filter((t) => t === 'papic_guest_captures').length, 2);
});

test('a list that is not whole is no list: any table, refused or short', async () => {
  tables = { papic_photos: PHOTOS, papic_guest_captures: SHOTS };
  for (const table of ['papic_photos', 'papic_guest_captures']) {
    for (const how of ['refused', 'short'] as const) {
      refuse = how === 'refused' ? { table, request: 2 } : null;
      short = how === 'short' ? table : null;
      assert.equal(await collect(), null, `${table} ${how}`);
      assert.ok(logged.some((l) => l.includes(`eventFiles.${table}`)), `${table}: the log does not name it`);
    }
  }
  short = null;
  for (const table of ['vendor_papic_captures', 'event_egift_methods', 'event_wish_items', 'event_gift_records', 'events']) {
    refuse = { table, request: 1 };
    assert.equal(await collect(), null, table);
  }
  refuse = null;
});

test('without the whole list nothing is removed: each of the three ways stops before its first write', () => {
  for (const [file, start] of [
    ['app/dashboard/[eventId]/delete-actions.ts', 'export async function deleteOwnEvent('],
    ['app/admin/event-deletions/actions.ts', 'export async function approveEventDeletion('],
    ['app/admin/events/actions.ts', 'await snapshotEventForAudit(admin, eventId)'],
  ] as const) {
    const whole = stripComments(readFileSync(join(process.cwd(), file), 'utf8'));
    const src = whole.slice(whole.indexOf(start));
    const listed = src.indexOf('await collectEventMediaRefs(');
    const stop = src.search(/if \(mediaRefs === null\) (?:return refuse\('delete_files_unread'\);|\{\s*(?:throw new Error\(|return \{\s*ok: false,))/);
    const writes = ['.insert(', '.update(', '.delete()'].map((w) => src.indexOf(w)).filter((i) => i >= 0);
    assert.ok(listed > 0 && stop > listed, `${file}: a list that is not whole does not stop it`);
    assert.ok(Math.min(...writes) > stop, `${file}: something is written before the list is known`);
  }
});
