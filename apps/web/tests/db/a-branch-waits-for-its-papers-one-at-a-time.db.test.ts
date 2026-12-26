/**
 * 🏬 OWNER 8 Dec 2026 — BRANCHES: PAPERS FIRST, ONE AT A TIME, NO LIMIT (specs DECISION_LOG 98710c0d + 3d7a9e9b).
 * Proved against the replayed schema (migration 20271381219862):
 *
 *   1. No branch opens until the main shop is verified (`vendor_branches_need_verified_shop`).
 *   2. One branch per shop that is not accepted yet — waiting, sent back or still a draft
 *      (`vendor_branches_one_request_at_a_time`) — whoever writes it.
 *   3. Delete request frees the next one; so does an accept.
 *   4. No writer — the server, an admin — sends or accepts a branch without its two papers
 *      (`vendor_branches_accept_needs_papers`).
 *   5. The review is Setnayan's: a supplier's own session cannot write it, nor delete an accepted branch; the papers
 *      are read by the shop's owner/admin and Setnayan only, and written by nobody's session.
 *
 * Every case asserts a VALUE or the exact refusal, never only a row count.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { acceptBranchForTest, giveShopARegistrationNumber } from './shop-registration-fixture';

let replay: ReplayResult;
let db: PGlite;
let n = 0;
const uniq = (p: string) => `${p}-${++n}-${Math.random().toString(36).slice(2, 7)}`;

async function setRole(role: string): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
}
async function reset(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await setRole('').catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  try {
    await setAuthUid(db, uid);
    await setRole('authenticated');
    await db.exec('SET ROLE authenticated');
    return await fn();
  } finally {
    await reset();
  }
}
async function asServer<T>(fn: () => Promise<T>): Promise<T> {
  try {
    await setRole('service_role');
    await db.exec('SET ROLE service_role');
    return await fn();
  } finally {
    await reset();
  }
}
async function mkUser(kind = 'vendor'): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
    [`${uniq('u')}@branch-rules.test`, kind],
  );
  return r.rows[0]!.id;
}
/** A Pro shop with a registration number; verified only when asked (the fixture verifies it). */
async function shop(opts: { verified: boolean }): Promise<{ id: string; owner: string }> {
  const owner = await mkUser();
  const id = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, tier_state)
       VALUES ($1, $2, 'Manila', 'pro')
       ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name, tier_state = EXCLUDED.tier_state
       RETURNING vendor_profile_id AS v`,
      [owner, uniq('Shop')],
    )
  ).rows[0]!.v;
  await db.query(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin') ON CONFLICT DO NOTHING`,
    [id, owner],
  );
  if (opts.verified) {
    await giveShopARegistrationNumber(db, id);
  } else {
    await db.query(
      `UPDATE public.vendor_profiles SET registration_number_raw = 'TEST-' || replace(vendor_profile_id::text, '-', '')
        WHERE vendor_profile_id = $1`,
      [id],
    );
  }
  return { id, owner };
}
async function addBranch(shopId: string): Promise<string> {
  const r = await db.query<{ b: string }>(
    `INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km, included_in_plan)
     VALUES ($1, $2, 'Cebu City', 200, TRUE) RETURNING branch_id AS b`,
    [shopId, uniq('Branch')],
  );
  return r.rows[0]!.b;
}
async function fileBothPapers(branchId: string): Promise<void> {
  await db.query(
    `INSERT INTO public.vendor_branch_papers (branch_id, vendor_profile_id, doc_uploads)
     SELECT branch_id, parent_vendor_profile_id,
            '{"mayors_permit":{"r2_key":"r2://vendor-verification/p.pdf"},"bir_2303":{"r2_key":"r2://vendor-verification/b.pdf"}}'::jsonb
       FROM public.vendor_branches WHERE branch_id = $1
     ON CONFLICT (branch_id) DO UPDATE SET doc_uploads = EXCLUDED.doc_uploads`,
    [branchId],
  );
}
async function stateOf(branchId: string): Promise<string | null> {
  const r = await db.query<{ s: string }>(`SELECT review_state AS s FROM public.vendor_branches WHERE branch_id = $1`, [branchId]);
  return r.rows[0]?.s ?? null;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await reset();
});
after(async () => {
  await db?.close();
});

