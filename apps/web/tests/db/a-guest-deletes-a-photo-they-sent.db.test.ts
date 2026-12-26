/**
 * 🗑 A GUEST DELETES A PHOTO OR VIDEO THEY SENT — owner 25 Dec 2026, "Yes to all three" (migration
 * `a_guest_deletes_a_photo_they_sent`), executed against the replayed schema.
 *
 * Whose it is, that it is gone and stays gone, and that the shot is not handed back.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EVENT_MEDIA_KEY_SETS, planPapicRowDeletes } from '@/lib/event-media-sweep-core';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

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
type Row = Record<string, unknown>;
const row = async (sql: string, params: unknown[] = []): Promise<Row> => (await db.query<Row>(sql, params)).rows[0]!;

async function seedEvent(): Promise<string> {
  n += 1;
  const eventId = await one<string>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
    [`Own photo ${n}`],
  );
  await db.query(
    `INSERT INTO public.papic_event_point_grants (event_id, points, source, note) VALUES ($1, 100, 'admin', 'own photo')`,
    [eventId],
  );
  return eventId;
}
async function seedGuest(eventId: string): Promise<string> {
  n += 1;
  return one<string>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status, ugc_terms_accepted_at)
     VALUES ($1, $2, 'Sample', 'both', 'friends', 'attending', NOW()) RETURNING guest_id`,
    [eventId, `Guest${n}`],
  );
}
/** One guest-camera shot, recorded by the real function, screened clean, with every kind of copy. */
async function shoot(guestId: string, client = randomUUID()): Promise<string> {
  const reply = await one<{ status: string; capture_id: string }>(
    `SELECT public.papic_record_guest_capture_and_spend(p_guest_id => $1, p_r2_object_key => $2, p_media_type => 'photo',
       p_duration_ms => NULL, p_points_cost => 1, p_client_capture_id => $3::uuid)`,
    [guestId, `r2://setnayan-media/papic/guest/${guestId}/${client}.jpg`, client],
  );
  assert.equal(reply.status, 'ok');
  await db.query(
    `UPDATE public.papic_guest_captures SET moderation_state = 'clean', consent_to_public = TRUE,
            display_r2_key = r2_object_key || '-d', thumb_r2_key = r2_object_key || '-t', orig_bytes = 900
      WHERE capture_id = $1`,
    [reply.capture_id],
  );
  return reply.capture_id;
}
async function seat(eventId: string, guestId: string | null): Promise<string> {
  n += 1;
  return one<string>(
    `INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, tier, guest_id)
     VALUES ($1, $2, 'PAPIC_CAMERA_MINI_DAY', $3, 'unlimited', $4) RETURNING seat_id`,
    [eventId, 300 + n, randomUUID().replace(/-/g, ''), guestId],
  );
}
const seatPhoto = (eventId: string, seatId: string) =>
  one<string>(
    `INSERT INTO public.papic_photos (event_id, paparazzi_seat_id, r2_object_key, moderation_state)
     VALUES ($1, $2, $3, 'clean') RETURNING photo_id`,
    [eventId, seatId, `r2://setnayan-media/papic/event-${eventId}/seat-${seatId}/${randomUUID()}.jpg`],
  );

const del = (eventId: string, guestId: string, table: string, id: string) =>
  one<string>(`SELECT public.papic_guest_delete_own_shot($1, $2, $3, $4)`, [eventId, guestId, table, id]);
const cap = (id: string) => row(`SELECT * FROM public.papic_guest_captures WHERE capture_id = $1`, [id]);
const filesGone = (table: string, id: string, keys: unknown[]) =>
  one<boolean>(`SELECT public.papic_guest_deleted_shot_files_gone($1, $2, $3::text[])`, [table, id, keys]);

test('their own guest-camera shot is out of every gallery in the same write', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const id = await shoot(g);
  await db.query(
    `INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key) VALUES ($1,'papic_guest_captures',$2,'x')`,
    [e, id],
  );
  assert.equal(await del(e, g, 'papic_guest_captures', id), 'deleted');
  const c = await cap(id);
  assert.ok(c.guest_deleted_at && c.hidden_at && c.wall_hidden_at);
  assert.equal(c.wall_hidden_by_guest_id, g);
  assert.ok(await one(`SELECT wall_hidden_at FROM public.wall_feed WHERE source_id = $1`, [id]));
  assert.equal(await del(e, g, 'papic_guest_captures', id), 'already', 'pressed twice');
});

