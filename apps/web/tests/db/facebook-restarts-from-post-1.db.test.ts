/**
 * 🔁 FACEBOOK RESTARTS FROM POST 1 ON 1 DEC, EVERY PLANNED POST CARRYING ITS PHOTOS (owner, 29 Nov 2026: everything
 * that went out on Facebook that day was deleted there; restart from the first post with the planned carousels.
 * Migrations 20271368532360_facebook_restart_1_dec + 20271369013241_social_library_photos_from_27_nov).
 *
 * The test rebuilds the prod queue of 29 Nov ~20:00 Manila (controller, read-only) on the replayed schema: library v2
 * unfiltered, then Plan it published at 29 Nov 12:00, Live it failed at 16:00, Comment Bait on Facebook's schedule
 * at 18:00 (all three deleted on Facebook by the owner), the "First public post" announcement at 30 Nov 14:00, the
 * journal article published at 29 Nov 14:00, and one site auto-post sitting on 3 Dec 14:00. With now() fixed at
 * 30 Nov 10:00 Manila it runs the restart, then the photos, and proves:
 *
 *   1 · the opening series sits at 08:00 on 1–5 Dec in order 1→5, the four planned 08:00 posts of 2–5 Dec at 14:00
 *       the same day, the three evening posts at 14:00 on 6, 7, 8 Dec, the announcement at 1 Dec 14:00;
 *   2 · every reset row is 'scheduled' with no Facebook id and the withdrawn Facebook leg (withdrawFromFacebook's);
 *       the 30 Nov greeting is pulled; the auto-post on 3 Dec 14:00 gave way (unslotted, for the flush);
 *   3 · every other row keeps its time; in 1–8 Dec no two posts share an instant and every post is on a governor slot;
 *   4 · photos: post 1 9 (LIBRARY_EXTRA_POSTS' URLs), Plan it 8, Live it / Keep it / One event 7 each;
 *   5 · running both migrations a second time changes nothing (every social_posts row identical);
 *   6 · run at 1 Dec 08:00 Manila (the restart day has begun) the restart changes nothing.
 *
 * Sabotage (measured): dropping the "went to Facebook on 29 Nov" arm of the reset leaves Plan it, Live it and Comment
 * Bait where Facebook left them (1–4 red); dropping the final-state skip in step 3 rewrites updated_at on the second
 * run (5 red); running the photos before the restart leaves the opening posts photo-less (4 and 5 red).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { slotAt } from '../../lib/social/governor';
import { LIBRARY_EXTRA_POSTS, extraPostImageUrls, librarySourceRef } from '../../lib/social/library-import';

let replay: ReplayResult;
let db: PGlite;

const MIG = join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations');
const v2Sql = readFileSync(join(MIG, '20271366752632_social_library_v2.sql'), 'utf8');
const restartSql = readFileSync(join(MIG, '20271368532360_facebook_restart_1_dec.sql'), 'utf8');
const photosSql = readFileSync(join(MIG, '20271369013241_social_library_photos_from_27_nov.sql'), 'utf8');
const V2_PAST_FILTER = '\nWHERE v.scheduled_for > now();';
const IMAGES_BASE = 'https://pub-37d64fe618584c2981a88610a55dd439.r2.dev/social/library';

const POST_1 = librarySourceRef('2026-11-27', 'morning');
const PLAN_IT = 'lib-3ef2ffc3a7977c677cad609d';
const LIVE_IT = 'lib-11d11152b1d14c6ea5d25301';
const KEEP_IT = 'lib-f0105f5549937808e4b4e2ff';
const EVERYONE = 'lib-3f5be9615f423f4522fdbf41';
const COMMENT_BAIT = 'lib-60ee51dd8318fa11af6a2e24';
const FIVE_WORDS = 'lib-a89200ad9943ad2444ffe9d5';
const BER_MONTHS = 'lib-d565b20f2a66325603bd40f0';
const BONIFACIO = 'lib-6f5f77a49be95ba0556c4677';
const FIRST_POST_REF = 'dfeb3c42-5d8d-4694-974e-4ddae83a68a4';
const BRIDAL_CAR_REF = 'journal:bridal-car-and-motorcade-wedding';
const AUTO_POST_REF = 'test-badge:3-dec';

/** The final schedule the owner was promised (Manila). */
const PLAN: ReadonlyArray<[string, string, string]> = [
  [POST_1, '2026-12-01 08:00', 'morning'],
  [FIRST_POST_REF, '2026-12-01 14:00', 'afternoon'],
  [PLAN_IT, '2026-12-02 08:00', 'morning'],
  [LIVE_IT, '2026-12-03 08:00', 'morning'],
  [KEEP_IT, '2026-12-04 08:00', 'morning'],
  [EVERYONE, '2026-12-05 08:00', 'morning'],
  [librarySourceRef('2026-12-02', 'morning'), '2026-12-02 14:00', 'afternoon'],
  [librarySourceRef('2026-12-03', 'morning'), '2026-12-03 14:00', 'afternoon'],
  [librarySourceRef('2026-12-04', 'morning'), '2026-12-04 14:00', 'afternoon'],
  [librarySourceRef('2026-12-05', 'morning'), '2026-12-05 14:00', 'afternoon'],
  [COMMENT_BAIT, '2026-12-06 14:00', 'afternoon'],
  [FIVE_WORDS, '2026-12-07 14:00', 'afternoon'],
  [BER_MONTHS, '2026-12-08 14:00', 'afternoon'],
];
const iso = (manila: string) => new Date(`${manila.replace(' ', 'T')}:00+08:00`).toISOString();

