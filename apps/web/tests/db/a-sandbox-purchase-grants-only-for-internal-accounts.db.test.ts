/**
 * 🧪 AN APP STORE SANDBOX PURCHASE GRANTS ONLY FOR AN INTERNAL ACCOUNT — the couple path, against the REPLAYED schema
 * with the REAL modules (lib/iap/fulfil.server.ts, lib/iap/notifications.server.ts, lib/sku-activation.ts).
 *
 * The fixture transactions are signed as `environment: 'Sandbox'` by the test chain (lib/iap/apple-jws.fixture.json).
 * With `VERCEL_ENV=production` set, a Sandbox purchase by a non-internal account mints no order, no payment and no
 * feature, and answers `test` (settled, so the phone finishes it); the intent row records it. An internal account's
 * Sandbox purchase (App Review's demo account, TestFlight testers) still lands as a paid, activated order.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { makeAdminClient } from './supabase-over-pglite';
import { FIXTURE_ROOTS, FIXTURE_TOKENS, fixtureJws } from '../../lib/iap/apple-jws-fixture';
import { verifyAppleTransaction } from '../../lib/iap/apple-transaction';
import { iapProductForDelivery } from '../../lib/iap/products-delivery';

let replay: ReplayResult;
let db: PGlite;
let admin: SupabaseClient;
let fulfil: typeof import('../../lib/iap/fulfil.server');
let notify: typeof import('../../lib/iap/notifications.server');
let seq = 0;
const vercelEnvBefore = process.env.VERCEL_ENV;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  admin = makeAdminClient(db);
  fulfil = await import('../../lib/iap/fulfil.server');
  notify = await import('../../lib/iap/notifications.server');
  process.env.VERCEL_ENV = 'production';
});
after(async () => {
  if (vercelEnvBefore === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = vercelEnvBefore;
  await db?.close();
});

async function newCouple(internal: boolean): Promise<{ userId: string; eventId: string }> {
  const n = seq++;
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`sandbox-${n}@example.test`],
  );
  const userId = u.rows[0]!.id;
  if (internal) await setInternal(userId, true);
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, slug) VALUES ('Maria & Jose', 'birthday', $1) RETURNING event_id`,
    [`sandbox-${n}`],
  );
  const eventId = e.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [
    eventId,
    userId,
  ]);
  return { userId, eventId };
}

async function setInternal(userId: string, value: boolean): Promise<void> {
  await db.query(`UPDATE public.users SET is_internal = $2 WHERE user_id = $1`, [userId, value]);
  const r = await db.query<{ is_internal: boolean }>(`SELECT is_internal FROM public.users WHERE user_id = $1`, [userId]);
  assert.equal(r.rows[0]?.is_internal, value, 'the test must be able to set is_internal');
}

async function intent(token: string, userId: string, eventId: string, productId: string): Promise<void> {
  const p = iapProductForDelivery(productId)!;
  await db.query(
    `INSERT INTO public.app_store_purchases (app_account_token, user_id, event_id, product_id, service_key)
     VALUES ($1, $2, $3, $4, $5)`,
    [token, userId, eventId, p.productId, p.serviceKey],
  );
}

function tx(key: string) {
  const v = verifyAppleTransaction(fixtureJws(key), FIXTURE_ROOTS);
  assert.ok(v.ok, `fixture ${key} must verify against the test root`);
  assert.equal(v.tx.environment, 'Sandbox', 'the fixtures are Sandbox transactions');
  return v.tx;
}

const ordersFor = async (eventId: string) =>
  (await db.query<{ order_id: string; status: string }>(`SELECT order_id, status FROM public.orders WHERE event_id = $1`, [eventId]))
    .rows;

test('REFUSED: a non-internal account’s Sandbox purchase mints no order and grants nothing; the intent records it', async () => {
  const { userId, eventId } = await newCouple(false);
  await intent(FIXTURE_TOKENS.papic, userId, eventId, 'com.setnayan.app.papic_credits_500');

  const out = await fulfil.fulfilAppleTransaction(admin, tx('txPapic'), { expectUserId: userId });
  assert.deepEqual(out, { status: 'test' });
  assert.deepEqual(await ordersFor(eventId), []);
  const grants = await db.query(`SELECT 1 FROM public.papic_event_point_grants WHERE event_id = $1 AND order_id IS NOT NULL`, [eventId]);
  assert.equal(grants.rows.length, 0, 'no credits for a test purchase');
  const rec = await db.query<{ transaction_id: string; environment: string; order_id: string | null }>(
    `SELECT transaction_id, environment, order_id FROM public.app_store_purchases WHERE app_account_token = $1`,
    [FIXTURE_TOKENS.papic],
  );
  assert.deepEqual(rec.rows[0], { transaction_id: '2000000000000002', environment: 'Sandbox', order_id: null });

  // A repeat (Restore, the app's next launch) is still a test purchase.
  assert.deepEqual(await fulfil.fulfilAppleTransaction(admin, tx('txPapic')), { status: 'test' });
  assert.deepEqual(await ordersFor(eventId), []);
});

test('REFUSED: the same through App Store Server Notifications (no session)', async () => {
  const { userId, eventId } = await newCouple(false);
  await intent(FIXTURE_TOKENS.live, userId, eventId, 'com.setnayan.app.live_watch');
  const r = await notify.handleAppStoreNotification(admin, fixtureJws('notifOneTimeLive'), FIXTURE_ROOTS);
  assert.deepEqual(r, { http: 200, what: 'fulfil test' });
  assert.deepEqual(await ordersFor(eventId), []);
});

test('ALLOWED: an internal account’s Sandbox purchase (App Review demo account, TestFlight) is a paid, activated order', async () => {
  const { userId, eventId } = await newCouple(true);
  await intent(FIXTURE_TOKENS.pro, userId, eventId, 'com.setnayan.app.event_hub_pro');
  const out = await fulfil.fulfilAppleTransaction(admin, tx('txPro'), { expectUserId: userId });
  assert.equal(out.status, 'on', JSON.stringify(out));
  const orders = await ordersFor(eventId);
  assert.equal(orders.length, 1);
  assert.equal(orders[0]!.status, 'paid');
});

test('ALLOWED: once an admin marks the buyer internal, the recorded test purchase lands on its next delivery', async () => {
  const row = await db.query<{ user_id: string; event_id: string }>(
    `SELECT user_id, event_id FROM public.app_store_purchases WHERE app_account_token = $1`,
    [FIXTURE_TOKENS.papic],
  );
  const { user_id: userId, event_id: eventId } = row.rows[0]!;
  await setInternal(userId, true);
  const out = await fulfil.fulfilAppleTransaction(admin, tx('txPapic'), { expectUserId: userId });
  assert.equal(out.status, 'on', JSON.stringify(out));
  assert.equal((await ordersFor(eventId))[0]?.status, 'paid');
});