test('refused: another guest’s, one they are only tagged in, another event’s, a removed guest', async () => {
  const e = await seedEvent();
  const [mine, other] = [await seedGuest(e), await seedGuest(e)];
  const id = await shoot(other);
  await db.query(
    `INSERT INTO public.photo_tags (event_id, guest_id, source_table, source_id, source) VALUES ($1,$2,'papic_guest_captures',$3,'manual_pick')`,
    [e, mine, id],
  );
  assert.equal(await del(e, mine, 'papic_guest_captures', id), 'not_yours');
  const e2 = await seedEvent();
  assert.equal(await del(e2, other, 'papic_guest_captures', id), 'not_yours');
  assert.equal(await del(e, other, 'vendor_papic_captures', id), 'not_yours');
  await db.query(`UPDATE public.guests SET deleted_at = now() WHERE guest_id = $1`, [other]);
  assert.equal(await del(e, other, 'papic_guest_captures', id), 'not_yours');
  assert.equal((await cap(id)).guest_deleted_at, null);
});

test('a camera seat: only the guest who holds it; never a supplier’s or a host’s seat', async () => {
  const e = await seedEvent();
  const [g, other] = [await seedGuest(e), await seedGuest(e)];
  const theirs = await seatPhoto(e, await seat(e, g));
  const crew = await seatPhoto(e, await seat(e, null));
  assert.equal(await del(e, g, 'papic_photos', crew), 'not_yours');
  assert.equal(await del(e, other, 'papic_photos', theirs), 'not_yours');
  assert.equal(await del(e, g, 'papic_photos', theirs), 'deleted');
  const key = await one<string>(`SELECT r2_object_key FROM public.papic_photos WHERE photo_id = $1`, [theirs]);
  assert.equal(await filesGone('papic_photos', theirs, ['another file']), false, 'a file left behind keeps its row');
  assert.equal(await filesGone('papic_photos', theirs, [key]), true);
  assert.equal(await one<number>(`SELECT count(*)::int FROM public.papic_photos WHERE photo_id = $1`, [theirs]), 0);
});

test('the shot is not given back, and the same shot sent again does not return', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const client = randomUUID();
  const id = await shoot(g, client);
  await shoot(g);
  const spent = () => one<number>(`SELECT COALESCE(SUM(points_cost),0)::int FROM public.papic_guest_captures WHERE guest_id = $1`, [g]);
  const pot = () => one<number>(`SELECT points_used::int FROM public.papic_event_pool_usage WHERE event_id = $1`, [e]);
  const before = [await spent(), await pot()];
  await del(e, g, 'papic_guest_captures', id);
  const c = await cap(id);
  assert.equal(await filesGone('papic_guest_captures', id, [c.r2_object_key, c.display_r2_key, c.thumb_r2_key]), true);
  assert.deepEqual([await spent(), await pot()], before);

  const again = await one<{ status: string; duplicate: boolean; capture_id: string }>(
    `SELECT public.papic_record_guest_capture_and_spend(p_guest_id => $1, p_r2_object_key => 'r2://setnayan-media/papic/guest/late.jpg',
       p_media_type => 'photo', p_duration_ms => NULL, p_points_cost => 1, p_client_capture_id => $2::uuid)`,
    [g, client],
  );
  assert.deepEqual([again.duplicate, again.capture_id], [true, id]);
  assert.deepEqual([await spent(), await pot()], before);
  const after = await cap(id);
  assert.equal(after.r2_object_key, null);
  assert.ok(after.hidden_at);
});