/** Run `sql` with now() reading `at`, then restore the real clock (as the 29 Nov catch-up test does). */
async function atInstant(at: string, sql: string): Promise<void> {
  await db.exec(`
    CREATE OR REPLACE FUNCTION public.now() RETURNS timestamptz LANGUAGE sql STABLE AS $f$ SELECT '${at}'::timestamptz $f$;
    SET search_path = public, pg_catalog;
  `);
  try {
    await db.exec(sql);
  } finally {
    await db.exec(`RESET search_path; DROP FUNCTION IF EXISTS public.now();`);
  }
}

type Row = {
  post_id: string;
  source_type: string;
  source_ref: string;
  title: string;
  status: string;
  scheduled_for: string | null;
  slot: string | null;
  facebook_post_id: string | null;
  media_url: string | null;
  media_urls: string[] | null;
  platform_results: Record<string, any>;
};
async function all(): Promise<Row[]> {
  return (
    await db.query<Row>(
      `SELECT post_id::text, source_type, source_ref, title, status, scheduled_for, slot, facebook_post_id, media_url, media_urls, platform_results
         FROM public.social_posts ORDER BY post_id`,
    )
  ).rows.map((r) => ({ ...r, scheduled_for: r.scheduled_for ? new Date(r.scheduled_for).toISOString() : null }));
}
const byRef = (rows: Row[], ref: string) => {
  const hit = rows.filter((r) => r.source_ref === ref);
  assert.equal(hit.length, 1, `exactly one row for ${ref}`);
  return hit[0]!;
};
async function snapshot(): Promise<string> {
  return (await db.query<{ j: string }>(`SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.post_id)::text, '[]') AS j FROM public.social_posts p`)).rows[0]!.j;
}

/** The prod queue of 29 Nov ~20:00 Manila, on a clean unfiltered v2 run. */
async function seedProd(): Promise<void> {
  await db.exec(`DELETE FROM public.social_posts`);
  await db.exec(v2Sql.replace(V2_PAST_FILTER, ';'));
  // The 29 Nov catch-up's placements, and what Facebook did with them (all deleted there since).
  await db.query(
    `UPDATE public.social_posts SET status = 'published', scheduled_for = '2026-11-29 12:00+08', facebook_post_id = '1_plan',
            platform_results = '{"facebook":{"status":"published","external_id":"1_plan","posted_at":"2026-11-29T04:00:00.000Z","error":null}}'
      WHERE source_ref = $1`,
    [PLAN_IT],
  );
  await db.query(
    `UPDATE public.social_posts SET status = 'failed', scheduled_for = '2026-11-29 16:00+08',
            platform_results = '{"facebook":{"status":"failed","external_id":null,"posted_at":null,"error":"x","schedule_attempts":3}}'
      WHERE source_ref = $1`,
    [LIVE_IT],
  );
  await db.query(
    `UPDATE public.social_posts SET status = 'scheduled_on_fb', scheduled_for = '2026-11-29 18:00+08', facebook_post_id = '1_bait',
            platform_results = '{"facebook":{"status":"scheduled_on_fb","external_id":"1_bait"}}'
      WHERE source_ref = $1`,
    [COMMENT_BAIT],
  );
  await db.query(
    `INSERT INTO public.social_posts (source_type, source_ref, title, body, scheduled_for, slot, status)
     VALUES ('announcement', $1, 'First public post', 'Hello from Setnayan.', '2026-11-30 14:00+08', 'afternoon', 'scheduled'),
            ('announcement', $2, 'Articles · The bridal car and motorcade', 'Read it.', '2026-11-29 14:00+08', 'afternoon', 'published'),
            ('supplier_badge', $3, 'Badge', 'A badge.', '2026-12-03 14:00+08', 'afternoon', 'scheduled')`,
    [FIRST_POST_REF, BRIDAL_CAR_REF, AUTO_POST_REF],
  );
}

let before1: Row[];
let after1: Row[];

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  await seedProd();
  before1 = await all();
  await atInstant('2026-11-30 10:00:00+08', restartSql);
  await db.exec(photosSql);
  after1 = await all();
});

