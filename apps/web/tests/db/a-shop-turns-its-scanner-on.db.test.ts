/**
 * 🎟 A SHOP TURNS ITS SCANNER ON — B4 from the live walk (prod 9 Dec 2026: `supplier_scan_settings` had 0 rows, because
 * Toolkit › Scanner › Open never reached the Scanner's lines). The door is fixed in the app
 * (`app/vendor-dashboard/shop/the-scanner-door-opens-the-scanner.test.ts`); this holds the save it now reaches, run
 * EXACTLY as the shipped `supplierScan` op runs it, under the caller's own session (migration 20271320327933's RLS +
 * owner trigger; the stub line from 20271381536499):
 *
 *   1 · the shop's owner switches a service's scanner on → the row is written, filed under THEIR shop by the trigger;
 *       a change of mode and the stub line save over it (the same upsert + update the action sends);
 *   2 · an admin team member of the shop can do the same; an agent cannot (owner + admin only — the action's words);
 *   3 · another shop can neither write a row for this shop's service (even naming itself as the shop), nor change,
 *       blank the line of, or even read the shop's row.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];

async function asUser(uid: string): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
}

const F = { owner: '', admin: '', agent: '', other: '', shopVp: '', otherVp: '', cov: 0, cov2: 0 };

/** The action's `set_scanner` write: an upsert on the coverage — vendor_profile_id is never sent (the trigger fills it). */
async function setScanner(uid: string, cov: number, enabled: boolean, mode: string): Promise<void> {
  await asUser(uid);
  await db.query(
    `INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode, updated_by_user_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (coverage_id) DO UPDATE SET enabled = EXCLUDED.enabled, mode = EXCLUDED.mode, updated_by_user_id = EXCLUDED.updated_by_user_id`,
    [cov, enabled, mode, uid],
  );
}
/** The action's `set_stub_line` write (`saveStubLine`): an update that returns the rows it touched. */
async function setLine(uid: string, cov: number, line: string | null): Promise<number> {
  await asUser(uid);
  const r = await db.query(`UPDATE public.supplier_scan_settings SET stub_line = $2, updated_by_user_id = $3 WHERE coverage_id = $1 RETURNING coverage_id`, [
    cov,
    line,
    uid,
  ]);
  return r.rows.length;
}
async function row(cov: number): Promise<{ vendor_profile_id: string; enabled: boolean; mode: string; stub_line: string | null } | null> {
  await asOwner();
  const r = await db.query<{ vendor_profile_id: string; enabled: boolean; mode: string; stub_line: string | null }>(
    `SELECT vendor_profile_id, enabled, mode, stub_line FROM public.supplier_scan_settings WHERE coverage_id = $1`,
    [cov],
  );
  return r.rows[0] ?? null;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await asOwner();
  const mkUser = async (email: string): Promise<string> =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
        [email],
      )
    ).rows[0]!.id;
  F.owner = await mkUser('owner@scanner-on.test');
  F.admin = await mkUser('admin@scanner-on.test');
  F.agent = await mkUser('agent@scanner-on.test');
  F.other = await mkUser('other@scanner-on.test');

  const profile = async (uid: string, name: string): Promise<string> =>
    (
      await db.query<{ vendor_profile_id: string }>(
        `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
         VALUES ($1,$2,'Manila',ARRAY['photo_booth']::text[],'verified', NOW(), 'verified') RETURNING vendor_profile_id`,
        [uid, name],
      )
    ).rows[0]!.vendor_profile_id;
  const coverage = async (vp: string, canonical: string): Promise<number> =>
    Number((await db.query<{ id: string }>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1,$2) RETURNING id`, [vp, canonical])).rows[0]!.id);
  F.shopVp = await profile(F.owner, 'Sample Booth');
  F.otherVp = await profile(F.other, 'Another Booth');
  F.cov = await coverage(F.shopVp, 'photo_booth');
  F.cov2 = await coverage(F.shopVp, 'catering');
  await coverage(F.otherVp, 'photo_booth');
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin')`, [F.shopVp, F.admin]);
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'agent')`, [F.shopVp, F.agent]);
});

after(async () => {
  await replay?.db.close();
});

test('1 · the owner switches the scanner on: the row is written under their shop, and a mode change and the stub line save over it', async () => {
  assert.equal(await row(F.cov), null, 'nothing saved yet (as in prod before the fix)');
  await setScanner(F.owner, F.cov, true, 'once');
  assert.deepEqual(await row(F.cov), { vendor_profile_id: F.shopVp, enabled: true, mode: 'once', stub_line: null });
  await setScanner(F.owner, F.cov, true, 'ordered_received');
  assert.equal(await setLine(F.owner, F.cov, 'Smile wide!'), 1);
  assert.deepEqual(await row(F.cov), { vendor_profile_id: F.shopVp, enabled: true, mode: 'ordered_received', stub_line: 'Smile wide!' });
  // The owner reads their own setting back (the Scanner's lines are read under the shop's own session).
  await asUser(F.owner);
  const mine = await db.query(`SELECT coverage_id FROM public.supplier_scan_settings WHERE vendor_profile_id = $1`, [F.shopVp]);
  assert.equal(mine.rows.length, 1);
});

test('2 · an admin team member can save it too; an agent cannot', async () => {
  await setScanner(F.admin, F.cov2, true, 'once');
  assert.equal(await setLine(F.admin, F.cov2, 'Merienda at 3'), 1);
  assert.deepEqual(await row(F.cov2), { vendor_profile_id: F.shopVp, enabled: true, mode: 'once', stub_line: 'Merienda at 3' });
  await setScanner(F.admin, F.cov2, false, 'once');
  assert.equal((await row(F.cov2))?.enabled, false);

  await assert.rejects(setScanner(F.agent, F.cov2, true, 'once'), /row-level security/);
  assert.equal(await setLine(F.agent, F.cov2, 'Not mine'), 0);
  assert.deepEqual(await row(F.cov2), { vendor_profile_id: F.shopVp, enabled: false, mode: 'once', stub_line: 'Merienda at 3' });
});

test('3 · another shop cannot write, change, blank or read this shop’s setting', async () => {
  const before = await row(F.cov);
  // Insert-or-update for this shop's service: the trigger files it under the service's own shop, so RLS refuses it.
  await assert.rejects(setScanner(F.other, F.cov, false, 'once'), /row-level security/);
  // Naming itself as the shop changes nothing: the trigger overwrites it from the coverage.
  await asUser(F.other);
  await assert.rejects(
    db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, vendor_profile_id, enabled) VALUES ($1, $2, TRUE)`, [F.cov2, F.otherVp]),
    /row-level security|duplicate key/,
  );
  const u = await db.query(`UPDATE public.supplier_scan_settings SET enabled = FALSE WHERE coverage_id = $1 RETURNING 1`, [F.cov]);
  assert.equal(u.rows.length, 0);
  assert.equal(await setLine(F.other, F.cov, null), 0);
  await asUser(F.other);
  const seen = await db.query(`SELECT 1 FROM public.supplier_scan_settings WHERE coverage_id IN ($1, $2)`, [F.cov, F.cov2]);
  assert.equal(seen.rows.length, 0, 'another shop read this shop’s scanner settings');
  assert.deepEqual(await row(F.cov), before);
});