test('files: only the ones deleted are forgotten; the last one leaves nothing behind', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const id = await shoot(g);
  const c = await cap(id);
  assert.equal(await filesGone('papic_guest_captures', id, [c.r2_object_key]), false);
  assert.equal((await cap(id)).r2_object_key, c.r2_object_key, 'cleared the file of a photo nobody deleted');
  await del(e, g, 'papic_guest_captures', id);
  // A copy finished while the files were being deleted.
  await db.query(`UPDATE public.papic_guest_captures SET tile_r2_key = 'late' WHERE capture_id = $1`, [id]);
  assert.equal(await filesGone('papic_guest_captures', id, [c.r2_object_key, c.display_r2_key, c.thumb_r2_key]), false);
  assert.equal((await cap(id)).tile_r2_key, 'late', 'a file nobody deleted lost its name');
  assert.equal(await filesGone('papic_guest_captures', id, ['late']), true);
  const done = await cap(id);
  assert.equal(done.orig_bytes, null);
  assert.ok(done.full_res_dropped_at);
});

test('final: no later write shows it again, and a photo waiting for the hosts’ yes leaves their list', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const id = await shoot(g);
  await db.query(`UPDATE public.papic_guest_captures SET phone_upload = 'waiting', hidden_at = now() WHERE capture_id = $1`, [id]);
  await del(e, g, 'papic_guest_captures', id);
  assert.equal((await cap(id)).phone_upload, 'left_out');
  await db.query(
    `UPDATE public.papic_guest_captures SET hidden_at = NULL, wall_hidden_at = NULL, guest_deleted_at = NULL,
            couple_approved_for_showcase = TRUE WHERE capture_id = $1`,
    [id],
  );
  const c = await cap(id);
  assert.ok(c.hidden_at && c.wall_hidden_at && c.guest_deleted_at);
  assert.equal(c.couple_approved_for_showcase, false);
});

test('a deleted photo comes off the Our Day poster, which is a draft again; the others stay in order', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const [main, sup, other] = [await shoot(g), await shoot(g), await shoot(g)];
  const ref = async (id: string) => (await cap(id)).r2_object_key as string;
  const [m, s, o] = [await ref(main), await ref(sup), await ref(other)];
  const own = `r2://setnayan-media/events/${e}/poster/mine.jpg`;
  const p = (r: string) => ({ ref: r, w: 10, h: 20 });
  const at = '2026-12-01T00:00:00Z';
  await db.query(`UPDATE public.events SET print_details = $2::jsonb WHERE event_id = $1`, [
    e, JSON.stringify({ kept: 'word', day_poster: { template: 'collage', main: p(m), supporting: [p(own), p(s), p(o)], line: 'Ours', finalized_at: at } }),
  ]);
  const poster = () => one<{ kept: string; day_poster: { main: { ref: string } | null; supporting: Array<{ ref: string }>; line: string; finalized_at: string | null } }>(
    `SELECT print_details FROM public.events WHERE event_id = $1`, [e]);
  // A photo that is not on it changes nothing.
  await del(e, g, 'papic_guest_captures', await shoot(g));
  assert.equal((await poster()).day_poster.finalized_at, at);

  await del(e, g, 'papic_guest_captures', sup);
  let now = await poster();
  assert.deepEqual([now.day_poster.main?.ref, now.day_poster.supporting.map((x) => x.ref), now.day_poster.finalized_at], [m, [own, o], null]);
  await del(e, g, 'papic_guest_captures', main);
  now = await poster();
  assert.equal(now.day_poster.main, null);
  assert.deepEqual([now.kept, now.day_poster.line, now.day_poster.supporting.length], ['word', 'Ours', 2]);
});

test('one the safety screen blocked is kept for review', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const id = await shoot(g);
  await db.query(`UPDATE public.papic_guest_captures SET moderation_state = 'nsfw_blocked' WHERE capture_id = $1`, [id]);
  assert.equal(await del(e, g, 'papic_guest_captures', id), 'held');
  assert.equal((await cap(id)).guest_deleted_at, null);
});

test('a copy queued for the couple’s Drive is not sent; one already there is left', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const [a, b] = [await shoot(g), await shoot(g)];
  for (const [id, sent] of [[a, null], [b, 'on-their-drive']] as const) {
    await db.query(
      `INSERT INTO public.drive_copy_artifacts (event_id, artifact_type, source_table, r2_object_key, file_name, drive_file_id)
       SELECT event_id, 'papic', 'papic_guest_captures', r2_object_key, 'x.jpg', $2 FROM public.papic_guest_captures WHERE capture_id = $1`,
      [id, sent],
    );
    await del(e, g, 'papic_guest_captures', id);
  }
  const left = (await db.query<Row>(`SELECT drive_file_id FROM public.drive_copy_artifacts WHERE event_id = $1`, [e])).rows;
  assert.deepEqual(left.map((r) => r.drive_file_id), ['on-their-drive']);
});

