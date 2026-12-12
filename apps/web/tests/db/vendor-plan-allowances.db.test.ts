/**
 * PLAN ALLOWANCES IN THE DATABASE — the two numbers SQL holds, against the TypeScript table, plus the included-branch
 * gate. Covers 20271307996183_supplier_plan_allowances_2026_11_04.
 *
 * Owner 2026-11-04 (DECISION_LOG "SUPPLIER PLAN ALLOWANCES" + "BRANCHES PER PLAN"), verbatim: *"waitlist 0,0,1,5"* ·
 * *"branches 0,0,3,10"*. Free·Verified / Solo / Pro / Ultra. (The Custom plan was retired 2026-11-06.)
 * Ultra trimmed the same day ("WITH TRIMMED ALLOWANCES"): waitlist 3, branches 6. Expectations read TIER_CAPS.
 * Owner 2026-11-22 "FINAL LADDER" (20271360033501): Pro and Ultra have NO branch limit — the database answers NULL and
 * the gate reads NULL as no limit; Free · Verified · Plus have none.
 *
 * 🔑 PARITY DERIVES FROM THE TYPESCRIPT SIDE (`TIER_CAPS`), so editing one side alone turns CI red.
 * 🔑 GRANDFATHERING is asserted, not assumed: a shop over its allowance keeps every live included branch, renames and
 *    cancels them freely, and is refused only the NEXT one.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
  VENDOR_TIERS,
  TIER_CAPS,
  type VendorTier,
} from '../../lib/vendor-tier-caps';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { acceptBranchForTest, giveShopARegistrationNumber } from './shop-registration-fixture';

let replay: ReplayResult;
let db: ReplayResult['db'];

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});

after(async () => {
  await db?.close();
});

let seq = 0;
const uniq = (label: string) => `${label}-${++seq}`;

async function newVendor(label: string, tier: VendorTier): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','vendor')) RETURNING id`,
    [`${uniq(label)}@allowances.test`],
  );
  const userId = u.rows[0]!.id;
  const existing = await db.query<{ vendor_profile_id: string }>(
    `SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`,
    [userId],
  );
  const vendorProfileId =
    existing.rows[0]?.vendor_profile_id ??
    (
      await db.query<{ vendor_profile_id: string }>(
        `INSERT INTO public.vendor_profiles (user_id, business_name, location_city)
         VALUES ($1, 'Allowance Test', 'Manila') RETURNING vendor_profile_id`,
        [userId],
      )
    ).rows[0]!.vendor_profile_id;
  await db.query(`UPDATE public.vendor_profiles SET tier_state = $2 WHERE vendor_profile_id = $1`, [vendorProfileId, tier]);
  await giveShopARegistrationNumber(db, vendorProfileId);
  return vendorProfileId;
}

async function addBranch(vendor: string, included: boolean): Promise<{ id: string | null; error: string | null }> {
  try {
    const r = await db.query<{ branch_id: string }>(
      `INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km, included_in_plan)
       VALUES ($1, $2, 'Cebu', 100, $3) RETURNING branch_id`,
      [vendor, uniq('branch'), included],
    );
    // One request at a time (owner 8 Dec 2026): each branch is accepted before the next one opens.
    await acceptBranchForTest(db, r.rows[0]!.branch_id);
    return { id: r.rows[0]!.branch_id, error: null };
  } catch (e) {
    return { id: null, error: String((e as Error).message) };
  }
}

test('vendor_tier_limit says exactly what TIER_CAPS says — waitlist and branches, every tier; no bookings-per-date key', async () => {
  for (const tier of VENDOR_TIERS) {
    const r = await db.query<{ wa: number; br: number | null; bpd: number | null }>(
      `SELECT public.vendor_tier_limit($1,'waitlist_acceptances') AS wa,
              public.vendor_tier_limit($1,'branches_included') AS br,
              public.vendor_tier_limit($1,'bookings_per_date_per_service') AS bpd`,
      [tier],
    );
    assert.equal(r.rows[0]!.wa, TIER_CAPS[tier].waitlistAcceptances, `${tier} waitlist`);
    // NULL = no limit, as TIER_CAPS' Infinity (Pro and Ultra since 2026-11-22).
    assert.equal(r.rows[0]!.br ?? Infinity, TIER_CAPS[tier].branchesIncluded, `${tier} branches`);
    // Owner 2026-11-18 (ruling 17): bookings per date are not a plan limit — the key answers NULL on every plan.
    assert.equal(r.rows[0]!.bpd, null, `${tier} bookings per date per service`);
  }
  const unknown = await db.query<{ br: number; bpd: number | null }>(
    `SELECT public.vendor_tier_limit(NULL,'branches_included') AS br,
            public.vendor_tier_limit(NULL,'bookings_per_date_per_service') AS bpd`,
  );
  assert.equal(unknown.rows[0]!.br, 0, 'an unknown tier reads as Free — no included branches');
  assert.equal(unknown.rows[0]!.bpd, null, 'no plan serves a bookings-per-date number');
});

test('Pro and Ultra add included branches with no limit (owner 2026-11-22)', async () => {
  for (const tier of ['pro', 'enterprise'] as const) {
    assert.equal(TIER_CAPS[tier].branchesIncluded, Infinity);
    const v = await newVendor(tier, tier);
    for (let i = 0; i < 12; i++) {
      const r = await addBranch(v, true);
      assert.equal(r.error, null, `${tier}: included branch ${i + 1} refused: ${r.error}`);
    }
  }
});

test('Free, Verified and Solo have no included branches', async () => {
  for (const tier of ['free', 'verified', 'solo'] as const) {
    const v = await newVendor(tier, tier);
    const r = await addBranch(v, true);
    assert.match(r.error ?? '', /included_branch_allowance/, `${tier} got a free branch`);
  }
});

test('a PAID branch (included_in_plan false) is never counted or refused here', async () => {
  const solo = await newVendor('solo-paid', 'solo');
  assert.equal((await addBranch(solo, false)).error, null);
});

test('cancelling an included branch frees its place; un-cancelling past the allowance is refused', async () => {
  // No plan counts branches today (0 or no limit), so the admin's own edit makes one: Plus with 2 (restored after).
  await db.query(`UPDATE public.vendor_plan_contents SET value = 2 WHERE plan = 'solo' AND key = 'branches_included'`);
  try {
    const solo = await newVendor('solo-cancel', 'solo');
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) ids.push((await addBranch(solo, true)).id!);
    assert.match((await addBranch(solo, true)).error ?? '', /included_branch_allowance/, 'a 3rd included branch was let in');
    await db.query(`UPDATE public.vendor_branches SET cancelled_at = NOW() WHERE branch_id = $1`, [ids[0]]);
    const again = await addBranch(solo, true);
    assert.equal(again.error, null, 'the freed place was not given back');
    await assert.rejects(
      db.query(`UPDATE public.vendor_branches SET cancelled_at = NULL WHERE branch_id = $1`, [ids[0]]),
      /included_branch_allowance/,
      'un-cancelling took a 3rd included branch',
    );
  } finally {
    await db.query(`UPDATE public.vendor_plan_contents SET value = 0 WHERE plan = 'solo' AND key = 'branches_included'`);
  }
});

test('a stored "no limit" row is honoured — the admin can set it, and the gate lets branches through', async () => {
  await db.query(`UPDATE public.vendor_plan_contents SET value = NULL WHERE plan = 'solo' AND key = 'branches_included'`);
  try {
    const r = await db.query<{ br: number | null }>(`SELECT public.vendor_tier_limit('solo','branches_included') AS br`);
    assert.equal(r.rows[0]!.br, null, 'a NULL row fell back to the code value');
    const solo = await newVendor('solo-nolimit', 'solo');
    for (let i = 0; i < 3; i++) assert.equal((await addBranch(solo, true)).error, null);
  } finally {
    await db.query(`UPDATE public.vendor_plan_contents SET value = 0 WHERE plan = 'solo' AND key = 'branches_included'`);
  }
});

test('GRANDFATHERED: a shop over a lowered allowance keeps its branches, edits them, and is refused only the next', async () => {
  const ent = await newVendor('ultra-down', 'enterprise');
  const ids: string[] = [];
  for (let i = 0; i < 5; i++) ids.push((await addBranch(ent, true)).id!);
  // Drop the plan underneath them (admin path — the downgrade guard is a separate concern, so write tier directly).
  await db.query(`ALTER TABLE public.vendor_profiles DISABLE TRIGGER USER`);
  try {
    await db.query(`UPDATE public.vendor_profiles SET tier_state = 'solo' WHERE vendor_profile_id = $1`, [ent]);
  } finally {
    await db.query(`ALTER TABLE public.vendor_profiles ENABLE TRIGGER USER`);
  }
  const live = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.vendor_branches
      WHERE parent_vendor_profile_id = $1 AND included_in_plan AND cancelled_at IS NULL`,
    [ent],
  );
  assert.equal(live.rows[0]!.n, 5, 'a lowered allowance removed a branch the shop already had');
  await db.query(`UPDATE public.vendor_branches SET branch_label = 'Renamed' WHERE branch_id = $1`, [ids[1]]);
  await db.query(`UPDATE public.vendor_branches SET cancelled_at = NOW() WHERE branch_id = $1`, [ids[2]]);
  const next = await addBranch(ent, true);
  assert.match(next.error ?? '', /included_branch_allowance/, 'an over-allowance shop added another included branch');
});
