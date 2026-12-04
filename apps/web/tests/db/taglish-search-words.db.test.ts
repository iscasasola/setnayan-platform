/**
 * GUARD — the Taglish search words (owner 3 Dec 2026, "add the Taglish search words").
 *
 * Migration `taglish_search_words` proposes everyday Filipino and Taglish words ("bulaklak" → Florist) for
 * Admin › Categories › words waiting. These checks hold it:
 *
 *   1. every service a word names is a LIVE service — the migration JOINs on it, so a typo would vanish
 *      silently; here it fails by name
 *   2. every word landed (its phrase has a row)
 *   3. nothing was served without a person: every proposed word is unreviewed, so it answers nobody until
 *      an admin presses Approve ("collect first, then recommend", owner 2026-08-28)
 *   4. a re-run changes nothing (idempotent), and an existing word is never moved
 *
 * The word list is read from the migration itself, never re-typed here.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

const MIG_DIR = resolve(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations');
const MIG_FILE = readdirSync(MIG_DIR).find((f) => /_taglish_search_words\.sql$/.test(f));
const MIG = MIG_FILE ? readFileSync(join(MIG_DIR, MIG_FILE), 'utf8') : '';
const WORDS = [...MIG.matchAll(/^\s*\('([^']+)',\s*'([a-z0-9_]+)'\)/gm)].map((m) => ({ phrase: m[1]!, svc: m[2]! }));

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

test('the migration exists and its word list was read (never vacuous)', () => {
  assert.ok(MIG_FILE, 'the taglish_search_words migration is gone');
  assert.ok(WORDS.length >= 50, `only ${WORDS.length} words read from the migration — the parser lost them`);
  assert.equal(new Set(WORDS.map((w) => w.phrase)).size, WORDS.length, 'a word is listed twice');
  for (const w of WORDS) assert.equal(w.phrase, w.phrase.trim().toLowerCase().replace(/\s+/g, ' '), `"${w.phrase}" is not normalised`);
});

test('1 · every service a word names is live — a typo fails here instead of vanishing', async () => {
  const r = await db.query<{ canonical_service: string }>(
    `SELECT canonical_service FROM public.canonical_service_taxonomy WHERE merged_into IS NULL`,
  );
  const live = new Set(r.rows.map((x) => x.canonical_service));
  const dead = WORDS.filter((w) => !live.has(w.svc)).map((w) => `${w.phrase} → ${w.svc}`);
  assert.deepEqual(dead, [], 'these words name a service that is missing or merged away');
});

test('2 · 3 · every word landed, and none answers anybody until an admin approves it', async () => {
  const r = await db.query<{ phrase: string; canonical_service: string; source: string; reviewed_at: string | null }>(
    `SELECT phrase, canonical_service, source, reviewed_at FROM public.canonical_service_aliases WHERE phrase = ANY($1)`,
    [WORDS.map((w) => w.phrase)],
  );
  const got = new Map(r.rows.map((x) => [x.phrase, x]));
  const missing = WORDS.filter((w) => !got.has(w.phrase)).map((w) => w.phrase);
  assert.deepEqual(missing, [], 'these words never landed');
  const ours = r.rows.filter((x) => x.source === 'proposed');
  assert.ok(ours.length > 0, 'no word landed as proposed');
  const served = ours.filter((x) => x.reviewed_at !== null).map((x) => x.phrase);
  assert.deepEqual(served, [], 'a proposed word was marked reviewed without a person');
});

test('4 · a re-run changes nothing, and an existing word is never moved', async () => {
  const before = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.canonical_service_aliases`);
  // An existing (approved) word pointing elsewhere must keep its answer.
  await db.query(`UPDATE public.canonical_service_aliases SET canonical_service = 'decorator_general' WHERE phrase = 'bulaklak'`);
  const sql = MIG.replace(/--[^\n]*/g, '');
  await db.exec(sql);
  const after = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.canonical_service_aliases`);
  assert.equal(after.rows[0]!.n, before.rows[0]!.n, 'a re-run added rows');
  const kept = await db.query<{ canonical_service: string }>(
    `SELECT canonical_service FROM public.canonical_service_aliases WHERE phrase = 'bulaklak'`,
  );
  assert.equal(kept.rows[0]!.canonical_service, 'decorator_general', 'a re-run moved an existing word');
});