test('the hosts’ delete asks the same question: a file another photo names is kept, whichever goes first', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const { seatId } = await camera(e, g);
  const [a, b] = [await seatPhoto(e, seatId), await seatPhoto(e, seatId)];
  const [own, shared] = [await keyOf(a), await keyOf(b)];
  await db.query(`UPDATE public.papic_photos SET clip_web_r2_key = $2 WHERE photo_id = $1`, [a, shared]);
  // Nobody deleted either yet: the hosts' press removes a row that carries no mark.
  assert.deepEqual(await named('papic_photos', a, [own, shared]), [shared]);
  assert.deepEqual(await named('papic_photos', b, [shared]), [shared]);
  // One its guest already deleted still answers for its files, until its clean-up is done.
  await del(e, g, 'papic_photos', b);
  assert.deepEqual(await named('papic_photos', a, [own, shared]), [shared]);
  // The hosts' press removes the row; the file is then the other photo's alone, and goes with it.
  await db.query(`DELETE FROM public.papic_photos WHERE photo_id = $1`, [a]);
  assert.equal(await named('papic_photos', a, [own, shared]), null);
  assert.deepEqual(await erase('papic_photos', b), { deleted: [shared], kept: [], done: true });
});

test('only the server may call it', async () => {
  for (const fn of ['papic_guest_delete_own_shot(uuid,uuid,text,uuid)', 'papic_guest_deleted_shot_files_gone(text,uuid,text[])', 'papic_files_named_elsewhere(text,uuid,text[])']) {
    for (const role of ['anon', 'authenticated']) {
      assert.equal(await one<boolean>(`SELECT has_function_privilege($1, $2, 'EXECUTE')`, [role, `public.${fn}`]), false, `${role} ${fn}`);
    }
    assert.equal(await one<boolean>(`SELECT has_function_privilege('service_role', $1, 'EXECUTE')`, [`public.${fn}`]), true);
  }
});

/* ── A file somebody else's record names ─────────────────────────────────────
   The app's own erase step runs here against the replayed database, with storage replaced by a list: every file it would
   have deleted. */
const KEYS: readonly string[] = EVENT_MEDIA_KEY_SETS.papic;
const named = (table: string, id: string, refs: unknown[]) =>
  one<string[]>(`SELECT public.papic_files_named_elsewhere($1, $2, $3::text[])`, [table, id, refs]);
