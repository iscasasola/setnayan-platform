/**
 * Nobody anonymous can mint paid camera credits.
 *
 * 🔴 `papic_grant_camera_points` was SECURITY DEFINER and EXECUTE-able by `anon`
 * in live production (verified 2026-08-06). It checked nothing about the caller
 * or the purchase: not the payment status, not who was asking, and not that the
 * order belonged to the event. `p_event_id` came from the CALLER and was written
 * straight into the grant, so one wedding's order could mint points onto
 * another. Its only guard was idempotency, which prevents a second grant — not
 * an unauthorised first one.
 *
 * The one legitimate caller is the admin activation hook running as
 * service_role, which bypasses grants and so never needed the anon EXECUTE.
 *
 * Run: pnpm --filter @setnayan/web test:db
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

async function canExecute(role: string, fn: string): Promise<boolean> {
  const r = await db.query<{ ok: boolean }>(
    `SELECT bool_or(has_function_privilege($1, p.oid, 'EXECUTE')) AS ok
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = $2`,
    [role, fn],
  );
  return r.rows[0]?.ok === true;
}

test('anon CANNOT execute the camera-points grant', async () => {
  assert.equal(
    await canExecute('anon', 'papic_grant_camera_points'),
    false,
    'an anonymous visitor must not be able to mint paid camera credits',
  );
});

test('an ordinary signed-in account cannot either', async () => {
  assert.equal(await canExecute('authenticated', 'papic_grant_camera_points'), false);
});

async function exists(fn: string): Promise<boolean> {
  const r = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = $1`,
    [fn],
  );
  return (r.rows[0]?.n ?? 0) > 0;
}

test('the dropped sibling is GONE — it took its own quota ceiling from the caller', async () => {
  // Was "closed to anon and authenticated". Dropped outright 2026-09-18 (S37,
  // 20271234330879) with the rest of the pre-split camera gate, so the stronger
  // claim is now checkable: there is nothing left to re-grant.
  // ⚠ canExecute() over a missing function returns false too, so absence is
  // asserted directly rather than inferred from a privilege check.
  assert.equal(await exists('papic_reserve_camera_capture'), false);
});

test('the guest-capture writer answers the server — the route that checks the pass — and no browser role', async () => {
  // `/api/papic/guest-capture` reads the guest's signed pass and calls on the admin client (20271400646332).
  assert.equal(await canExecute('service_role', 'papic_record_guest_capture'), true, 'the guest camera would stop recording');
  for (const role of ['anon', 'authenticated']) assert.equal(await canExecute(role, 'papic_record_guest_capture'), false, role);
});

test('the release functions are GONE — a booking is undone by its transaction, never by a refund', async () => {
  // These were pinned as service-role-only while the guest route unwound its
  // own booking by hand. Since 20271276810836 the guest route books inside the
  // same transaction as the row (`papic_record_guest_capture_and_spend`), so
  // nothing calls a release; both were dropped with their last caller. A
  // release that came back would be a door to give back a spend that committed
  // with its row.
  // ⚠ canExecute() over a missing function returns false too, so absence is
  // asserted directly rather than inferred from a privilege check.
  for (const fn of ['papic_release_event_points', 'papic_release_capture_split', 'papic_release_camera_points']) {
    assert.equal(await exists(fn), false, `${fn} is back`);
  }
});

test('the function refuses an order that does not belong to the event', async () => {
  // Defence in depth: even if a future migration re-grants EXECUTE (this repo's
  // documented default-ACL problem), a mismatched order must grant nothing.
  const r = await db.query<{ granted: number }>(
    `SELECT public.papic_grant_camera_points(
       '00000000-0000-0000-0000-000000000001'::uuid,
       '00000000-0000-0000-0000-000000000002'::uuid) AS granted`,
  );
  assert.equal(r.rows[0]?.granted, 0, 'an order not tied to this event must grant zero');
});

test('the guard is in the function body, not only in the grant', async () => {
  const r = await db.query<{ def: string }>(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname='public' AND p.proname='papic_grant_camera_points'`,
  );
  const def = r.rows[0]?.def ?? '';
  assert.match(def, /FROM public\.orders o/, 'must verify the order exists');
  assert.match(def, /o\.event_id = p_event_id/, 'must verify the order belongs to this event');
});
