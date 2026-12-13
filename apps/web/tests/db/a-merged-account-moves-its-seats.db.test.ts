/**
 * MERGE A DUPLICATE ACCOUNT — the database half (owner 11 Dec 2026, ADMIN FIND AND HELP ANYONE, ruling 11; migration
 * `*_account_merge_and_email_follow.sql`). Run against the REPLAYED schema:
 *
 *   · host seats move to the keeper, except on an event the keeper already belongs to;
 *   · the duplicate is put on hold "Merged into <keeper public id>"; money rows are not touched;
 *   · a browser role cannot call it;
 *   · public.users.email follows a confirmed auth.users.email change, and only a row that was in step.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

async function person(email: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{}'::jsonb) RETURNING id`,
    [email],
  );
  const id = r.rows[0]!.id;
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, email]);
  return id;
}

async function event(name: string): Promise<string> {
  const r = await db.query<{ v: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id AS v`,
    [name],
  );
  return r.rows[0]!.v;
}

async function host(eventId: string, userId: string): Promise<void> {
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [
    eventId,
    userId,
  ]);
}

test('the merge moves host seats, skips shared events, and puts the duplicate on hold', async () => {
  const keeper = await person('keeper@merge.invalid');
  const dup = await person('dup@merge.invalid');
  const onlyDup = await event('Only the duplicate hosts this');
  const both = await event('Both host this');
  await host(onlyDup, dup);
  await host(both, dup);
  await host(both, keeper);

  const res = await db.query<{ r: Record<string, unknown> }>(
    `SELECT public.admin_merge_duplicate_account($1, $2) AS r`,
    [dup, keeper],
  );
  const r = res.rows[0]!.r;
  assert.equal(r.hosts_moved, 1);
  assert.equal(r.hosts_skipped, 1);

  const seats = await db.query<{ event_id: string; user_id: string }>(
    `SELECT event_id, user_id FROM public.event_members WHERE event_id IN ($1, $2) ORDER BY event_id`,
    [onlyDup, both],
  );
  const onOnlyDup = seats.rows.filter((s) => s.event_id === onlyDup).map((s) => s.user_id);
  assert.deepEqual(onOnlyDup, [keeper], 'the duplicate’s own event now belongs to the keeper');
  const onBoth = seats.rows.filter((s) => s.event_id === both).map((s) => s.user_id).sort();
  assert.deepEqual(onBoth, [dup, keeper].sort(), 'a shared event keeps both rows — nothing is doubled');

  const hold = await db.query<{ suspended_at: string | null; suspended_until: string | null; suspended_reason: string }>(
    `SELECT suspended_at, suspended_until, suspended_reason FROM public.users WHERE user_id = $1`,
    [dup],
  );
  const keepId = await db.query<{ public_id: string }>(`SELECT public_id FROM public.users WHERE user_id = $1`, [keeper]);
  assert.ok(hold.rows[0]!.suspended_at, 'the duplicate is on hold');
  assert.equal(hold.rows[0]!.suspended_until, null, 'until lifted');
  assert.equal(hold.rows[0]!.suspended_reason, `Merged into ${keepId.rows[0]!.public_id}`);

  // Running it again (a retried approval) moves nothing more and does not fail.
  const again = await db.query<{ r: Record<string, unknown> }>(
    `SELECT public.admin_merge_duplicate_account($1, $2) AS r`,
    [dup, keeper],
  );
  assert.equal(again.rows[0]!.r.hosts_moved, 0);
});

test('the merge refuses the same account and an account on hold as the keeper', async () => {
  const a = await person('a@merge.invalid');
  const b = await person('b@merge.invalid');
  await assert.rejects(db.query(`SELECT public.admin_merge_duplicate_account($1, $1)`, [a]), /merge_same_account/);
  await db.query(
    `UPDATE public.users SET suspended_at = now(), suspended_reason = 'Spam' WHERE user_id = $1`,
    [b],
  );
  await assert.rejects(db.query(`SELECT public.admin_merge_duplicate_account($1, $2)`, [a, b]), /merge_keeper_suspended/);
});

test('a browser role cannot run the merge', async () => {
  const r = await db.query<{ anon: boolean; authed: boolean; service: boolean }>(
    `SELECT has_function_privilege('anon', 'public.admin_merge_duplicate_account(uuid, uuid)', 'EXECUTE') AS anon,
            has_function_privilege('authenticated', 'public.admin_merge_duplicate_account(uuid, uuid)', 'EXECUTE') AS authed,
            has_function_privilege('service_role', 'public.admin_merge_duplicate_account(uuid, uuid)', 'EXECUTE') AS service`,
  );
  assert.deepEqual(r.rows[0], { anon: false, authed: false, service: true });
});

test('public.users.email follows a confirmed sign-in change — only when it was in step', async () => {
  const p = await person('old@follow.invalid');
  await db.query(`UPDATE auth.users SET email = 'new@follow.invalid' WHERE id = $1`, [p]);
  const moved = await db.query<{ email: string }>(`SELECT email FROM public.users WHERE user_id = $1`, [p]);
  assert.equal(moved.rows[0]!.email, 'new@follow.invalid');

  // A profile already holding something else (the erasure tombstone) is left alone.
  await db.query(`UPDATE public.users SET email = 'tomb@erased.setnayan.invalid' WHERE user_id = $1`, [p]);
  await db.query(`UPDATE auth.users SET email = 'tomb2@erased.setnayan.invalid' WHERE id = $1`, [p]);
  const kept = await db.query<{ email: string }>(`SELECT email FROM public.users WHERE user_id = $1`, [p]);
  assert.equal(kept.rows[0]!.email, 'tomb@erased.setnayan.invalid');
});