/** What `eraseFilesOfDeletedShot` does, storage aside: plan with the real planner, ask, delete the rest, forget all. */
async function erase(table: 'papic_photos' | 'papic_guest_captures', id: string): Promise<{ deleted: string[]; kept: string[]; done: boolean }> {
  const r = await row(`SELECT * FROM public.${table} WHERE ${table === 'papic_photos' ? 'photo_id' : 'capture_id'} = $1`, [id]);
  const plan = planPapicRowDeletes({ table, eventId: String(r.event_id), guestId: r.guest_id, row: r });
  const refs = plan.deletes.map((t) => `r2://${t.bucket}/${t.key}`);
  const kept = await named(table, id, refs);
  const done = plan.refused === 0 && (await filesGone(table, id, KEYS.map((k) => r[k]).filter(Boolean)));
  return { deleted: refs.filter((x) => !kept.includes(x)), kept, done };
}
async function camera(eventId: string, guestId: string | null) {
  n += 1;
  const uid = await one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [`cam-${n}@example.test`]);
  const seatId = await seat(eventId, guestId);
  await db.query(`UPDATE public.paparazzi_seats SET claimer_user_id = $2 WHERE seat_id = $1`, [seatId, uid]);
  return { uid, seatId };
}
/** The holder's own signed-in write of the one key a session may set. */
async function setClip(uid: string, photoId: string, ref: string): Promise<'set' | 'refused'> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET ROLE authenticated');
  try {
    return ((await db.query(`UPDATE public.papic_photos SET clip_web_r2_key = $2 WHERE photo_id = $1`, [photoId, ref])).affectedRows ?? 0) > 0 ? 'set' : 'refused';
  } catch (e) {
    assert.match(String(e), /video copy is from another camera|row-level security/);
    return 'refused';
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const keyOf = (id: string) => one<string>(`SELECT r2_object_key FROM public.papic_photos WHERE photo_id = $1`, [id]);
const photoCount = (id: string) => one<number>(`SELECT count(*)::int FROM public.papic_photos WHERE photo_id = $1`, [id]);

test('a video copy that names another guest’s photo, or a host’s upload: both files are kept and the row is gone', async () => {
  const e = await seedEvent();
  const [g, other] = [await seedGuest(e), await seedGuest(e)];
  const mine = await camera(e, g);
  const guestPhoto = await seatPhoto(e, await seat(e, other));
  const hostPhoto = await seatPhoto(e, await seat(e, null));
  for (const [whose, theirPhoto] of [['another guest', guestPhoto], ['a host', hostPhoto]] as const) {
    const theirs = await keyOf(theirPhoto);
    const id = await seatPhoto(e, mine.seatId);
    const own = await keyOf(id);
    assert.equal(await setClip(mine.uid, id, theirs), 'refused', `${whose}: the update rule did not answer`);
    // Measured on its own: the delete keeps the file with that rule switched off too.
    await db.exec('ALTER TABLE public.papic_photos DISABLE TRIGGER papic_photos_clip_copy_is_from_its_camera');
    assert.equal(await setClip(mine.uid, id, theirs), 'set', `${whose}: the write never landed, so nothing is measured`);
    await db.exec('ALTER TABLE public.papic_photos ENABLE TRIGGER papic_photos_clip_copy_is_from_its_camera');
    await db.query(
      `INSERT INTO public.drive_copy_artifacts (event_id, artifact_type, source_table, r2_object_key, file_name) VALUES ($1, 'papic', 'papic_photos', $2, 'x.jpg')`,
      [e, theirs],
    );
    await db.query(`UPDATE public.events SET print_details = $2::jsonb WHERE event_id = $1`, [
      e, JSON.stringify({ day_poster: { main: { ref: theirs, w: 1, h: 1 }, supporting: [], finalized_at: '2026-12-01T00:00:00Z' } }),
    ]);
    assert.equal(await del(e, g, 'papic_photos', id), 'deleted');
    assert.deepEqual(await erase('papic_photos', id), { deleted: [own], kept: [theirs], done: true }, whose);
    assert.equal(await photoCount(id), 0, `${whose}: the row is left behind`);
    assert.equal(await keyOf(theirPhoto), theirs);
    assert.equal(await one<number>(`SELECT count(*)::int FROM public.drive_copy_artifacts WHERE event_id = $1 AND r2_object_key = $2`, [e, theirs]), 1, `${whose}: their Drive copy was cancelled`);
    assert.equal(await one<string>(`SELECT print_details#>>'{day_poster,main,ref}' FROM public.events WHERE event_id = $1`, [e]), theirs, `${whose}: their photo left the poster`);
  }
});

test('no session adds a camera photo itself: the row is made by the server', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const { uid, seatId } = await camera(e, g);
  const host = (await camera(e, null)).uid;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [e, host]);
  const folder = `r2://setnayan-media/papic/event-${e}/seat-${seatId}`;
  for (const [role, who] of [['authenticated', uid], ['authenticated', host], ['anon', null]] as const) {
    await setAuthUid(db, who);
    await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
    await db.exec(`SET ROLE ${role}`);
    try {
      await assert.rejects(
        db.query(
          `INSERT INTO public.papic_photos (event_id, paparazzi_seat_id, r2_object_key, clip_web_r2_key) VALUES ($1, $2, $3, $4)`,
          [e, seatId, `${folder}/a.mp4`, `${folder}/a-web.mp4`],
        ),
        /permission denied for table papic_photos/,
      );
    } finally {
      await db.exec('RESET ROLE');
      await setAuthUid(db, null);
    }
  }
  assert.equal(
    await one<number>(`SELECT count(*)::int FROM information_schema.column_privileges WHERE table_schema = 'public'
      AND table_name = 'papic_photos' AND privilege_type = 'INSERT' AND grantee IN ('anon', 'authenticated', 'PUBLIC')`),
    0,
    'a session can now add one: ask the video copy rule on INSERT too',
  );
});

