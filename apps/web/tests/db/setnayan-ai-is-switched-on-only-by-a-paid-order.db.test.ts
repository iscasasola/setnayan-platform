/**
 * 🔒 SETNAYAN AI (events.concierge_*) IS SWITCHED ON ONLY BY A PAID ORDER.
 *
 * Two halves, both proven here against every migration replayed into PGlite:
 *
 *   1. The database: a couple's own session cannot write any `concierge_*` column of their event — by UPDATE or by
 *      creating an event with it set — while an ordinary host edit still lands. The guard trigger keeps refusing
 *      even after the computed column-privilege baseline (20271005100000) is re-applied and grants the columns back.
 *   2. The server: `activateConciergeForPaidOrder` (the only writer, called from the paid-order activation map)
 *      switches it on for a paid `concierge_complete` order for that event, and refuses an unpaid order, an order
 *      for another event, and an order for another product.
 *
 * Same harness rules as tests/db/events-column-privileges.db.test.ts: the harness's post-replay blanket GRANT is
 * undone by re-executing the REAL migration files, the impersonated session is checked to really be
 * `authenticated`, and every refusal has a positive control beside it.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';

import { MIGRATIONS_DIR, createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { makeAdminClient } from './supabase-over-pglite'; // also installs the `server-only` shim

const BASELINE = '20271005100000_events_column_update_privileges.sql';
const THIS_FIX = '20271384778543_events_concierge_columns_service_role_only.sql';

let replay: ReplayResult;
let db: PGlite;
let hostUid: string;
let eventId: string;
let otherEventId: string;
let seq = 0;

async function setRole(role: string | null): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
  if (role) await db.exec(`SET ROLE ${role}`);
}
async function asHost(): Promise<void> {
  await setRole(null);
  await setAuthUid(db, hostUid);
  await setRole('authenticated');
}
async function asOwner(): Promise<void> {
  await setRole(null);
  await setAuthUid(db, null);
}
async function tryQuery(sql: string, params: unknown[] = []): Promise<string | null> {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return (e as Error).message ?? String(e);
  }
}
async function concierge(id: string): Promise<{ s: string | null; t: string | null; x: string | null }> {
  await asOwner();
  const r = await db.query<{ s: string | null; t: string | null; x: string | null }>(
    `SELECT concierge_status AS s, concierge_tier AS t, concierge_expires_at::text AS x FROM public.events WHERE event_id = $1`,
    [id],
  );
  return r.rows[0]!;
}
async function order(opts: { event: string; status: string; sku?: string }): Promise<string> {
  await asOwner();
  seq += 1;
  const r = await db.query<{ order_id: string }>(
    `INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code, service_key, status)
     VALUES ($1, $2, 'Setnayan AI', 1499, $3, $4, $5) RETURNING order_id`,
    [hostUid, opts.event, `CNCG${seq}${Date.now().toString(36).toUpperCase()}`, opts.sku ?? 'concierge_complete', opts.status],
  );
  return r.rows[0]!.order_id;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await asOwner();
  // The harness re-grants everything after the replay; re-run the real files so prod's privileges are what is tested.
  await db.exec(readFileSync(join(MIGRATIONS_DIR, BASELINE), 'utf8'));
  await db.exec(readFileSync(join(MIGRATIONS_DIR, THIS_FIX), 'utf8'));

  hostUid = (await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ('ai-host@example.com') RETURNING id`)).rows[0]!.id;
  for (const name of ['AI Event', 'Other Event']) {
    const id = (
      await db.query<{ event_id: string }>(
        `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
        [name],
      )
    ).rows[0]!.event_id;
    await db.query(
      `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`,
      [id, hostUid],
    );
    if (name === 'AI Event') eventId = id;
    else otherEventId = id;
  }
});

after(async () => {
  if (!db) return;
  await asOwner();
  await db.close?.();
});

test('META: the impersonated session is really `authenticated`', async () => {
  await asHost();
  const r = await db.query<{ cu: string }>(`SELECT current_user AS cu`);
  assert.equal(r.rows[0]!.cu, 'authenticated');
});

test('a couple cannot switch Setnayan AI on for their own event, while an ordinary edit still lands', async () => {
  await asHost();
  const refused = await tryQuery(
    `UPDATE public.events SET concierge_status = 'active', concierge_tier = 'complete',
            concierge_expires_at = now() + interval '1 year' WHERE event_id = $1`,
    [eventId],
  );
  assert.ok(refused, 'the concierge UPDATE was accepted');
  for (const col of ['concierge_status', 'concierge_tier', 'concierge_expires_at', 'concierge_activated_at']) {
    await asHost();
    const r = await db.query<{ u: boolean; i: boolean }>(
      `SELECT has_column_privilege('authenticated','public.events',$1,'UPDATE') AS u,
              has_column_privilege('authenticated','public.events',$1,'INSERT') AS i`,
      [col],
    );
    assert.equal(r.rows[0]!.u, false, `authenticated still holds UPDATE on ${col}`);
    assert.equal(r.rows[0]!.i, false, `authenticated still holds INSERT on ${col}`);
  }

  await asHost();
  const ok = await tryQuery(`UPDATE public.events SET display_name = 'Renamed' WHERE event_id = $1`, [eventId]);
  assert.equal(ok, null, `an ordinary host edit was refused: ${ok}`);
  assert.deepEqual(await concierge(eventId), { s: 'diy', t: null, x: null });
});

test('the guard trigger still refuses after the privilege baseline is re-applied and grants the columns back', async () => {
  await asOwner();
  await db.exec(readFileSync(join(MIGRATIONS_DIR, BASELINE), 'utf8'));
  await asHost();
  const granted = await db.query<{ u: boolean }>(
    `SELECT has_column_privilege('authenticated','public.events','concierge_status','UPDATE') AS u`,
  );
  assert.equal(granted.rows[0]!.u, true, 'precondition: the baseline re-grant must re-open the column for this test to mean anything');

  const refused = await tryQuery(`UPDATE public.events SET concierge_status = 'active' WHERE event_id = $1`, [eventId]);
  assert.match(refused ?? '', /set only when Setnayan AI is paid for/);
  const refusedInsert = await tryQuery(
    `INSERT INTO public.events (display_name, event_type, concierge_status, concierge_tier) VALUES ('X', 'birthday', 'active', 'complete')`,
  );
  assert.match(refusedInsert ?? '', /set only when Setnayan AI is paid for/);
  const okInsert = await tryQuery(`INSERT INTO public.events (display_name, event_type) VALUES ('Plain new event', 'birthday')`);
  assert.equal(okInsert, null, `creating an ordinary event was refused: ${okInsert}`);
  assert.equal((await concierge(eventId)).s, 'diy');

  // Put prod's privileges back for the rest of the file.
  await asOwner();
  await db.exec(readFileSync(join(MIGRATIONS_DIR, THIS_FIX), 'utf8'));
});

test('activation refuses an order that is not paid, is for another event, or is another product', async () => {
  const { activateConciergeForPaidOrder } = await import('../../lib/concierge-activation.server');
  const admin = makeAdminClient(db);
  const unpaid = await order({ event: eventId, status: 'submitted' });
  const elsewhere = await order({ event: otherEventId, status: 'paid' });
  const otherSku = await order({ event: eventId, status: 'paid', sku: 'LIVE_STUDIO' });
  for (const orderId of [unpaid, elsewhere, otherSku]) {
    await asOwner();
    const r = await activateConciergeForPaidOrder(admin, { eventId, orderId });
    assert.equal(r.status, 'not_paid', orderId);
  }
  await asOwner();
  assert.equal((await activateConciergeForPaidOrder(admin, { eventId, orderId: '00000000-0000-0000-0000-000000000000' })).status, 'not_paid');
  assert.deepEqual(await concierge(eventId), { s: 'diy', t: null, x: null });
});

test('a paid Setnayan AI order switches it on for its event', async () => {
  const { activateConciergeForPaidOrder } = await import('../../lib/concierge-activation.server');
  const paid = await order({ event: eventId, status: 'paid' });
  await asOwner();
  const r = await activateConciergeForPaidOrder(makeAdminClient(db), { eventId, orderId: paid });
  assert.equal(r.status, 'activated');
  const after = await concierge(eventId);
  assert.equal(after.s, 'active');
  assert.equal(after.t, 'complete');
  assert.ok(after.x, 'an expiry is stamped');
});

test('no server action can switch Setnayan AI on', () => {
  assert.equal(existsSync(join(process.cwd(), 'app/dashboard/(account)/profile/concierge/actions.ts')), false);
  const src = readFileSync(join(process.cwd(), 'lib/concierge-activation.server.ts'), 'utf8');
  assert.match(src, /^import 'server-only';/m);
  assert.equal(/^\s*['"]use server['"]/m.test(src), false, 'not a server-action file');
  const hook = readFileSync(join(process.cwd(), 'lib/sku-activation.ts'), 'utf8');
  assert.match(hook, /activateConciergeForPaidOrder\(ctx\.admin,/);
});