test('1 · no branch before the main shop is verified — and the same shop, once verified, opens one', async () => {
  const s = await shop({ verified: false });
  await assert.rejects(addBranch(s.id), (e: { code?: string; message?: string }) => {
    assert.equal(e.code, '23514');
    assert.match(String(e.message), /once the main shop is verified/);
    return true;
  });
  await giveShopARegistrationNumber(db, s.id); // verifies it
  const b = await addBranch(s.id);
  assert.equal(await stateOf(b), 'draft', 'a new branch is born a draft, never live');
});

test('1b · a cancelled branch cannot come back while the shop is not verified', async () => {
  const s = await shop({ verified: true });
  const b = await addBranch(s.id);
  await db.query(`UPDATE public.vendor_branches SET cancelled_at = NOW() WHERE branch_id = $1`, [b]);
  await db.query(`UPDATE public.vendor_profiles SET verification_state = 'demoted' WHERE vendor_profile_id = $1`, [s.id]);
  await assert.rejects(
    db.query(`UPDATE public.vendor_branches SET cancelled_at = NULL WHERE branch_id = $1`, [b]),
    /once the main shop is verified/,
  );
});

test('2 · a second not-accepted branch is refused — draft, waiting and sent back alike, from any writer', async () => {
  const s = await shop({ verified: true });
  const first = await addBranch(s.id);
  const refused = /vendor_branches_one_request_at_a_time|duplicate key/;
  await assert.rejects(addBranch(s.id), refused, 'a second draft got in');

  await fileBothPapers(first);
  await asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'waiting', review_submitted_at = NOW() WHERE branch_id = $1`, [first]));
  assert.equal(await stateOf(first), 'waiting');
  await assert.rejects(addBranch(s.id), refused, 'a branch got in beside a waiting one');

  await asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'sent_back', review_reason = 'Blurry permit' WHERE branch_id = $1`, [first]));
  await assert.rejects(addBranch(s.id), refused, 'a branch got in beside a sent-back one');
  // …and the server cannot slip one past it either.
  await assert.rejects(
    asServer(() =>
      db.query(
        `INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km) VALUES ($1, 'X', 'X', 200)`,
        [s.id],
      ),
    ),
    refused,
  );

  // Accepted frees the place: the next one opens, and the shop has no count limit.
  await asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'accepted', reviewed_at = NOW(), review_reason = NULL WHERE branch_id = $1`, [first]));
  const second = await addBranch(s.id);
  assert.equal(await stateOf(second), 'draft');
});

test('3 · Delete request frees the next one, and takes its papers with it', async () => {
  const s = await shop({ verified: true });
  const req = await addBranch(s.id);
  await fileBothPapers(req);
  await assert.rejects(addBranch(s.id), /vendor_branches_one_request_at_a_time|duplicate key/);
  await asServer(() => db.query(`DELETE FROM public.vendor_branches WHERE branch_id = $1`, [req]));
  const papers = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.vendor_branch_papers WHERE branch_id = $1`, [req]);
  assert.equal(papers.rows[0]!.n, 0, 'the deleted request left its papers behind');
  const next = await addBranch(s.id);
  assert.equal(await stateOf(next), 'draft', 'deleting the request did not free the next one');
});

test('4 · no writer sends or accepts a branch without BOTH papers', async () => {
  const s = await shop({ verified: true });
  const b = await addBranch(s.id);
  const needs = (e: { code?: string; message?: string }) => {
    assert.equal(e.code, '23514');
    assert.match(String(e.message), /own Business Permit and BIR 2303/);
    return true;
  };
  await assert.rejects(asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'accepted' WHERE branch_id = $1`, [b])), needs);
  await assert.rejects(db.query(`UPDATE public.vendor_branches SET review_state = 'waiting' WHERE branch_id = $1`, [b]), needs);
  // One paper is not two.
  await db.query(
    `INSERT INTO public.vendor_branch_papers (branch_id, vendor_profile_id, doc_uploads)
     VALUES ($1, $2, '{"mayors_permit":{"r2_key":"r2://vendor-verification/p.pdf"}}'::jsonb)`,
    [b, s.id],
  );
  await assert.rejects(asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'accepted' WHERE branch_id = $1`, [b])), needs);
  // A Setnayan admin in their own session is held to it too.
  const admin = await mkUser('admin');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  assert.equal(await as(admin, async () => (await db.query<{ a: boolean }>(`SELECT public.is_admin() AS a`)).rows[0]!.a), true);
  // (An admin's own session holds no write policy on vendor_branches — the admin desk writes through the server — so
  // the row is not even reached; either way it is not accepted.)
  await as(admin, () => db.query(`UPDATE public.vendor_branches SET review_state = 'accepted' WHERE branch_id = $1`, [b])).catch((e: { code?: string }) => e.code === '42501' || needs(e));
  assert.equal(await stateOf(b), 'draft', 'an admin session accepted a branch with one paper');
  await fileBothPapers(b);
  await asServer(() => db.query(`UPDATE public.vendor_branches SET review_state = 'accepted' WHERE branch_id = $1`, [b]));
  assert.equal(await stateOf(b), 'accepted');
});