test('a normal video still loses every file it has, and its small copy can still be set by its camera', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const mine = await camera(e, g);
  const id = await seatPhoto(e, mine.seatId);
  await seatPhoto(e, mine.seatId); // another of theirs, not deleted
  const base = `papic/event-${e}/seat-${mine.seatId}/${randomUUID()}`;
  assert.equal(await setClip(mine.uid, id, `r2://setnayan-media/${base}-web.mp4`), 'set');
  const copies = KEYS.filter((k) => k !== 'r2_object_key' && k !== 'clip_web_r2_key');
  await db.query(`UPDATE public.papic_photos SET ${copies.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE photo_id = $1`, [
    id, ...copies.map((k) => `r2://setnayan-media/derivatives/${base}-${k}.avif`),
  ]);
  // Memory lane's own row for this same photo is not somebody else's.
  await db.query(
    `INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key)
     SELECT event_id, 'papic_photos', photo_id, wall_safe_r2_key FROM public.papic_photos WHERE photo_id = $1`, [id]);
  await del(e, g, 'papic_photos', id);
  const r = await erase('papic_photos', id);
  assert.deepEqual([r.deleted.length, r.kept, r.done], [10, [], true]);
  assert.equal(await photoCount(id), 0);

  const shot = await shoot(g);
  await del(e, g, 'papic_guest_captures', shot);
  const c = await erase('papic_guest_captures', shot);
  assert.deepEqual([c.deleted.length, c.kept, c.done], [3, [], true]);
});

test('every place that names a file by its key keeps it', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const mine = await camera(e, g);
  const id = await seatPhoto(e, mine.seatId);
  const ref = await keyOf(id);
  await del(e, g, 'papic_photos', id);
  assert.deepEqual(await named('papic_photos', id, [ref]), []);
  const holds = async (what: string) => assert.deepEqual(await named('papic_photos', id, [ref]), [ref], what);

  const other = await seatPhoto(e, mine.seatId);
  const capture = await shoot(g);
  for (const [t, idc, x] of [['papic_photos', 'photo_id', other], ['papic_guest_captures', 'capture_id', capture]] as const) {
    for (const k of KEYS) {
      const was = await one<string | null>(`SELECT ${k} FROM public.${t} WHERE ${idc} = $1`, [x]);
      // Also spelled without its bucket, as older rows have it.
      for (const spelled of [ref, ref.replace('r2://setnayan-media/', '')]) {
        await db.query(`UPDATE public.${t} SET ${k} = $2 WHERE ${idc} = $1`, [x, spelled]);
        await holds(`${t}.${k}`);
      }
      await db.query(`UPDATE public.${t} SET ${k} = $2 WHERE ${idc} = $1`, [x, was]);
    }
  }
  assert.deepEqual(await named('papic_photos', id, [ref]), []);
  for (const c of ['our_photos', 'photo_wall_photos']) {
    await db.query(`UPDATE public.events SET ${c} = $2::jsonb WHERE event_id = $1`, [e, JSON.stringify([{ r2_key: ref }])]);
    await holds(`events.${c}`);
    await db.query(`UPDATE public.events SET ${c} = '[]'::jsonb WHERE event_id = $1`, [e]);
  }
  assert.deepEqual(await named('papic_photos', id, [ref]), []);
});

test('two deleted photos that name one file: it is deleted once, by the later one', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const { seatId } = await camera(e, g);
  const [a, b] = [await seatPhoto(e, seatId), await seatPhoto(e, seatId)];
  const shared = await keyOf(b);
  await db.query(`UPDATE public.papic_photos SET clip_web_r2_key = $2 WHERE photo_id = $1`, [a, shared]);
  await del(e, g, 'papic_photos', a);
  await del(e, g, 'papic_photos', b);
  assert.deepEqual((await erase('papic_photos', a)).kept, [shared]);
  assert.deepEqual(await erase('papic_photos', b), { deleted: [shared], kept: [], done: true });
  assert.equal(await named('papic_photos', b, [shared]), null, 'a photo already finished gets no answer, never "nothing else names it"');
});

