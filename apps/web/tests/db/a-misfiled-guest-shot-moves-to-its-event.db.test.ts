/**
 * A MISFILED GUEST SHOT MOVES TO THE EVENT IT WAS TAKEN FOR — THROUGH ONE DOOR, AND ONLY THAT DOOR.
 *
 * Owner 2026-12-03: his Papic shots from his own event landed at another couple's event under a seat his account
 * holds there. `papic_move_guest_captures` (20271376112502) is the repair; the trigger pin that keeps a capture from
 * moving between guests stays shut for everybody else.
 *
 * What this proves, in the order a wrong build would break it:
 *   1. a plain UPDATE still cannot move a shot (the pin holds without the door);
 *   2. a preview writes NOTHING and reports what an apply would do;
 *   3. an apply moves the shot, its own Kwento and wall row, rewrites every key, drops what was the OLD event's,
 *      gives the old pot back, leaves the target pot alone, and writes one audit row;
 *   4. it refuses: two different people · a key map missing a key · a copy outside the target seat's folder ·
 *      the same event · a shot that is not this seat's — and a refused apply changes nothing;
 *   5. the hatch is closed again afterwards, so the next plain UPDATE is pinned.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

let n = 0;

async function guestAt(eventId: string, first: string): Promise<string> {
  const { rows } = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests
       (event_id, first_name, last_name, side, group_category, role,
        rsvp_status, meal_preference, invited_to_blocks, entry_source, photo_consent)
     VALUES ($1, $2, 'Test', 'both', 'other', 'guest', 'pending', 'no_preference', ARRAY['ceremony'], 'host_seeded', true)
     RETURNING guest_id`,
    [eventId, first],
  );
  return rows[0]!.guest_id;
}

async function seed() {
  n += 1;
  const ev = async (name: string) =>
    (
      await db.query<{ event_id: string }>(
        `INSERT INTO public.events (display_name, event_type, event_date) VALUES ($1, 'birthday', CURRENT_DATE + 30) RETURNING event_id`,
        [name],
      )
    ).rows[0]!.event_id;
  const wrongEvent = await ev(`Ana & Miguel ${n}`);
  const rightEvent = await ev(`Kale & Ice ${n}`);
  const user = async (tag: string) =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
        [`${tag}-${n}@example.test`],
      )
    ).rows[0]!.id;
  const me = await user('me');
  const stranger = await user('stranger');

  const fred = await guestAt(wrongEvent, 'Fred'); // my seat at the wrong event
  const mine = await guestAt(rightEvent, 'Ice'); // my seat at the right event
  const someoneElse = await guestAt(rightEvent, 'Other'); // somebody else's seat at the right event
  const otherGuest = await guestAt(wrongEvent, 'Maria'); // a guest of the wrong event
  const link = (e: string, u: string, g: string) =>
    db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1,$2,'guest',$3)`, [e, u, g]);
  await link(wrongEvent, me, fred);
  await link(rightEvent, me, mine);
  await link(rightEvent, stranger, someoneElse);

  const shot = async (k: string) =>
    (
      await db.query<{ capture_id: string }>(
        `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, display_r2_key, points_cost, client_capture_id)
         VALUES ($1, $2, $3, $4, 1, gen_random_uuid()) RETURNING capture_id`,
        [wrongEvent, fred, `papic/guest/${fred}/${k}.jpg`, `papic/guest/${fred}/${k}-web.jpg`],
      )
    ).rows[0]!.capture_id;
  const a = await shot('a');
  const b = await shot('b');

  await db.query(
    `INSERT INTO public.photo_tags (event_id, source_table, source_id, guest_id, source) VALUES ($1,'papic_guest_captures',$2,$3,'manual_pick')`,
    [wrongEvent, a, otherGuest],
  );
  const kwento = (g: string, body: string) =>
    db.query(
      `INSERT INTO public.photo_messages (event_id, source_table, source_id, guest_id, body_text, consent_captured_at)
       VALUES ($1,'papic_guest_captures',$2,$3,$4, now())`,
      [wrongEvent, a, g, body],
    );
  await kwento(fred, 'the story behind it');
  await kwento(otherGuest, 'nice one');
  await db.query(
    `INSERT INTO public.wall_feed (event_id, source_table, source_id, wall_safe_r2_key) VALUES ($1,'papic_guest_captures',$2,$3)`,
    [wrongEvent, a, `papic/guest/${fred}/a-wall.jpg`],
  );
  await db.query(`INSERT INTO public.papic_event_pool_usage (event_id, points_used) VALUES ($1, 5)`, [wrongEvent]);

  const mapFor = (to: string) => ({
    [`papic/guest/${fred}/a.jpg`]: `papic/guest/${to}/a.jpg`,
    [`papic/guest/${fred}/a-web.jpg`]: `papic/guest/${to}/a-web.jpg`,
    [`papic/guest/${fred}/b.jpg`]: `papic/guest/${to}/b.jpg`,
    [`papic/guest/${fred}/b-web.jpg`]: `papic/guest/${to}/b-web.jpg`,
    [`papic/guest/${fred}/a-wall.jpg`]: `papic/guest/${to}/a-wall.jpg`,
  });
  return { wrongEvent, rightEvent, me, fred, mine, someoneElse, otherGuest, a, b, mapFor };
}

const move = (
  from: string,
  to: string,
  map: Record<string, string> | null,
  opts: { apply?: boolean; ids?: string[] | null; other?: boolean; reason?: string } = {},
) =>
  db.query<{ r: Record<string, unknown> }>(
    `SELECT public.papic_move_guest_captures($1,$2,$3::uuid[],$4::jsonb,$5,NULL,$6,$7) AS r`,
    [from, to, opts.ids ?? null, map ? JSON.stringify(map) : null, opts.reason ?? 'misfiled by the active-pass camera bug', opts.other ?? false, opts.apply ?? false],
  );

const where = async (captureId: string) =>
  (
    await db.query<{ event_id: string; guest_id: string; r2_object_key: string; display_r2_key: string; client_capture_id: string | null }>(
      `SELECT event_id, guest_id, r2_object_key, display_r2_key, client_capture_id FROM public.papic_guest_captures WHERE capture_id = $1`,
      [captureId],
    )
  ).rows[0]!;

test('1 · without the door, a shot still cannot move between seats — the pin holds', async () => {
  const s = await seed();
  await db.query(`UPDATE public.papic_guest_captures SET guest_id = $1 WHERE capture_id = $2`, [s.mine, s.a]);
  assert.equal((await where(s.a)).guest_id, s.fred, 'a plain UPDATE moved a shot — the pin is open');
});

test('2 · a preview writes nothing and says what an apply would do', async () => {
  const s = await seed();
  const { rows } = await move(s.fred, s.mine, null);
  const r = rows[0]!.r;
  assert.equal(r.applied, false);
  assert.equal(r.shots, 2);
  assert.equal(r.tags_dropped, 1);
  assert.equal(r.kwento_moved, 1);
  assert.equal(r.kwento_dropped, 1);
  assert.equal(r.wall_moved, 1);
  assert.equal(r.old_pot_given_back, 2);
  assert.equal((r.keys as string[]).length, 5, 'the preview must name every key, the wall copy included');
  assert.equal((await where(s.a)).event_id, s.wrongEvent, 'a preview moved a shot');
  const audit = await db.query(`SELECT 1 FROM public.admin_audit_log WHERE action = 'papic_move_guest_captures' AND target_id = $1`, [s.fred]);
  assert.equal(audit.rows.length, 0, 'a preview wrote an audit row');
});

test('3 · an apply moves the shots and everything that is theirs, and only that', async () => {
  const s = await seed();
  const { rows } = await move(s.fred, s.mine, s.mapFor(s.mine), { apply: true });
  assert.equal(rows[0]!.r.applied, true);

  for (const [id, k] of [[s.a, 'a'], [s.b, 'b']] as const) {
    const row = await where(id);
    assert.equal(row.event_id, s.rightEvent);
    assert.equal(row.guest_id, s.mine);
    assert.equal(row.r2_object_key, `papic/guest/${s.mine}/${k}.jpg`);
    assert.equal(row.display_r2_key, `papic/guest/${s.mine}/${k}-web.jpg`);
    assert.equal(row.client_capture_id, null);
  }
  const tags = await db.query(`SELECT 1 FROM public.photo_tags WHERE source_id = $1`, [s.a]);
  assert.equal(tags.rows.length, 0, 'a tag naming a guest of the OLD event survived');
  const msgs = await db.query<{ guest_id: string; event_id: string }>(
    `SELECT guest_id, event_id FROM public.photo_messages WHERE source_id = $1`,
    [s.a],
  );
  assert.deepEqual(msgs.rows, [{ guest_id: s.mine, event_id: s.rightEvent }], 'the shooter’s Kwento did not follow, or another guest’s stayed');
  const wall = await db.query<{ event_id: string; wall_safe_r2_key: string }>(
    `SELECT event_id, wall_safe_r2_key FROM public.wall_feed WHERE source_id = $1`,
    [s.a],
  );
  assert.deepEqual(wall.rows, [{ event_id: s.rightEvent, wall_safe_r2_key: `papic/guest/${s.mine}/a-wall.jpg` }]);
  const pot = async (e: string) =>
    (await db.query<{ points_used: number }>(`SELECT points_used FROM public.papic_event_pool_usage WHERE event_id = $1`, [e])).rows[0]?.points_used ?? null;
  assert.equal(await pot(s.wrongEvent), 3, 'the old pot was not given back the two credits');
  assert.equal(await pot(s.rightEvent), null, 'the target pot was charged for a correction');
  const audit = await db.query<{ reason: string }>(
    `SELECT reason FROM public.admin_audit_log WHERE action = 'papic_move_guest_captures' AND target_id = $1`,
    [s.fred],
  );
  assert.equal(audit.rows.length, 1);
  assert.match(audit.rows[0]!.reason, /active-pass/);
});

test('4 · it refuses, and a refused apply changes nothing', async () => {
  const s = await seed();
  const refused = async (p: Promise<unknown>, code: RegExp) => {
    await assert.rejects(p, code);
    assert.equal((await where(s.a)).guest_id, s.fred, 'a refused move moved a shot');
  };
  await refused(move(s.fred, s.someoneElse, s.mapFor(s.someoneElse), { apply: true }), /MOVE_NOT_SAME_PERSON/);
  const short = s.mapFor(s.mine);
  delete short[`papic/guest/${s.fred}/a-wall.jpg`];
  await refused(move(s.fred, s.mine, short, { apply: true }), /MOVE_KEYS_MISSING/);
  await refused(move(s.fred, s.mine, s.mapFor(s.fred), { apply: true }), /MOVE_KEYS_OUTSIDE/);
  const sameEventSeat = await guestAt(s.wrongEvent, 'Twin');
  await refused(move(s.fred, sameEventSeat, null, { other: true }), /MOVE_SAME_EVENT/);
  await refused(move(s.fred, s.mine, null, { ids: [s.a, '00000000-0000-4000-8000-000000000000'] }), /MOVE_NOT_THIS_SEATS/);
  await refused(move(s.fred, s.mine, null, { reason: 'oops' }), /MOVE_REASON/);
  // …and another person's seat is reachable ONLY when the admin says so out loud.
  const { rows } = await move(s.fred, s.someoneElse, null, { other: true });
  assert.equal(rows[0]!.r.same_person, false);
});

test('5 · the hatch closes behind the door — the next plain UPDATE is pinned again', async () => {
  const s = await seed();
  await move(s.fred, s.mine, s.mapFor(s.mine), { apply: true, ids: [s.a] });
  assert.equal((await where(s.a)).guest_id, s.mine);
  await db.query(`UPDATE public.papic_guest_captures SET guest_id = $1 WHERE capture_id = $2`, [s.fred, s.a]);
  assert.equal((await where(s.a)).guest_id, s.mine, 'the hatch stayed open after the move');
  assert.equal((await where(s.b)).guest_id, s.fred, 'a shot not named in p_capture_ids moved');
});