after(async () => {
  await db?.close();
});

test('replay applies every migration', () => {
  assert.equal(replay.applied, replay.total);
});

test('1 · the opening series at 08:00 on 1–5 Dec, the moved posts at 14:00, the announcement at 1 Dec 14:00', () => {
  for (const [ref, at, slot] of PLAN) {
    const r = byRef(after1, ref);
    assert.equal(r.scheduled_for, iso(at), `${ref} (${r.title}) at ${at}`);
    assert.equal(r.slot, slot, `${ref} slot`);
    assert.equal(r.status, 'scheduled', `${ref} status`);
  }
  const p1 = byRef(after1, POST_1);
  assert.equal(p1.source_type, 'library');
  assert.equal(p1.title, 'Introduce Setnayan · Introducing Setnayan');
});

test('2 · reset rows carry the withdrawn Facebook leg; the 30 Nov greeting is pulled; the 3 Dec auto-post gave way', () => {
  for (const ref of [PLAN_IT, LIVE_IT, COMMENT_BAIT]) {
    const r = byRef(after1, ref);
    assert.equal(r.facebook_post_id, null, ref);
    assert.equal(r.platform_results.facebook?.status, 'withdrawn', ref);
    assert.equal(typeof r.platform_results.facebook?.withdrawn_at, 'string', ref);
    assert.equal(r.platform_results.facebook?.external_id, undefined, `${ref}: the published leg is gone`);
  }
  assert.equal(byRef(after1, BONIFACIO).status, 'pulled');
  const auto = byRef(after1, AUTO_POST_REF);
  assert.equal(auto.status, 'scheduled');
  assert.equal(auto.scheduled_for, null, 'the auto-post is unslotted; the flush gives it the next free 14:00');
  assert.equal(byRef(after1, BRIDAL_CAR_REF).status, 'published', 'the journal post is not part of the restart');
});

test('3 · everything else keeps its time; 1–8 Dec is one post per instant, every one on a governor slot', () => {
  const moved = new Set([...PLAN.map(([ref]) => ref), BONIFACIO, AUTO_POST_REF]);
  const was = new Map(before1.map((r) => [r.post_id, r]));
  for (const r of after1) {
    if (moved.has(r.source_ref)) continue;
    const b = was.get(r.post_id);
    assert.ok(b, `${r.source_ref} is new`);
    assert.equal(r.scheduled_for, b.scheduled_for, `${r.source_ref} (${r.title}) moved`);
    assert.equal(r.status, b.status, `${r.source_ref} status changed`);
  }
  const live = after1.filter(
    (r) =>
      r.scheduled_for &&
      r.scheduled_for >= iso('2026-12-01 00:00') &&
      r.scheduled_for < iso('2026-12-09 00:00') &&
      ['scheduled', 'scheduled_on_fb', 'publishing', 'published'].includes(r.status),
  );
  const instants = live.map((r) => r.scheduled_for!);
  assert.equal(new Set(instants).size, instants.length, 'two posts share an instant');
  for (const r of live) {
    assert.ok(slotAt(new Date(r.scheduled_for!), r.slot === 'holiday'), `${r.title} at ${r.scheduled_for} is not a slot`);
  }
  assert.equal(live.length, 8 * 3 + 1, '1–8 Dec: three posts a day, plus the 8 Dec holiday greeting');
});

test('4 · photos: post 1 has 9, Plan it 8, Live it / Keep it / One event 7 each', () => {
  const p1 = byRef(after1, POST_1);
  const want = extraPostImageUrls(LIBRARY_EXTRA_POSTS[0]!, IMAGES_BASE);
  assert.deepEqual(p1.media_urls, want);
  assert.equal(p1.media_url, want[0]);
  for (const [ref, n] of [[PLAN_IT, 8], [LIVE_IT, 7], [KEEP_IT, 7], [EVERYONE, 7]] as const) {
    const r = byRef(after1, ref);
    assert.equal(r.media_urls?.length, n, `${r.title}: ${n} photos`);
    assert.equal(r.media_url, r.media_urls![0]);
  }
  assert.match(byRef(after1, COMMENT_BAIT).media_url ?? '', /2026-11-28-most-unusual-request\/card\.jpg$/);
});

test('5 · running both migrations a second time changes nothing', async () => {
  const first = await snapshot();
  await atInstant('2026-11-30 11:00:00+08', restartSql);
  await db.exec(photosSql);
  assert.equal(await snapshot(), first);
});

test('6 · once 1 Dec 07:50 Manila has passed, the restart changes nothing', async () => {
  await seedProd();
  const seeded = await snapshot();
  await atInstant('2026-12-01 08:00:00+08', restartSql);
  assert.equal(await snapshot(), seeded);
});