/* `guest_deleted_at` gets files deleted, so nobody but the function sets it. Tried as every kind of session, first with
   today's policies and grants, then with both thrown wide open, so what is measured is the trigger and not a policy.
   LAST in this file: it leaves the grants open. */
test('no session can set the delete mark, by insert or update, on either table', async () => {
  const e = await seedEvent();
  const g = await seedGuest(e);
  const user = (kind = 'customer') => {
    n += 1;
    return one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`mark-${kind}-${n}@example.test`]);
  };
  const [host, coordinator, camera, admin] = [await user('host'), await user('coordinator'), await user('camera'), await user('admin')];
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [e, host]);
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1, $2, 'wedding_planner_external', '{"areas":{"photos":"edit"}}'::jsonb, now())`, [e, coordinator]);
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  const seatId = await seat(e, g);
  await db.query(`UPDATE public.paparazzi_seats SET claimer_user_id = $2 WHERE seat_id = $1`, [seatId, camera]);
  const capture = await shoot(g);
  const photo = await seatPhoto(e, seatId);
  const deletedPhoto = await seatPhoto(e, seatId);
  await del(e, g, 'papic_photos', deletedPhoto);

  const as = async (role: string, uid: string | null, sql: string, params: unknown[]): Promise<boolean> => {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
    await db.exec(`SET ROLE ${role}`);
    try {
      return ((await db.query(sql, params)).affectedRows ?? 0) > 0;
    } catch {
      return false;
    } finally {
      await db.exec('RESET ROLE');
      await setAuthUid(db, null);
    }
  };
  const marks = () => one<number>(
    `SELECT (SELECT count(*) FROM public.papic_guest_captures WHERE event_id = $1 AND guest_deleted_at IS NOT NULL)::int
          + (SELECT count(*) FROM public.papic_photos WHERE event_id = $1 AND guest_deleted_at IS NOT NULL)::int`, [e]);
  const keyOfDeleted = () => one<string>(`SELECT r2_object_key FROM public.papic_photos WHERE photo_id = $1`, [deletedPhoto]);
  const key = await keyOfDeleted();
  assert.equal(await marks(), 1);

  const who: Array<[string, string, string | null]> = [
    ['host', 'authenticated', host], ['coordinator', 'authenticated', coordinator], ['guest camera', 'authenticated', camera],
    ['admin', 'authenticated', admin], ['signed out', 'anon', null], ['server, directly', 'service_role', null],
  ];
  for (const open of [false, true]) {
    if (open) {
      for (const t of ['papic_guest_captures', 'papic_photos']) {
        await db.exec(`GRANT SELECT, INSERT, UPDATE ON public.${t} TO anon, authenticated; ALTER TABLE public.${t} DISABLE ROW LEVEL SECURITY;`);
      }
    }
    for (const [name, role, uid] of who) {
      const landed = [
        await as(role, uid, `UPDATE public.papic_guest_captures SET guest_deleted_at = now() WHERE capture_id = $1`, [capture]),
        await as(role, uid, `UPDATE public.papic_photos SET guest_deleted_at = now() WHERE photo_id = $1`, [photo]),
        await as(role, uid, `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, media_type, guest_deleted_at) VALUES ($1, $2, $3, 'photo', now())`, [e, g, `k-${randomUUID()}`]),
        await as(role, uid, `INSERT INTO public.papic_photos (event_id, paparazzi_seat_id, r2_object_key, guest_deleted_at) VALUES ($1, $2, $3, now())`, [e, seatId, `r2://setnayan-media/papic/event-${e}/seat-${seatId}/${randomUUID()}.jpg`]),
      ];
      if (open) assert.deepEqual(landed, [true, true, true, true], `${name}: the write never reached the trigger`);
      assert.equal(await marks(), 1, `${name} set the delete mark`);
      if (role !== 'service_role') {
        await as(role, uid, `UPDATE public.papic_photos SET r2_object_key = $2 WHERE photo_id = $1`, [deletedPhoto, `r2://setnayan-media/papic/event-${e}/seat-${seatId}/somebody-elses.jpg`]);
        assert.equal(await keyOfDeleted(), key, `${name} pointed a deleted photo at another file`);
      }
    }
  }
});
