/**
 * A GUEST MAY HOLD TWO SELFIES — AN EARLY ONE AND AN EVENT-DAY ONE — AND BOTH GO TOGETHER.
 *
 * ⚖ Owner, 13 Dec 2026: *"Build the Update your selfie prompt."* A guest who registered a face-tagging selfie before
 * the event day may add a second on the day. Both are kept, photos are matched against both, and both are erased at
 * the same moment: Papic close (or sign-out), or the guest turning face tagging off.
 *
 * Run against the REAL replayed schema, with the REAL matcher read (`searchedEnrollments`, lib/face-match.ts) and the
 * REAL eraser (`eraseFaceTaggingSelfie`, lib/face-selfie-erase.ts) through the PostgREST-shaped adapter — so the
 * constraint, the column and the call shapes are Postgres's answer, not a restatement.
 *
 * Each case seeds its subject and asserts a NON-ZERO positive control first, so an empty table can never pass.
 */
import './supabase-over-pglite'; // the `server-only` shim the production modules need
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { createPgliteRestClient, type PgliteRestClient } from './pglite-postgrest';
import { planAutoTags } from '../../lib/face-match-core';

let replay: ReplayResult;
let db: PGlite;
let rest: PgliteRestClient;
let searchedEnrollments: typeof import('../../lib/face-match').searchedEnrollments;
let eraseFaceTaggingSelfie: typeof import('../../lib/face-selfie-erase').eraseFaceTaggingSelfie;

const F = { eventId: '', guestId: '', otherGuestId: '' };
// Refs outside the guest's own selfie folder: the eraser REFUSES to touch storage for them (no R2 in a test) but
// still deletes the rows — which is the part under test.
const EARLY_REF = 'r2://setnayan-media/legacy/early.jpg';
const DAY_REF = 'r2://setnayan-media/legacy/day.jpg';
const EARLY_VEC = [0.1, 0.2, 0.3];
const DAY_VEC = [0.9, 0.8, 0.7];

async function addGuest(first: string): Promise<string> {
  const g = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests
       (event_id, first_name, last_name, side, group_category, role, rsvp_status,
        meal_preference, invited_to_blocks, entry_source, photo_consent, face_tagging_wanted)
     VALUES ($1,$2,'Selfie','both','other','guest','attending','no_preference',
             ARRAY['ceremony','reception'],'host_seeded',true,true)
     RETURNING guest_id`,
    [F.eventId, first],
  );
  return g.rows[0]!.guest_id;
}

async function enrol(guestId: string, slot: string | null, ref: string, vec: number[]): Promise<void> {
  const cols = slot === null ? '' : ', slot';
  const vals = slot === null ? '' : `, '${slot}'`;
  await db.query(
    `INSERT INTO public.guest_face_enrollments
       (event_id, guest_id, asset_url, source, consent_at, face_vector, vector_model${cols})
     VALUES ($1,$2,$3,'guest_portal',NOW(),$4::jsonb,'faceapi-dlib@1'${vals})`,
    [F.eventId, guestId, ref, JSON.stringify(vec)],
  );
}

async function liveCount(guestId: string): Promise<number> {
  const r = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.guest_face_enrollments WHERE guest_id=$1 AND revoked_at IS NULL`,
    [guestId],
  );
  return r.rows[0]!.n;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  rest = await createPgliteRestClient(db);
  ({ searchedEnrollments } = await import('../../lib/face-match'));
  ({ eraseFaceTaggingSelfie } = await import('../../lib/face-selfie-erase'));

  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date)
     VALUES ('Two Selfies Test', 'birthday', DATE '2026-12-18') RETURNING event_id`,
  );
  F.eventId = e.rows[0]!.event_id;
  F.guestId = await addGuest('Two');
  F.otherGuestId = await addGuest('Other');
});

after(async () => {
  await db?.close();
});

test('ANCHOR — the replay built the schema, with the slot column and the per-slot index', async () => {
  assert.ok(replay.applied > 700, `only ${replay.applied} of ${replay.total} migrations applied`);
  const idx = await db.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes WHERE tablename='guest_face_enrollments' AND indexname LIKE 'guest_face_enrollments_one_%'`,
  );
  assert.deepEqual(idx.rows.map((r) => r.indexname), ['guest_face_enrollments_one_live_per_slot'], 'the old one-live-row index is still there, or the new one is missing');
});

test('an insert that does not name the slot (today’s code) is an early reference — backward compatible', async () => {
  await enrol(F.guestId, null, EARLY_REF, EARLY_VEC);
  const r = await db.query<{ slot: string }>(`SELECT slot FROM public.guest_face_enrollments WHERE guest_id=$1`, [F.guestId]);
  assert.deepEqual(r.rows.map((x) => x.slot), ['early']);
});

