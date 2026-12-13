/**
 * AN ADMIN INVITES A SUPPLIER BY HAND — walked in SQL (migration `admin_invite_takes_a_phone_and_an_event`).
 *
 * Owner GO 13 Dec 2026 (via the controller): the owner gathers suppliers for free by inviting them from Admin.
 *   1. A name alone, or a name and a mobile, makes an admin invite: email is optional on Setnayan's own invite only.
 *   2. The invite can name the event it was made for; a phone and an event belong to admin invites only.
 *   3. A supplier who ALREADY runs a shop links it from the admin invite (the claim page's "I already have a shop" →
 *      finalize → `claim_ready_the_invited_shop`): their shop is kept, the staged one is folded in, the link is spent.
 *   4. 🔒 Only an admin makes, sees or resends one: a signed-in non-admin is refused by RLS.
 *
 * SABOTAGE (seen red, restored): put `email IS NOT NULL` back on the admin arm of the CHECK → test 1 fails · drop
 * `vendor_invites_phone_and_event_are_admin_only` → test 2 fails.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let n = 0;

async function setAuthRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole(null);
}
async function asUser(uid: string): Promise<void> {
  await asOwner();
  await setAuthUid(db, uid);
  await setAuthRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
}
async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
  await asOwner();
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
    [email, accountType],
  );
  return r.rows[0]!.id;
}

/** `createAdminVendorInvite`, statement for statement (service role): the staged shop, then the invite. */
async function adminInvites(
  adminUid: string,
  business: string,
  opts: { email?: string | null; phone?: string | null; eventId?: string | null } = {},
) {
  await asOwner();
  const staged = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, created_by_admin_user_id, business_name, contact_email, contact_phone, services, is_published, public_visibility)
     VALUES (NULL, $1, $2, $3, $4, ARRAY['caterer']::text[], FALSE, 'hidden') RETURNING vendor_profile_id AS id`,
    [adminUid, business, opts.email ?? null, opts.phone ?? null],
  );
  const token = `by-hand-${++n}-${Math.random().toString(36).slice(2)}`;
  const inv = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, contact_phone, event_id, business_name, service_category, claim_token,
        status, source, expires_at, claimed_vendor_profile_id)
     VALUES (NULL, $1, $2, $3, $4, $5, 'caterer', $6, 'pending', 'admin', now() + interval '90 days', $7)
     RETURNING invite_id AS id`,
    [adminUid, opts.email ?? null, opts.phone ?? null, opts.eventId ?? null, business, token, staged.rows[0]!.id],
  );
  return { token, stagedId: staged.rows[0]!.id, inviteId: inv.rows[0]!.id };
}

let adminUid: string;
let eventId: string;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  adminUid = await signUp('ops-by-hand@setnayan.test', 'customer');
  await asOwner();
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [adminUid]);
  await asOwner();
  const ev = await db.query<{ id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('Ana at seven', 'birthday') RETURNING event_id AS id`,
  );
  eventId = ev.rows[0]!.id;
});
after(async () => {
  await db?.close();
});

test('1 · a name alone, or a name and a mobile, makes an admin invite — email is optional on Setnayan\'s own invite', async () => {
  const bare = await adminInvites(adminUid, 'Name Only Lechon');
  const phoned = await adminInvites(adminUid, 'Mobile Only Florist', { phone: '+639171234567' });
  await asOwner();
  const r = await db.query<{ email: string | null; contact_phone: string | null }>(
    `SELECT email, contact_phone FROM public.vendor_invites WHERE invite_id = ANY($1::uuid[]) ORDER BY business_name`,
    [[bare.inviteId, phoned.inviteId]],
  );
  assert.deepEqual(
    r.rows.map((x) => [x.email, x.contact_phone]),
    [[null, '+639171234567'], [null, null]],
  );
  // Two invites with no email never collide on the one-live-invite-per-email index.
  await adminInvites(adminUid, 'Second Name Only');
});

test('1b · a couple\'s invite still needs its email', async () => {
  await asOwner();
  const ev = await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category) VALUES ($1, 'Couple Added', 'catering') RETURNING vendor_id AS id`,
    [eventId],
  );
  await assert.rejects(
    db.query(
      `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, email, business_name, claim_token, status, source, expires_at)
       VALUES ($1, $2, NULL, 'Couple Added', 'couple-no-email', 'pending', 'couple', now() + interval '90 days')`,
      [ev.rows[0]!.id, adminUid],
    ),
    /vendor_invites_source_vendor_consistency/,
  );
});

