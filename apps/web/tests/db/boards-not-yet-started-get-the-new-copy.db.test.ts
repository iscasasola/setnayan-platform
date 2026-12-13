/**
 * BOARDS FOR EVENTS THAT HAVE NOT STARTED GET THE NEW COPY. LIVE AND PAST
 * BOARDS DO NOT MOVE.
 *
 * Owner, 2026-12-05: the rewritten challenge copy must be "true and current
 * and live", so it cannot wait for boards built after the deploy. A board
 * mission COPIES its prompt at materialization, so the clip-length migration
 * refreshes the copies it may safely refresh, and none it may not.
 *
 * ── HOW THIS IS PROVEN ─────────────────────────────────────────────────────
 * A refresh is a one-time UPDATE over rows that exist BEFORE the migration
 * runs. So this file replays every migration EXCEPT that one, seeds boards in
 * each situation that matters, then applies the real migration file (not a
 * copy of its SQL) and reads every row back. Then it applies the file a
 * second time and proves nothing moves (the pipeline may re-apply).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

import { MIGRATIONS_DIR, createReplayedDb, versionOf } from './replay-migrations';
import { CHALLENGE_SEED_MIGRATION } from '../../lib/papic-challenge-sql';
import { CHALLENGE_POOL } from '../../lib/papic-challenge-pool';

const FILE = basename(CHALLENGE_SEED_MIGRATION);
const SQL = readFileSync(join(MIGRATIONS_DIR, FILE), 'utf8');

/** A library row the 2026-12-05 pass rewrote: the old copy named the ten seconds. */
const LIB = 308; // the-toast-you-did-not-give
const NEW_PROMPT = CHALLENGE_POOL.find((r) => r.libraryId === LIB)!.prompt;

let db: PGlite;
let OLD_PROMPT: string;
const id: Record<string, string> = {};

async function newEvent(name: string, dateSql: string, extra = ''): Promise<string> {
  const r = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date${extra ? ', papic_window_start' : ''})
     VALUES ($1, 'birthday', ${dateSql}${extra ? `, ${extra}` : ''}) RETURNING event_id`,
    [name],
  );
  return r.rows[0]!.event_id;
}

async function mission(eventId: string, source: string, prompt: string, libraryId: number | null): Promise<string> {
  const r = await db.query<{ mission_id: string }>(
    `INSERT INTO public.papic_missions
       (event_id, mission_type, source, prompt, library_id, capture_kind, approved, is_active)
     VALUES ($1, 'video_greeting', $2, $3, $4, 'clip', true, true) RETURNING mission_id`,
    [eventId, source, prompt, libraryId],
  );
  return r.rows[0]!.mission_id;
}

async function promptOf(missionId: string): Promise<string> {
  const r = await db.query<{ prompt: string }>(
    `SELECT prompt FROM public.papic_missions WHERE mission_id = $1`, [missionId]);
  return r.rows[0]!.prompt;
}

const TODAY = `(now() AT TIME ZONE 'Asia/Manila')::date`;

before(async () => {
  const mine = versionOf(FILE);
  const others = new Set(
    readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).map(versionOf).filter((v) => v !== mine),
  );
  db = (await createReplayedDb({ only: others })).db;

  const lib = await db.query<{ prompt: string }>(
    `SELECT prompt FROM public.papic_challenge_library WHERE library_id = $1`, [LIB]);
  OLD_PROMPT = lib.rows[0]!.prompt;
  assert.notEqual(OLD_PROMPT, NEW_PROMPT, 'the probe row must be one the rewrite changed');

  const future = await newEvent('Future party', `${TODAY} + 30`);
  id.futureSetnayan = await mission(future, 'setnayan', OLD_PROMPT, LIB);
  id.futureCouplePick = await mission(future, 'couple', OLD_PROMPT, LIB);
  // A couple may pick a library row once per event, so the edited pick sits on its own.
  const edited = await newEvent('Future party, couple edited a pick', `${TODAY} + 30`);
  id.futureCoupleEdited = await mission(edited, 'couple', `${OLD_PROMPT} For the birthday girl!`, LIB);
  id.futureCoupleOwn = await mission(future, 'couple', 'Our own challenge, typed by us.', null);

  const done = await newEvent('Future party, one already answered', `${TODAY} + 30`);
  id.futureCompleted = await mission(done, 'setnayan', OLD_PROMPT, LIB);
  const g = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category)
     VALUES ($1, 'Early', 'Bird', 'both', 'friends') RETURNING guest_id`, [done]);
  await db.query(
    `INSERT INTO public.papic_mission_completions (mission_id, event_id, guest_id) VALUES ($1, $2, $3)`,
    [id.futureCompleted, done, g.rows[0]!.guest_id]);

  const armed = await newEvent('Future party, challenge armed', `${TODAY} + 30`);
  id.futureArmed = await mission(armed, 'setnayan', OLD_PROMPT, LIB);
  await db.query(`UPDATE public.papic_missions SET armed_at = now() WHERE mission_id = $1`, [id.futureArmed]);

  const early = await newEvent('Future party, capture opened early', `${TODAY} + 30`, `now() - interval '1 hour'`);
  id.futureWindowOpen = await mission(early, 'setnayan', OLD_PROMPT, LIB);

  id.today = await mission(await newEvent('Party today', TODAY), 'setnayan', OLD_PROMPT, LIB);
  id.past = await mission(await newEvent('Party last month', `${TODAY} - 30`), 'setnayan', OLD_PROMPT, LIB);
  id.noDate = await mission(await newEvent('Party, date undecided', 'NULL'), 'setnayan', OLD_PROMPT, LIB);
  id.noDateWindowOpen = await mission(
    await newEvent('Undated party, capture opened', 'NULL', `now() - interval '1 hour'`), 'setnayan', OLD_PROMPT, LIB);

  await db.exec(SQL);
});