test('the constraint: one early PLUS one event-day live reference, never two in one slot, never an unknown slot', async () => {
  await enrol(F.guestId, 'event_day', DAY_REF, DAY_VEC);
  assert.equal(await liveCount(F.guestId), 2, 'POSITIVE CONTROL: the guest holds both references');

  await assert.rejects(enrol(F.guestId, 'early', EARLY_REF, EARLY_VEC), /duplicate key|unique/i, 'two live early selfies');
  await assert.rejects(enrol(F.guestId, 'event_day', DAY_REF, DAY_VEC), /duplicate key|unique/i, 'two live event-day selfies');
  await assert.rejects(enrol(F.guestId, 'sometime', DAY_REF, DAY_VEC), /check constraint|violates/i, 'an unknown slot');

  // A Retake retires the live row of ITS slot (as enrollGuestFace does) — the other slot is untouched.
  await db.query(
    `UPDATE public.guest_face_enrollments SET revoked_at=NOW() WHERE guest_id=$1 AND slot='event_day' AND revoked_at IS NULL`,
    [F.guestId],
  );
  await enrol(F.guestId, 'event_day', DAY_REF, DAY_VEC);
  const live = await db.query<{ slot: string }>(
    `SELECT slot FROM public.guest_face_enrollments WHERE guest_id=$1 AND revoked_at IS NULL ORDER BY slot`,
    [F.guestId],
  );
  assert.deepEqual(live.rows.map((x) => x.slot), ['early', 'event_day'], 'a Retake on the day cost the guest the early selfie');
  // The retired row no longer blocks anything and is out of the live set.
  await db.query(`DELETE FROM public.guest_face_enrollments WHERE guest_id=$1 AND revoked_at IS NOT NULL`, [F.guestId]);
});

test('the matcher reads BOTH references, and a match on either is ONE tag', async () => {
  await enrol(F.otherGuestId, null, EARLY_REF, [5, 5, 5]);
  const searched = await searchedEnrollments(rest as never, F.eventId);
  const mine = searched.filter((s) => s.guestId === F.guestId).map((s) => s.vector);
  assert.equal(mine.length, 2, 'the matcher searches only one of the guest’s two selfies');
  assert.deepEqual(
    mine.map((v) => JSON.stringify(v)).sort(),
    [JSON.stringify(EARLY_VEC), JSON.stringify(DAY_VEC)].sort(),
  );

  // A face that matches the EARLY selfie only, one that matches the DAY selfie only, and one photo with both faces.
  const byEarly = planAutoTags({ faceVectors: [EARLY_VEC], enrollments: searched });
  const byDay = planAutoTags({ faceVectors: [DAY_VEC], enrollments: searched });
  const both = planAutoTags({ faceVectors: [EARLY_VEC, DAY_VEC], enrollments: searched });
  assert.deepEqual(byEarly.autoTags.map((t) => t.guestId), [F.guestId], 'a match on the early selfie does not count');
  assert.deepEqual(byDay.autoTags.map((t) => t.guestId), [F.guestId], 'a match on the event-day selfie does not count');
  assert.equal(both.autoTags.filter((t) => t.guestId === F.guestId).length, 1, 'two references produced a double tag');
});

test('turning face tagging off retires BOTH references; the matcher then searches neither', async () => {
  assert.equal(await liveCount(F.guestId), 2, 'POSITIVE CONTROL');
  // The withdrawal's own statement shape (eraseGuestFaceData, app/[slug]/actions.ts): every live row of (event, guest).
  const { error } = await rest
    .from('guest_face_enrollments')
    .update({ revoked_at: new Date().toISOString(), face_vector: null, vector_model: null })
    .eq('event_id', F.eventId)
    .eq('guest_id', F.guestId)
    .is('revoked_at', null);
  assert.equal(error, null);
  assert.equal(await liveCount(F.guestId), 0, 'a selfie survived turning face tagging off');
  const searched = await searchedEnrollments(rest as never, F.eventId);
  assert.equal(searched.filter((s) => s.guestId === F.guestId).length, 0);
  assert.equal(searched.filter((s) => s.guestId === F.otherGuestId).length, 1, 'another guest’s selfie was touched');
});

test('Papic close (and sign-out) erases BOTH references at once, and only this guest’s', async () => {
  await enrol(F.guestId, 'early', EARLY_REF, EARLY_VEC);
  await enrol(F.guestId, 'event_day', DAY_REF, DAY_VEC);
  assert.equal(await liveCount(F.guestId), 2, 'POSITIVE CONTROL: two live references to erase');

  const out = await eraseFaceTaggingSelfie(rest as never, F.eventId, F.guestId);
  const left = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.guest_face_enrollments WHERE guest_id=$1`,
    [F.guestId],
  );
  assert.equal(left.rows[0]!.n, 0, 'a selfie row (live or retired) outlived the erase');
  assert.ok(out.enrollments >= 2, `the eraser reported ${out.enrollments} rows deleted`);
  assert.equal(await liveCount(F.otherGuestId), 1, 'another guest’s selfie was erased');
});