test('2 · an admin invite can name its event; a phone or an event on any other invite is refused', async () => {
  const { inviteId } = await adminInvites(adminUid, 'For The Wedding Band', { eventId });
  await asOwner();
  const r = await db.query<{ event_id: string }>(`SELECT event_id FROM public.vendor_invites WHERE invite_id = $1`, [inviteId]);
  assert.equal(r.rows[0]!.event_id, eventId);

  const ev = await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category) VALUES ($1, 'Couple Two', 'catering') RETURNING vendor_id AS id`,
    [eventId],
  );
  await assert.rejects(
    db.query(
      `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, email, contact_phone, business_name, claim_token, status, source, expires_at)
       VALUES ($1, $2, 'c2@example.ph', '+639170000000', 'Couple Two', 'couple-with-phone', 'pending', 'couple', now() + interval '90 days')`,
      [ev.rows[0]!.id, adminUid],
    ),
    /vendor_invites_phone_and_event_are_admin_only/,
  );
});

test('3 · a supplier who already runs a shop links it from a name-only admin invite: their shop is kept, the link spent', async () => {
  const { token, stagedId, inviteId } = await adminInvites(adminUid, 'Staged For Linking', { phone: '+639171112222' });
  // An existing supplier on another address, with a real shop (a name they typed).
  const uid = await signUp('already-running@example.ph', 'vendor');
  await asOwner();
  const own = await db.query<{ id: string }>(`SELECT vendor_profile_id AS id FROM public.vendor_profiles WHERE user_id = $1`, [uid]);
  await db.query(`UPDATE public.vendor_profiles SET business_name = 'My Real Catering' WHERE vendor_profile_id = $1`, [own.rows[0]!.id]);

  // The claim page's "I already have a shop" signs them in and lands on finalize: one call.
  const r = await db.query<{ id: string }>(`SELECT public.claim_ready_the_invited_shop($1, $2) AS id`, [uid, token]);
  assert.equal(r.rows[0]!.id, own.rows[0]!.id, 'the shop they already run was replaced');

  const shop = await db.query<{ business_name: string; contact_phone: string | null }>(
    `SELECT business_name, contact_phone FROM public.vendor_profiles WHERE vendor_profile_id = $1`,
    [own.rows[0]!.id],
  );
  assert.equal(shop.rows[0]!.business_name, 'My Real Catering', 'a name the supplier set was overwritten');
  assert.equal(shop.rows[0]!.contact_phone, '+639171112222', 'the admin\'s mobile did not fill the blank');
  const gone = await db.query(`SELECT 1 FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [stagedId]);
  assert.equal(gone.rows.length, 0, 'the staged shop was left behind');
  const inv = await db.query<{ status: string; claimed_by_user_id: string; claimed_vendor_profile_id: string }>(
    `SELECT status::text AS status, claimed_by_user_id, claimed_vendor_profile_id FROM public.vendor_invites WHERE invite_id = $1`,
    [inviteId],
  );
  assert.equal(inv.rows[0]!.status, 'claimed');
  assert.equal(inv.rows[0]!.claimed_by_user_id, uid);
  assert.equal(inv.rows[0]!.claimed_vendor_profile_id, own.rows[0]!.id);
});

test('4 · 🔒 only an admin makes, sees or resends an admin invite: a signed-in non-admin is refused', async () => {
  const { token } = await adminInvites(adminUid, 'Admins Only Invite', { phone: '+639173334444', eventId });
  const uid = await signUp('not-an-admin@example.ph', 'customer');
  await asUser(uid);
  await assert.rejects(
    db.query(
      `INSERT INTO public.vendor_invites (vendor_id, business_name, contact_phone, claim_token, status, source, expires_at)
       VALUES (NULL, 'Self Made', '+639175556666', 'self-made-1', 'pending', 'admin', now() + interval '90 days')`,
    ),
    /row-level security/,
  );
  const seen = await db.query(`SELECT 1 FROM public.vendor_invites WHERE claim_token = $1`, [token]);
  assert.equal(seen.rows.length, 0, 'a non-admin can read an admin invite, its mobile and its event');
  const resent = await db.query(
    `UPDATE public.vendor_invites SET expires_at = now() + interval '90 days', sent_at = now() WHERE claim_token = $1 RETURNING 1`,
    [token],
  );
  assert.equal(resent.rows.length, 0, 'a non-admin resent an admin invite');
  const audit = await db
    .query(
      `INSERT INTO public.admin_audit_log (action, target_table, actor_user_id) VALUES ('vendor_invite_created', 'vendor_invites', $1) RETURNING 1`,
      [uid],
    )
    .then(
      (r) => r.rows.length,
      () => 0,
    );
  assert.equal(audit, 0, 'a non-admin wrote an invite audit line');

  // The new columns carry the table's grants (exposure baseline, like `email` beside them); the ROW is what is
  // closed. Signed out, nothing is readable either.
  await asOwner();
  await setAuthRole('anon');
  await db.exec(`SET ROLE anon`);
  const anonSees = await db.query(`SELECT contact_phone, event_id FROM public.vendor_invites WHERE claim_token = $1`, [token]);
  assert.equal(anonSees.rows.length, 0, 'a signed-out visitor can read an admin invite\'s mobile and event');

  // The admin, signed in, sees it — the same row the list reads.
  await asUser(adminUid);
  const adminSees = await db.query(`SELECT 1 FROM public.vendor_invites WHERE claim_token = $1`, [token]);
  assert.equal(adminSees.rows.length, 1, 'the admin cannot read their own invite');
  await asOwner();
});
