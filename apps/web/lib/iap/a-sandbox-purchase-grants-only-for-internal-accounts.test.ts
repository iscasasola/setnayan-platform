/**
 * 🧪 AN APP STORE SANDBOX PURCHASE GRANTS ONLY FOR AN INTERNAL ACCOUNT (lib/iap/sandbox-grant.ts).
 *
 * The pure rule, then the shop-plan door (lib/iap/supplier-subscription.server.ts) with a service-role double: on a
 * deployed build a Sandbox plan purchase for a shop whose owner is not internal calls NO applier and answers "test";
 * an internal owner's still switches the plan on; a Production purchase never reads `is_internal` at all. The couple
 * path (lib/iap/fulfil.server.ts) is proved against the replayed schema in
 * tests/db/a-sandbox-purchase-grants-only-for-internal-accounts.db.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isDeployedBuild, sandboxMayGrant } from './sandbox-grant';
import { readAppleSubscriptionTransaction } from './apple-subscription';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}
const srv = () => import('./supplier-subscription.server');

const SHOP = '11111111-1111-4111-8111-111111111111';
const OWNER = '33333333-3333-4333-8333-333333333333';
const TOKEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

test('the rule: Production always grants; Sandbox grants off a deployed build, and on one only for an internal account', () => {
  assert.equal(sandboxMayGrant({ environment: 'Production', deployed: true, internal: false }), true);
  assert.equal(sandboxMayGrant({ environment: 'Sandbox', deployed: false, internal: false }), true);
  assert.equal(sandboxMayGrant({ environment: 'Sandbox', deployed: true, internal: false }), false);
  assert.equal(sandboxMayGrant({ environment: 'Sandbox', deployed: true, internal: true }), true);
});

test('a deployed build: Vercel production, a Vercel preview, or any production bundle', () => {
  assert.equal(isDeployedBuild({ VERCEL_ENV: 'production' }), true);
  assert.equal(isDeployedBuild({ VERCEL_ENV: 'preview' }), true);
  assert.equal(isDeployedBuild({ NODE_ENV: 'production' }), true);
  assert.equal(isDeployedBuild({ NODE_ENV: 'development' }), false);
  assert.equal(isDeployedBuild({}), false);
});

function planTx(environment: 'Sandbox' | 'Production') {
  const read = readAppleSubscriptionTransaction({
    transactionId: 'tx-1',
    originalTransactionId: 'orig-1',
    bundleId: 'com.setnayan.app',
    productId: 'com.setnayan.app.supplier_pro_monthly',
    type: 'Auto-Renewable Subscription',
    inAppOwnershipType: 'PURCHASED',
    appAccountToken: TOKEN,
    environment,
    purchaseDate: Date.parse('2026-11-22T00:00:00Z'),
    expiresDate: Date.parse('2026-12-22T00:00:00Z'),
    price: 4_990_000,
    currency: 'PHP',
  });
  assert.ok(read.ok);
  return read.tx;
}

function fakeAdmin(ownerInternal: boolean) {
  const reads: string[] = [];
  const rpcs: string[] = [];
  const admin = {
    from(table: string) {
      reads.push(table);
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => {
          if (table === 'vendor_app_store_subscriptions') return { data: null, error: null };
          if (table === 'vendor_app_store_plan_tokens') return { data: { vendor_profile_id: SHOP }, error: null };
          if (table === 'vendor_profiles') return { data: { user_id: OWNER }, error: null };
          if (table === 'users') return { data: { is_internal: ownerInternal }, error: null };
          throw new Error(`unexpected table ${table}`);
        },
      };
      return chain;
    },
    async rpc(fn: string) {
      rpcs.push(fn);
      return { data: { on: true }, error: null };
    },
  };
  return { admin: admin as unknown as SupabaseClient, reads, rpcs };
}

async function withEnv<T>(vercelEnv: string | undefined, run: () => Promise<T>): Promise<T> {
  const before = process.env.VERCEL_ENV;
  if (vercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = vercelEnv;
  try {
    return await run();
  } finally {
    if (before === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = before;
  }
}

const quiet = async () => undefined;

test('REFUSED: a Sandbox plan purchase for a shop whose owner is not internal grants nothing on a deployed build', async () => {
  const { admin, rpcs } = fakeAdmin(false);
  const o = await withEnv('production', async () =>
    (await srv()).applySupplierPlanPeriod(admin, planTx('Sandbox'), 'SUBSCRIBED', null, quiet),
  );
  assert.deepEqual(o, { status: 'refused', reason: 'sandbox_test', vendorId: SHOP });
  assert.deepEqual(rpcs, [], 'the plan applier must never be called');
});

test('ALLOWED: an internal owner’s Sandbox purchase (App Review, TestFlight) still switches the plan on', async () => {
  const { admin, rpcs } = fakeAdmin(true);
  const o = await withEnv('production', async () =>
    (await srv()).applySupplierPlanPeriod(admin, planTx('Sandbox'), 'SUBSCRIBED', null, quiet),
  );
  assert.deepEqual(o, { status: 'on', vendorId: SHOP });
  assert.deepEqual(rpcs, ['app_store_supplier_plan_apply']);
});

test('ALLOWED: a Production purchase never reads is_internal and switches the plan on', async () => {
  const { admin, rpcs, reads } = fakeAdmin(false);
  const o = await withEnv('production', async () =>
    (await srv()).applySupplierPlanPeriod(admin, planTx('Production'), 'SUBSCRIBED', null, quiet),
  );
  assert.deepEqual(o, { status: 'on', vendorId: SHOP });
  assert.deepEqual(rpcs, ['app_store_supplier_plan_apply']);
  assert.ok(!reads.includes('users'));
});

test('ALLOWED: off a deployed build (local, tests) a Sandbox purchase grants as before', async () => {
  const { admin, rpcs } = fakeAdmin(false);
  const o = await withEnv(undefined, async () =>
    (await srv()).applySupplierPlanPeriod(admin, planTx('Sandbox'), 'SUBSCRIBED', null, quiet),
  );
  assert.deepEqual(o, { status: 'on', vendorId: SHOP });
  assert.deepEqual(rpcs, ['app_store_supplier_plan_apply']);
});
