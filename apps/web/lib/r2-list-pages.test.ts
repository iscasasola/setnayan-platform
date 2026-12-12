/**
 * GUARD — r2List PAGES, RESUMES, AND SAYS WHERE IT STOPPED (controller follow-up to #8846, 10 Dec 2026).
 *
 * The countdown sweep listed `events/` once up to 5,000 keys; past that, later event folders were never reached. The
 * page loop (`collectR2ListPages`, behind `r2List`) now takes `startAfter` and returns `lastKey`, so a caller with a
 * per-run cap resumes where it stopped:
 *   1 · continuation tokens are followed until the ceiling; `startAfter` rides the first page only;
 *   2 · at the ceiling, `lastKey` is the last key KEPT, so nothing dropped past the ceiling is skipped next run;
 *   3 · resuming after `lastKey` walks the whole bucket, piece by piece, every key once;
 *   4 · a listing that fills the ceiling exactly with nothing after it is not truncated (unchanged behaviour);
 *   5 · r2List itself hands `StartAfter` to R2 and returns `lastKey`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectR2ListPages, type R2ListPage } from './r2-list-pages';

/** A fake bucket in key order, answered like ListObjectsV2: `pageSize` keys a page, StartAfter on the first page. */
function fakeBucket(keys: string[], pageSize: number) {
  const sorted = [...keys].sort();
  const calls: { continuationToken: string | undefined; startAfter: string | undefined }[] = [];
  const fetchPage = async (q: { continuationToken: string | undefined; startAfter: string | undefined }): Promise<R2ListPage> => {
    calls.push(q);
    const from = q.continuationToken ? Number(q.continuationToken) : q.startAfter ? sorted.filter((k) => k <= q.startAfter!).length : 0;
    const slice = sorted.slice(from, from + pageSize);
    const next = from + pageSize < sorted.length ? String(from + pageSize) : undefined;
    return { objects: slice.map((key) => ({ key, size: 1, lastModified: null })), nextToken: next };
  };
  return { fetchPage, calls, sorted };
}

const KEYS = Array.from({ length: 23 }, (_, i) => `events/${String(i).padStart(3, '0')}/countdown-video/f.mp4`);

test('1 · tokens are followed to the ceiling; startAfter is sent on the first page only', async () => {
  const b = fakeBucket(KEYS, 5);
  const r = await collectR2ListPages(b.fetchPage, { ceiling: 12, startAfter: KEYS[2] });
  assert.equal(b.calls[0]?.startAfter, KEYS[2]);
  assert.ok(b.calls.slice(1).every((c) => c.startAfter === undefined && c.continuationToken !== undefined));
  assert.equal(r.objects[0]?.key, KEYS[3], 'the listing did not start after the key it was given');
  assert.equal(r.objects.length, 12);
  assert.equal(r.truncated, true);
});

test('2 · at the ceiling, lastKey is the last key kept (a key dropped past the ceiling is listed next run)', async () => {
  const b = fakeBucket(KEYS, 5);
  const r = await collectR2ListPages(b.fetchPage, { ceiling: 7 });
  assert.equal(r.objects.length, 7);
  assert.equal(r.lastKey, KEYS[6]);
  assert.equal(r.truncated, true);
});

test('3 · resuming after lastKey walks the whole bucket, every key exactly once', async () => {
  const b = fakeBucket(KEYS, 5);
  const seen: string[] = [];
  let after: string | null = null;
  for (let run = 0; run < 10; run += 1) {
    const r = await collectR2ListPages(b.fetchPage, { ceiling: 7, startAfter: after });
    seen.push(...r.objects.map((o) => o.key));
    after = r.truncated ? r.lastKey : null;
    if (!after) break;
  }
  assert.deepEqual(seen, b.sorted, 'a later folder was never reached, or a key was listed twice');
});

test('4 · filling the ceiling exactly with nothing after it is a complete listing, not a truncated one', async () => {
  const b = fakeBucket(KEYS.slice(0, 10), 5);
  const r = await collectR2ListPages(b.fetchPage, { ceiling: 10 });
  assert.equal(r.objects.length, 10);
  assert.equal(r.truncated, false);
  assert.equal(r.lastKey, KEYS[9]);
  const empty = await collectR2ListPages(fakeBucket([], 5).fetchPage, { ceiling: 10 });
  assert.deepEqual(empty, { objects: [], truncated: false, lastKey: null });
});

test('5 · r2List hands StartAfter to R2 and returns where it stopped', () => {
  const src = readFileSync(join(__dirname, 'r2.ts'), 'utf8');
  const fn = src.slice(src.indexOf('export async function r2List('), src.indexOf('export async function r2Delete('));
  assert.match(fn, /return collectR2ListPages\(/, 'r2List no longer pages through the tested loop');
  assert.match(fn, /StartAfter: startAfter,/, 'r2List does not hand the resume point to R2');
  assert.match(fn, /startAfter: args\.startAfter \?\? null/);
  assert.match(fn, /lastKey: string \| null;/);
});
