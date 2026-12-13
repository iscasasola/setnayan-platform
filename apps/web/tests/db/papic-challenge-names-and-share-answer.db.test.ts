/**
 * 🏷 A CHALLENGE'S NAME AND LENGTH · 🔒 A GUEST'S SHARE ANSWER — executed against real Postgres
 * (migrations 20271380142805 and 20271380389594, owner 5 Dec 2026).
 *
 * What this proves, by use:
 *   1 · the couple's title is 1–30 characters; a clip length is 5 or 10 and only on a clip;
 *   2 · the guest board (`papic_guest_missions` v7) reads the row's own title / length, else the library's;
 *   3 · the § 2.2 drinking-dare guard reads the TITLE too (SABOTAGE: the same row with a clean title goes in);
 *   4 · the share answer: same answer twice writes one row; off then on writes two; off takes down only THIS guest's
 *       featured shots and on features none of the earlier ones; a removed guest answers nothing; a bad `via` is refused;
 *   5 · the record is append-only — an answer cannot be rewritten, only the account stamp may go (ON DELETE SET NULL,
 *       and the erasure path's in-place null) — and neither API role can touch the table or the writer.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const DAY = 86_400_000;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});

after(async () => {
  await db?.close();
});

async function seed(tag: string): Promise<{ eventId: string; guestId: string }> {
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date) VALUES ($1, 'birthday', $2::date) RETURNING event_id`,
    [`Names ${tag}`, new Date(Date.now() + 30 * DAY).toISOString().slice(0, 10)],
  );
  const eventId = ev.rows[0]!.event_id;
  const g = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1,'Share','Guest','both','friends') RETURNING guest_id`,
    [eventId],
  );
  return { eventId, guestId: g.rows[0]!.guest_id };
}

async function guestAt(eventId: string): Promise<string> {
  const g = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1,'Other','Guest','both','friends') RETURNING guest_id`,
    [eventId],
  );
  return g.rows[0]!.guest_id;
}

async function mission(eventId: string, fields: Record<string, unknown>): Promise<string> {
  const cols = ['event_id', 'mission_type', 'source', ...Object.keys(fields)];
  const vals = [eventId, 'prompt', 'couple', ...Object.values(fields)];
  const r = await db.query<{ mission_id: string }>(
    `INSERT INTO public.papic_missions (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING mission_id`,
    vals,
  );
  return r.rows[0]!.mission_id;
}

async function setShare(guestId: string, share: boolean, via = 'ask', user: string | null = null) {
  const r = await db.query<{ r: { status: string; share?: boolean; taken_down?: number } }>(
    `SELECT public.papic_set_guest_share_choice($1::uuid, $2, $3, $4::uuid) AS r`,
    [guestId, share, via, user],
  );
  return r.rows[0]!.r;
}

async function answers(guestId: string): Promise<Array<{ share_publicly: boolean; taken_down: number }>> {
  const r = await db.query<{ share_publicly: boolean; taken_down: number }>(
    `SELECT share_publicly, taken_down FROM public.papic_guest_share_choices WHERE guest_id = $1 ORDER BY answered_at`,
    [guestId],
  );
  return r.rows;
}

async function capture(eventId: string, guestId: string, key: string, featured: boolean): Promise<string> {
  const r = await db.query<{ capture_id: string }>(
    `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, consent_to_public)
     VALUES ($1, $2, $3, $4) RETURNING capture_id`,
    [eventId, guestId, key, featured],
  );
  return r.rows[0]!.capture_id;
}

async function featured(captureId: string): Promise<boolean> {
  const r = await db.query<{ consent_to_public: boolean }>(
    `SELECT consent_to_public FROM public.papic_guest_captures WHERE capture_id = $1`,
    [captureId],
  );
  return r.rows[0]!.consent_to_public;
}

// ── 1 · the couple's title and clip length ───────────────────────────────────

test('1 · a title is 1–30 characters; a clip length is 5 or 10, and only on a clip', async () => {
  const f = await seed('checks');
  await mission(f.eventId, { prompt: 'The first dance, close up.', title: 'First dance', capture_kind: 'photo' });
  await mission(f.eventId, { prompt: 'A wish for them.', title: 'One wish', capture_kind: 'clip', clip_seconds: 5 });
  await assert.rejects(() => mission(f.eventId, { prompt: 'Too long.', title: 'x'.repeat(31) }), /check/i);
  await assert.rejects(() => mission(f.eventId, { prompt: 'Blank.', title: '   ' }), /check/i);
  await assert.rejects(
    () => mission(f.eventId, { prompt: 'Odd length.', capture_kind: 'clip', clip_seconds: 7 }),
    /check/i,
  );
  await assert.rejects(
    () => mission(f.eventId, { prompt: 'A photo with a length.', capture_kind: 'photo', clip_seconds: 5 }),
    /check/i,
  );
});

// ── 2 · the guest board reads own, else library ──────────────────────────────

test("2 · the guest board reads the row's own title and length, else the library's", async () => {
  const f = await seed('coalesce');
  await db.query(
    `INSERT INTO public.papic_challenge_library (library_id, slug, category, title, prompt, capture_kind, mission_type, clip_seconds)
     VALUES (9871, 'names-probe', 'selfie', 'Library name', 'A library clip.', 'clip', 'prompt', 5),
            (9872, 'names-probe-own', 'selfie', 'Other library name', 'Another library clip.', 'clip', 'prompt', 5)`,
  );
  const lib = await mission(f.eventId, { prompt: 'A library clip.', capture_kind: 'clip', library_id: 9871 });
  const own = await mission(f.eventId, { prompt: 'Own clip.', capture_kind: 'clip', title: 'Own name', clip_seconds: 10, library_id: 9872 });
  const r = await db.query<{ mission_id: string; title: string | null; clip_seconds: number | null }>(
    `SELECT mission_id, title, clip_seconds FROM public.papic_guest_missions($1::uuid)`,
    [f.guestId],
  );
  const byId = new Map(r.rows.map((x) => [x.mission_id, x]));
  assert.deepEqual({ ...byId.get(lib) }, { mission_id: lib, title: 'Library name', clip_seconds: 5 });
  assert.deepEqual({ ...byId.get(own) }, { mission_id: own, title: 'Own name', clip_seconds: 10 });
});

// ── 3 · the drinking-dare guard reads the title ──────────────────────────────

test('3 · a drinking dare in the TITLE is refused like one in the prompt', async () => {
  const f = await seed('guard');
  await assert.rejects(
    () => mission(f.eventId, { prompt: 'Raise a glass to them.', title: 'Tequila round' }),
    /drinking dares/,
  );
  // SABOTAGE: the same row with a clean title goes in — the refusal was the title's.
  const ok = await mission(f.eventId, { prompt: 'Raise a glass to them.', title: 'A toast' });
  // …and an EDIT of the title is held too.
  await assert.rejects(
    () => db.query(`UPDATE public.papic_missions SET title = 'Chug it' WHERE mission_id = $1`, [ok]),
    /drinking dares/,
  );
});

// ── 4 · the share answer ────────────────────────────────────────────────────

test('4 · asked once: one row per change; off takes down only this guest; on features nothing earlier', async () => {
  const f = await seed('share');
  const other = await guestAt(f.eventId);
  const mine = await capture(f.eventId, f.guestId, 'k-mine', true);
  const theirs = await capture(f.eventId, other, 'k-theirs', true);

  assert.equal((await setShare(f.guestId, true)).status, 'ok');
  assert.equal((await setShare(f.guestId, true, 'settings')).status, 'ok');
  assert.equal((await answers(f.guestId)).length, 1, 'the same answer twice wrote two rows');

  const off = await setShare(f.guestId, false, 'settings');
  assert.equal(off.taken_down, 1);
  assert.equal(await featured(mine), false, 'turning it off left a featured shot up');
  assert.equal(await featured(theirs), true, "turning it off took down ANOTHER guest's shot");

  await setShare(f.guestId, true, 'settings');
  assert.equal(await featured(mine), false, 'turning it on featured an earlier shot');
  assert.deepEqual(
    (await answers(f.guestId)).map((a) => [a.share_publicly, a.taken_down]),
    [[true, 0], [false, 1], [true, 0]],
  );

  assert.equal((await setShare(f.guestId, true, 'sideways')).status, 'bad_request');
  await db.query(`UPDATE public.guests SET deleted_at = now() WHERE guest_id = $1`, [other]);
  assert.equal((await setShare(other, false)).status, 'not_found', 'a removed guest answered');
});

// ── 5 · append-only, and closed to the API roles ────────────────────────────

test('5 · an answer cannot be rewritten; only the account stamp may go; no API role reaches it', async () => {
  const f = await seed('append');
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('share-append@audit.test', jsonb_build_object('account_type','customer')) RETURNING id`,
  );
  const uid = u.rows[0]!.id;
  await setShare(f.guestId, true, 'ask', uid);

  await assert.rejects(
    () => db.query(`UPDATE public.papic_guest_share_choices SET share_publicly = false WHERE guest_id = $1`, [f.guestId]),
    /A share answer is a record/,
  );
  // The erasure path nulls the stamp in place, and a hard delete fires ON DELETE SET NULL — both allowed.
  await db.query(`UPDATE public.papic_guest_share_choices SET answered_by_user_id = NULL WHERE guest_id = $1`, [f.guestId]);
  await assert.rejects(
    () => db.query(`UPDATE public.papic_guest_share_choices SET answered_by_user_id = $2 WHERE guest_id = $1`, [f.guestId, uid]),
    /A share answer is a record/,
    'a stamp can be put back — or swapped for another account',
  );
  // A hard delete of an account still linked on another answer: ON DELETE SET NULL fires through the trigger.
  const g2 = await guestAt(f.eventId);
  await setShare(g2, true, 'ask', uid);
  await db.query(`DELETE FROM auth.users WHERE id = $1`, [uid]);
  const r = await db.query<{ answered_by_user_id: string | null; share_publicly: boolean }>(
    `SELECT answered_by_user_id, share_publicly FROM public.papic_guest_share_choices WHERE guest_id = $1`,
    [f.guestId],
  );
  assert.equal(r.rows.length, 1, 'deleting the account deleted the consent record');
  assert.equal(r.rows[0]!.answered_by_user_id, null);
  assert.equal(r.rows[0]!.share_publicly, true);
  const r2 = await db.query<{ answered_by_user_id: string | null }>(
    `SELECT answered_by_user_id FROM public.papic_guest_share_choices WHERE guest_id = $1`,
    [g2],
  );
  assert.deepEqual(r2.rows.map((x) => x.answered_by_user_id), [null], 'ON DELETE SET NULL did not land (or deleted the record)');

  for (const role of ['anon', 'authenticated']) {
    const t = await db.query<{ ok: boolean }>(`SELECT has_table_privilege($1, 'public.papic_guest_share_choices', 'SELECT') AS ok`, [role]);
    assert.equal(t.rows[0]!.ok, false, `${role} can read the consent records`);
    const fnc = await db.query<{ ok: boolean }>(
      `SELECT has_function_privilege($1, 'public.papic_set_guest_share_choice(uuid, boolean, text, uuid)', 'EXECUTE') AS ok`,
      [role],
    );
    assert.equal(fnc.rows[0]!.ok, false, `${role} can write a share answer`);
  }
});