test('5 · the review is Setnayan’s: the supplier’s session cannot write it, nor delete an accepted branch', async () => {
  const s = await shop({ verified: true });
  const b = await as(s.owner, async () =>
    (
      await db.query<{ b: string }>(
        `INSERT INTO public.vendor_branches (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km, included_in_plan)
         VALUES ($1, 'Own', 'Cebu City', 200, TRUE) RETURNING branch_id AS b`,
        [s.id],
      )
    ).rows[0]!.b,
  );
  assert.equal(await stateOf(b), 'draft');
  await fileBothPapers(b);
  const asOwner = (state: string) =>
    as(s.owner, () => db.query(`UPDATE public.vendor_branches SET review_state = $2 WHERE branch_id = $1`, [b, state]));
  // The column is not a session's to write…
  await assert.rejects(asOwner('accepted'), /permission denied/);
  // …and the row's own rule refuses it too: proven with the column opened for these two writes only.
  await db.exec(`GRANT UPDATE (review_state) ON public.vendor_branches TO authenticated`);
  try {
    await assert.rejects(asOwner('accepted'), /Setnayan's to change/);
    await assert.rejects(asOwner('waiting'), /Setnayan's to change/);
  } finally {
    await db.exec(`REVOKE UPDATE (review_state) ON public.vendor_branches FROM authenticated`);
  }
  assert.equal(await stateOf(b), 'draft');
  // A rename stays the supplier's.
  await as(s.owner, () => db.query(`UPDATE public.vendor_branches SET branch_label = 'Renamed' WHERE branch_id = $1`, [b]));

  await acceptBranchForTest(db, b);
  await assert.rejects(as(s.owner, () => db.query(`DELETE FROM public.vendor_branches WHERE branch_id = $1`, [b])), /cancelled, never deleted/);
  assert.equal(await stateOf(b), 'accepted', 'an accepted branch was deleted from the supplier’s session');
  // Cancel still works for an accepted branch.
  await as(s.owner, () => db.query(`UPDATE public.vendor_branches SET cancelled_at = NOW() WHERE branch_id = $1`, [b]));
});

test('5b · the papers: the owner reads them, a helper and a stranger do not, and no session writes them', async () => {
  const s = await shop({ verified: true });
  const b = await addBranch(s.id);
  await fileBothPapers(b);
  const helper = await mkUser();
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'viewer')`, [s.id, helper]);
  const stranger = await mkUser();
  const count = (uid: string) =>
    as(uid, async () => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.vendor_branch_papers WHERE branch_id = $1`, [b])).rows[0]!.n);
  assert.equal(await count(s.owner), 1, 'the shop’s owner cannot read its branch’s papers');
  assert.equal(await count(helper), 0, 'a helper read the branch’s papers');
  assert.equal(await count(stranger), 0, 'a stranger read the branch’s papers');
  await assert.rejects(
    as(s.owner, () => db.query(`UPDATE public.vendor_branch_papers SET doc_uploads = '{}'::jsonb WHERE branch_id = $1`, [b])),
    /permission denied/,
  );
  // The papers check answers only the server: no signed-in session, the owner's included, can ask it about a branch.
  for (const uid of [s.owner, stranger]) {
    await assert.rejects(
      as(uid, () => db.query(`SELECT public.vendor_branch_papers_complete($1) AS ok`, [b])),
      /permission denied/,
      'a signed-in session can ask the papers check',
    );
  }
  assert.equal(
    (await asServer(() => db.query<{ ok: boolean }>(`SELECT public.vendor_branch_papers_complete($1) AS ok`, [b]))).rows[0]!.ok,
    true,
  );
  // The row's shop is always its branch's shop, whatever the writer says.
  const other = await shop({ verified: true });
  await db.query(`UPDATE public.vendor_branch_papers SET vendor_profile_id = $2 WHERE branch_id = $1`, [b, other.id]);
  const owner = await db.query<{ v: string }>(`SELECT vendor_profile_id AS v FROM public.vendor_branch_papers WHERE branch_id = $1`, [b]);
  assert.equal(owner.rows[0]!.v, s.id);
});
