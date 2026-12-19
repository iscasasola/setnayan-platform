/**
 * 📅 EVERY PHOTO CARRIES THE DATE IT WAS TAKEN (owner 13 Dec 2026: *"Can we still detect the dates, so they are albumed
 * together?"*). Migration 20271387412785_taken_at_dates_every_photo.sql.
 *
 * Held here, on the real writers (no writer function changed):
 *   · a camera's shot is dated by its shutter — the trigger copies `captured_at`, source 'shutter';
 *   · a shot with no believable shutter is dated by the upload minute (the trigger still fills it — never NULL);
 *   · the service role (`recordSeatCapture`, after the record) can re-date a hand-added file: 'exif' · 'file_modified' ·
 *     'uploaded', and nothing else — the CHECK refuses any other word;
 *   · nobody signed in can write it (no column privilege for `authenticated` or `anon`);
 *   · all three album tables carry the trigger.
 *
 * Run: cd apps/web && npx tsx --test tests/db/every-photo-carries-its-taken-date.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let n = 0;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, T>>(sql, params);
  return Object.values(r.rows[0] ?? {})[0] as T;
}

async function seedEvent() {
  n += 1;
  const eventId = await one<string>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
    [`taken-at test ${n}`],
  );
  await db.query(
    `INSERT INTO public.papic_event_point_grants (event_id, points, source, note) VALUES ($1, 5000, 'admin', 'taken-at test')`,
    [eventId],
  );
  return eventId;
}

async function seedSeat(eventId: string) {
  n += 1;
  const userId = await one<string>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id`, [`taken-at-seat-${n}@test.local`]);
  const seatId = await one<string>(
    `INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, claimer_user_id, claimed_at)
     VALUES ($1, $2, 'PAPIC_SEATS', $3, $4, NOW()) RETURNING seat_id`,
    [eventId, n, `taken-at-tok-${n}`, userId],
  );
  return { seatId, userId };
}

async function seatCapture(seat: { seatId: string; userId: string }, eventId: string, claimed: string | null) {
  return one<{ status: string; photo_id?: string }>(
    `SELECT public.papic_record_seat_capture($1, $2, $3, $4, 'photo', NULL, 0, NULL, NULL, NULL, NULL, $5::timestamptz)`,
    [seat.seatId, eventId, seat.userId, `r2://taken-at/${Math.random()}`, claimed],
  );
}

type Row = { captured_at: string; taken_at: string | null; taken_at_source: string | null };
const rowOf = async (photoId: string) =>
  (await db.query<Row>(`SELECT captured_at, taken_at, taken_at_source FROM public.papic_photos WHERE photo_id = $1`, [photoId])).rows[0]!;

test('a camera shot is dated by its shutter', async () => {
  const eventId = await seedEvent();
  const seat = await seedSeat(eventId);
  const shutter = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const reply = await seatCapture(seat, eventId, shutter);
  assert.equal(reply.status, 'ok');
  const row = await rowOf(reply.photo_id!);
  assert.equal(new Date(row.taken_at!).getTime(), new Date(row.captured_at).getTime());
  assert.ok(Math.abs(new Date(row.taken_at!).getTime() - Date.parse(shutter)) < 60_000, 'taken_at is the shutter');
  assert.equal(row.taken_at_source, 'shutter');
});

test('no shutter claim → still dated (the upload minute), never NULL — and the shot is never refused', async () => {
  const eventId = await seedEvent();
  const seat = await seedSeat(eventId);
  const reply = await seatCapture(seat, eventId, null);
  assert.equal(reply.status, 'ok');
  const row = await rowOf(reply.photo_id!);
  assert.ok(row.taken_at, 'taken_at was left NULL');
  assert.ok(Math.abs(new Date(row.taken_at!).getTime() - Date.now()) < 5 * 60_000);
});

test('a hand-added file is re-dated by the service role — even from before the event existed on Setnayan', async () => {
  const eventId = await seedEvent();
  const seat = await seedSeat(eventId);
  const reply = await seatCapture(seat, eventId, null);
  // Two years before the event row: `papic_capture_minute` would refuse this as a shutter. As a taken date it is true.
  const exif = '2024-06-13T09:41:07+08:00';
  await db.query(`UPDATE public.papic_photos SET taken_at = $2, taken_at_source = 'exif' WHERE photo_id = $1`, [reply.photo_id, exif]);
  const row = await rowOf(reply.photo_id!);
  assert.equal(new Date(row.taken_at!).getTime(), Date.parse(exif));
  assert.equal(row.taken_at_source, 'exif');
  assert.ok(new Date(row.captured_at).getTime() > Date.parse(exif), 'captured_at (the story minute) is untouched');
  for (const ok of ['file_modified', 'uploaded']) {
    await db.query(`UPDATE public.papic_photos SET taken_at_source = $2 WHERE photo_id = $1`, [reply.photo_id, ok]);
  }
  await assert.rejects(
    db.query(`UPDATE public.papic_photos SET taken_at_source = 'guessed' WHERE photo_id = $1`, [reply.photo_id]),
    /taken_at_source_chk/,
  );
});

test('nobody signed in can move a taken date — an update as authenticated keeps the stored value', async () => {
  // A session never dates a row at INSERT either (vendor_papic_captures carries a table-level INSERT grant).
  const ins = await one<string>(`SELECT pg_get_functiondef('public.papic_taken_at_on_insert()'::regprocedure)`);
  assert.match(ins, /IF current_user IN \('authenticated', 'anon'\) THEN\s+NEW\.taken_at := NULL;/);
  // …and where a table-level UPDATE grant reaches the column (row-level RLS decides whose rows), the keep trigger holds.
  const eventId = await seedEvent();
  const seat = await seedSeat(eventId);
  const reply = await seatCapture(seat, eventId, null);
  const before = await rowOf(reply.photo_id!);
  await db.query('BEGIN');
  try {
    await db.query(`SET LOCAL ROLE authenticated`);
    // Asked of the trigger directly: whatever RLS lets through, the date does not move.
    await db.query(`UPDATE public.papic_photos SET taken_at = '2001-01-01T00:00:00Z', taken_at_source = 'exif' WHERE photo_id = $1`, [reply.photo_id]).catch(() => null);
  } finally {
    await db.query('ROLLBACK');
  }
  const kept = await one<string>(
    `SELECT pg_get_functiondef('public.papic_taken_at_keep_on_update()'::regprocedure)`,
  );
  assert.match(kept, /current_user IN \('authenticated', 'anon'\)/);
  const after = await rowOf(reply.photo_id!);
  assert.equal(new Date(after.taken_at!).getTime(), new Date(before.taken_at!).getTime());
  for (const t of ['papic_photos', 'papic_guest_captures', 'vendor_papic_captures']) {
    const has = await one<string>(
      `SELECT COUNT(*)::text FROM pg_trigger WHERE tgrelid = $1::regclass AND tgname = $2 AND NOT tgisinternal`,
      [`public.${t}`, `${t}_taken_at_keep`],
    );
    assert.equal(has, '1', `${t} has no keep trigger`);
  }
});

test('the keep trigger, run as authenticated on a row it may update, keeps the date', async () => {
  // A table and a policy that let `authenticated` update — the trigger function is the thing under test.
  await db.query(`CREATE TABLE public.taken_at_probe (id int primary key, taken_at timestamptz, taken_at_source text, note text)`);
  await db.query(`GRANT SELECT, UPDATE ON public.taken_at_probe TO authenticated`);
  // RLS may be switched on at CREATE TABLE by the replay's guard: a policy that lets the probe row through.
  await db.query(`ALTER TABLE public.taken_at_probe ENABLE ROW LEVEL SECURITY`);
  await db.query(`CREATE POLICY taken_at_probe_all ON public.taken_at_probe FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
  await db.query(
    `CREATE TRIGGER taken_at_probe_keep BEFORE UPDATE OF taken_at, taken_at_source ON public.taken_at_probe
       FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_keep_on_update()`,
  );
  await db.query(`INSERT INTO public.taken_at_probe VALUES (1, '2026-12-13T12:00:00Z', 'shutter', 'a')`);
  await db.query(`GRANT EXECUTE ON FUNCTION public.papic_taken_at_keep_on_update() TO authenticated`);
  await db.query('BEGIN');
  await db.query(`SET LOCAL ROLE authenticated`);
  await db.query(`UPDATE public.taken_at_probe SET taken_at = '2001-01-01T00:00:00Z', taken_at_source = 'exif', note = 'b' WHERE id = 1`);
  await db.query('COMMIT');
  const r = (await db.query<{ taken_at: string; taken_at_source: string; note: string }>(`SELECT taken_at, taken_at_source, note FROM public.taken_at_probe`)).rows[0]!;
  assert.equal(new Date(r.taken_at).toISOString(), '2026-12-13T12:00:00.000Z', 'authenticated moved the taken date');
  assert.equal(r.taken_at_source, 'shutter');
  assert.equal(r.note, 'b', 'the rest of the update still lands');
  // The service role (here: the owner) re-dates freely.
  await db.query(`UPDATE public.taken_at_probe SET taken_at = '2001-01-01T00:00:00Z' WHERE id = 1`);
  assert.equal(new Date(await one<string>(`SELECT taken_at FROM public.taken_at_probe`)).toISOString(), '2001-01-01T00:00:00.000Z');
  await db.query(`DROP TABLE public.taken_at_probe`);
});

test('all three album tables carry the trigger', async () => {
  for (const t of ['papic_photos', 'papic_guest_captures', 'vendor_papic_captures']) {
    const has = await one<string>(
      `SELECT COUNT(*)::text FROM pg_trigger WHERE tgrelid = $1::regclass AND tgname = $2 AND NOT tgisinternal`,
      [`public.${t}`, `${t}_taken_at`],
    );
    assert.equal(has, '1', `${t} has no taken_at trigger`);
  }
});