after(async () => {
  await db?.close();
});

test('a future event: its Setnayan fill and an unedited couple pick get the new copy', async () => {
  assert.equal(await promptOf(id.futureSetnayan!), NEW_PROMPT);
  assert.equal(await promptOf(id.futureCouplePick!), NEW_PROMPT,
    'an unedited couple pick IS the library copy and refreshes with it');
});

test('a couple-written prompt is never touched, edited or typed from scratch', async () => {
  assert.equal(await promptOf(id.futureCoupleEdited!), `${OLD_PROMPT} For the birthday girl!`);
  assert.equal(await promptOf(id.futureCoupleOwn!), 'Our own challenge, typed by us.');
});

test('a mission a guest already completed keeps the words they answered', async () => {
  assert.equal(await promptOf(id.futureCompleted!), OLD_PROMPT);
});

test('an armed challenge, or an event whose capture opened early, does not move', async () => {
  assert.equal(await promptOf(id.futureArmed!), OLD_PROMPT);
  assert.equal(await promptOf(id.futureWindowOpen!), OLD_PROMPT);
});

test('an undated event has not happened yet, so it gets the new copy, unless its capture opened', async () => {
  assert.equal(await promptOf(id.noDate!), NEW_PROMPT);
  assert.equal(await promptOf(id.noDateWindowOpen!), OLD_PROMPT, 'an open capture window means it is live');
});

test('a live (today) or past event does not move', async () => {
  assert.equal(await promptOf(id.today!), OLD_PROMPT, 'nothing changes under a guest mid-event');
  assert.equal(await promptOf(id.past!), OLD_PROMPT, 'a finished event keeps its words');
});

test('re-applying the migration changes nothing', async () => {
  const snap = async () =>
    (await db.query<{ mission_id: string; prompt: string }>(
      `SELECT mission_id, prompt FROM public.papic_missions ORDER BY mission_id`)).rows;
  const before1 = await snap();
  await db.exec(SQL);
  assert.deepEqual(await snap(), before1);
});
