'use server';

import { requireAdminCan } from '@/lib/admin/can.server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revokeAllSessions } from '@/lib/force-logout';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { emailTwoStepReset, resetTwoStepFor } from '@/lib/auth/two-step-reset.server';
import { RESET_ADMIN_TWO_STEP_ACTION, TWO_STEP_RESET_REASON_MIN, twoStepResetNeedsTwoAdmins } from '@/lib/two-admin-promise';
import { revokeHeldAppleSignIn } from '@/lib/apple-sign-in-store';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import { CleanupDeleteRefused, planCleanupDelete } from '@/lib/cleanup-delete-scope';
import { eraseUserAccount, type ErasureIo } from '@/lib/erasure/purge';
import {
  serializeTempPasswordFlash,
  TEMP_PASSWORD_FLASH_COOKIE,
} from '@/lib/account-erasure';
import { datetimeLocalToIso } from '@/lib/schedule';
import { emitNotification } from '@/lib/notification-emit';
import { compGiftNoticeBody } from '@/lib/comp-gift-notice';
import { COMP_GRANT_CO_REVIEW_PESOS } from '@/lib/rule-constants';
import { formatRetailValueCentavos } from '@/lib/comp-grants';
import { CUSTOMER_COMP_KIND, ERASE_WORD, eraseWordMatches, type CustomerCompPayload } from '@/lib/admin-help/person';

// TTL of the temp-password flash cookie (see TEMP_PASSWORD_FLASH_COOKIE) — a
// copy-it-now window, not a store.
const TEMP_PASSWORD_FLASH_TTL_SECONDS = 120;

/**
 * The RA 10173 erasure engine lives in `lib/erasure/purge.ts` — a module with no
 * `next/*` or `server-only` import, so `tests/db/erasure-completeness.db.test.ts`
 * can run the REAL purge against the REAL replayed schema. This file supplies
 * the side effects it deliberately does not import.
 *
 * Why the split matters here and not elsewhere: the purge is a list of column
 * and table names checked against nothing. That list drifted — `owner_email` was
 * never a column of `public.events`, so PostgREST rejected the whole owned-event
 * update and the birth data + photo-delivery credential it was meant to clear
 * were never cleared in production, invisibly, because best-effort logged the
 * failure and carried on. A purge you cannot execute in a test is a purge nobody
 * can check.
 */
function erasureIo(): ErasureIo {
  return {
    // Only `r2://bucket/key` refs are ever deleted; a legacy/external URL is
    // left (it may not even be ours). r2Delete is idempotent on a missing key.
    //
    // 🔒 AND ONLY WHEN THE OBJECT IS THE ROW'S OWN (2026-09-10). The purge hands
    // over the scope of the row it read the ref from; `planCleanupDelete` holds
    // the ref to that row's folder. Every column erasure reads is one its
    // subject could write, so without this a person could put a stranger's key
    // on their own row, ask to be erased, and have our admin client delete the
    // stranger's file. A refusal THROWS — the purge already wraps every call in
    // an audited catch, so the refusal lands in the erasure audit as a failure
    // row rather than vanishing.
    deleteStoredAsset: async (ref, scope) => {
      if (typeof ref !== 'string' || !ref.trim().startsWith('r2://')) return;
      const decision = planCleanupDelete(ref, scope);
      if (!decision.ok) throw new CleanupDeleteRefused(scope.label, decision.reason);
      await executeCleanupDelete(decision.target);
    },
    revokeAllSessions,
    // App Store 5.1.1(v): revoke the Sign in with Apple grant at Apple. Never
    // throws; the purge records every outcome (lib/erasure/purge.ts step 2b).
    revokeAppleSignIn: revokeHeldAppleSignIn,
  };
}

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    throw new Error('Forbidden');
  }
  return { adminUserId: user.id };
}

/**
 * "Add to team" / "Remove from team" on the Users list.
 *
 * ── ADDING SOMEONE TAKES TWO ADMINS (Vendor Agreement § 9.1) ────────────────
 * `is_team_member = TRUE` is an admin role — `isAdminProfile`
 * (lib/admin/admin-predicate.ts) admits it everywhere. § 9.1: "Promote a user
 * to any admin role" needs two admins. Until 2026-11-05 this button set the
 * flag with ONE admin; once the team pool (and `grant_team_pool`, its two-admin
 * path) was retired that day, the button was the only way in.
 *
 * So the two directions are deliberately different:
 *   ON  → opens a `grant_team_member` approval. Grants NOTHING here; the
 *         approvals dispatcher sets the flag after a different admin confirms.
 *   OFF → writes `false` at once, with one admin. Removing access must never
 *         wait on a quorum.
 *
 * `adding-a-team-member-takes-two-admins.test.ts` fails if this function
 * writes anything but `false` to the flag.
 */
export async function toggleTeamMember(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): team · escalated.
  await requireAdminCan('team', 'escalated');
  const targetUserId = formData.get('user_id');
  const desiredRaw = formData.get('desired');
  if (typeof targetUserId !== 'string' || typeof desiredRaw !== 'string') {
    throw new Error('Invalid input');
  }

  const admin = createAdminClient();

  if (desiredRaw === 'true') {
    await requestTeamMemberGrant(admin, { adminUserId, targetUserId });
    return;
  }

  // Capture the prior value so the audit row has clean before/after metadata.
  // Best-effort lookup — if the read fails we still proceed with the removal.
  const { data: prior } = await admin
    .from('users')
    .select('is_team_member, email')
    .eq('user_id', targetUserId)
    .maybeSingle();

  const { error } = await admin
    .from('users')
    .update({ is_team_member: false, updated_at: new Date().toISOString() })
    .eq('user_id', targetUserId);
  if (error) throw new Error(error.message);

  // Per CLAUDE.md 2026-05-12 § 9.1 admin discipline + System_Wiring_Map_2026-05-28
  // RED #3. Every admin mutation logs to admin_audit_log so the owner can
  // reconstruct who-did-what during pilot. Best-effort: audit failure logs to
  // console but does NOT roll back the toggle (matches the canonical pattern
  // at line 408 / 502 of this file).
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'user_team_member_toggle',
    target_id: targetUserId,
    actor_user_id: adminUserId,
    metadata: {
      target_email: prior?.email ?? null,
      before: prior?.is_team_member ?? null,
      after: false,
    },
  });
  if (auditErr) {
    console.error('[toggleTeamMember] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/users');
  revalidatePath('/admin/accounts');
}

/**
 * The ON half of toggleTeamMember: opens the § 9.1 approval and sets nothing.
 * The flag is written only by the approvals dispatcher (`grant_team_member`
 * in app/admin/approvals/actions.ts), after a DIFFERENT admin confirms.
 */
async function requestTeamMemberGrant(
  admin: ReturnType<typeof createAdminClient>,
  { adminUserId, targetUserId }: { adminUserId: string; targetUserId: string },
): Promise<never> {
  // Same hardening as requestPrivilegedGrant: nobody asks for their own access.
  if (targetUserId === adminUserId) {
    redirect(
      `/admin/users?error=${encodeURIComponent('You cannot add yourself to the team — ask another admin to start it.')}`,
    );
  }

  const { data: target, error: readErr } = await admin
    .from('users')
    .select('user_id, email, is_team_member')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (readErr) throw new Error(`Could not read that account: ${readErr.message}`);
  if (!target) throw new Error('No Setnayan account with that id');
  if (target.is_team_member) {
    revalidatePath('/admin/accounts');
    redirect(`/admin/users?grant_banner=${encodeURIComponent(`${target.email ?? 'That account'} is already on the team.`)}`);
  }

  // One pending request per person — a second press must not open a second
  // request that two different admins could each approve.
  const { data: alreadyPending, error: pendingErr } = await admin
    .from('admin_approval_requests')
    .select('approval_id')
    .eq('action_type', 'grant_team_member')
    .eq('target_user_id', targetUserId)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .limit(1)
    .maybeSingle();
  if (pendingErr) throw new Error(`Could not check for an open request: ${pendingErr.message}`);

  if (!alreadyPending) {
    const { error: insErr } = await admin.from('admin_approval_requests').insert({
      action_type: 'grant_team_member',
      target_user_id: targetUserId,
      rationale: 'Add to team (Setnayan HQ admin access), from the Users list.',
      initiated_by: adminUserId,
    });
    if (insErr) throw new Error(`Could not open the approval: ${insErr.message}`);

    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action: 'user_team_member_requested',
      target_id: targetUserId,
      actor_user_id: adminUserId,
      metadata: { target_email: target.email ?? null, status: 'pending_second_admin' },
    });
    if (auditErr) {
      console.error('[toggleTeamMember] request audit insert failed', auditErr.message);
    }
  }

  revalidatePath('/admin/approvals');
  revalidatePath('/admin/accounts');
  // Said out loud, because "nothing visibly happened" after pressing Add to
  // team would read as a broken button.
  const banner =
    `${target.email ?? 'That account'} is not on the team yet — adding someone makes them an admin, ` +
    'so a second admin must approve it in Approvals.';
  redirect(`/admin/users?grant_banner=${encodeURIComponent(banner)}`);
}

/**
 * Force sign-out — revoke ALL of a user's auth sessions on every device
 * (compromised-account remedy; see lib/force-logout.ts for the mechanism).
 * Protective, not destructive: no two-admin gate, but audit-logged like every
 * Setnayan HQ mutation. Guard: you cannot force sign-out yourself (use the
 * profile page's own "Sign out other devices" instead — this action would
 * kill the session you're acting from).
 */
export async function forceSignOutUser(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · escalated.
  await requireAdminCan('fraud', 'escalated');
  const targetUserId = formData.get('user_id');
  if (typeof targetUserId !== 'string' || targetUserId.length === 0) {
    throw new Error('Invalid input');
  }
  if (targetUserId === adminUserId) {
    redirect('/admin/users?error=Use+your+profile%27s+%22Sign+out+other+devices%22+for+your+own+account');
  }

  const admin = createAdminClient();
  const { data: prior } = await admin
    .from('users')
    .select('email')
    .eq('user_id', targetUserId)
    .maybeSingle();

  const result = await revokeAllSessions(targetUserId);
  if (!result.ok) {
    redirect(`/admin/users?error=${encodeURIComponent(result.error)}`);
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'user_force_sign_out',
    target_id: targetUserId,
    actor_user_id: adminUserId,
    metadata: {
      target_email: prior?.email ?? null,
      sessions_revoked: result.ok ? result.sessionsRevoked : null,
    },
  });
  if (auditErr) {
    console.error('[forceSignOutUser] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/users');
  redirect('/admin/users?signed_out=1');
}

/**
 * 🔑 RESET TWO-STEP SIGN-IN — a lost phone (plan #8879 § 4.1, PR 2b; owner GO 12 Dec 2026).
 *
 * From Admin › Accounts › the person ⋯. The admin types what they checked (plan Q6: the message came from the account
 * email; for a supplier, the name matches the verification ID on file).
 *   · never the admin's OWN account (they would be removing the step that protects this very console);
 *   · the person holds an admin role → a `reset_admin_two_step` approval; a SECOND admin runs it in Approvals
 *     (`twoStepResetNeedsTwoAdmins`, lib/two-admin-promise.ts). Nothing is removed here;
 *   · anyone else → removed at once by `resetTwoStepFor` (every authenticator, then signed out everywhere), one
 *     `mfa_reset` audit row, and an email to the person.
 */
export async function resetTwoStepSignIn(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  await requireAdminCan('fraud', 'escalated');
  const targetUserId = formData.get('user_id');
  const reasonRaw = formData.get('reason');
  if (typeof targetUserId !== 'string' || targetUserId.length === 0) throw new Error('Invalid input');
  const reason = typeof reasonRaw === 'string' ? reasonRaw.trim().slice(0, 500) : '';
  if (reason.length < TWO_STEP_RESET_REASON_MIN) {
    redirect(`/admin/users?error=${encodeURIComponent('Write what you checked before resetting two-step sign-in. Nothing was changed.')}`);
  }
  if (targetUserId === adminUserId) {
    redirect(`/admin/users?error=${encodeURIComponent('You cannot reset your own two-step sign-in. Ask another admin. Nothing was changed.')}`);
  }

  const admin = createAdminClient();
  const { data: target, error: readErr } = await admin
    .from('users')
    .select('user_id, email, is_internal, is_team_member, account_type')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (readErr) throw new Error(`Could not read that account: ${readErr.message}`);
  if (!target) throw new Error('No Setnayan account with that id');
  const who = target.email ?? 'That account';

  if (twoStepResetNeedsTwoAdmins(isAdminProfile(target))) {
    const { data: pending, error: pendingErr } = await admin
      .from('admin_approval_requests')
      .select('approval_id')
      .eq('action_type', RESET_ADMIN_TWO_STEP_ACTION)
      .eq('target_user_id', targetUserId)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .limit(1)
      .maybeSingle();
    if (pendingErr) throw new Error(`Could not check for an open request: ${pendingErr.message}`);
    if (!pending) {
      const { error: insErr } = await admin.from('admin_approval_requests').insert({
        action_type: 'reset_admin_two_step',
        target_user_id: targetUserId,
        rationale: reason,
        initiated_by: adminUserId,
      });
      if (insErr) throw new Error(`Could not open the approval: ${insErr.message}`);
      const { error: auditErr } = await admin.from('admin_audit_log').insert({
        action: 'mfa_reset_requested',
        target_id: targetUserId,
        actor_user_id: adminUserId,
        reason,
        metadata: { target_email: target.email ?? null, status: 'pending_second_admin' },
      });
      if (auditErr) console.error('[resetTwoStepSignIn] request audit insert failed', auditErr.message);
    }
    revalidatePath('/admin/approvals');
    revalidatePath('/admin/accounts');
    redirect(
      `/admin/users?grant_banner=${encodeURIComponent(`${who} is an admin, so a second admin must approve this reset in Approvals. Nothing was removed yet.`)}`,
    );
  }

  const result = await resetTwoStepFor(admin, targetUserId);
  if (!result.ok) {
    const words =
      result.reason === 'none'
        ? `${who} has no two-step sign-in or Face ID sign-in, so there was nothing to reset.`
        : `Two-step sign-in was not reset. ${result.error}`;
    redirect(`/admin/users?error=${encodeURIComponent(words)}`);
  }
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'mfa_reset',
    target_id: targetUserId,
    actor_user_id: adminUserId,
    reason,
    metadata: {
      target_email: target.email ?? null,
      factors_removed: result.factorsRemoved,
        passkeys_removed: result.passkeysRemoved,
      sessions_revoked: result.sessionsRevoked,
      sign_out_error: result.signOutError,
    },
  });
  if (auditErr) console.error('[resetTwoStepSignIn] audit log insert failed', auditErr.message);
  await emailTwoStepReset(target.email ?? null);
  revalidatePath('/admin/accounts');
  const signedOut = result.signOutError ? ` Signing them out failed (${result.signOutError}); use Sign out everywhere.` : '';
  redirect(`/admin/users?grant_banner=${encodeURIComponent(`Two-step sign-in reset for ${who}. They can set it up again.${signedOut}`)}`);
}

/**
 * Erase a user (RA 10173 right-to-erasure). Soft-deletes + anonymizes via
 * `eraseUserAccount` — no auth.users DELETE is issued (that used to throw on any
 * account with activity; see the helper's docstring). The original email is
 * freed for re-signup (the tombstone releases it); to also BLOCK re-use, call
 * `blacklistUser` instead.
 *
 * ⚠ THE FOREIGN-KEY REASON FOR NOT DELETING IS GONE AS OF 2026-08-02, AND THIS
 * FUNCTION STILL DOES NOT DELETE — on purpose. Two sweeps gave all 48 refusing
 * FKs a written verdict, and exactly one still refuses (order_refunds
 * — see tests/db/user-delete-refusing-fks.baseline.txt; vendor_contract_signatures
 * and supplies_orders were the other two until both tables were DROPPED on
 * 2026-09-18 — migrations 20271234094457 and
 * 20271234329420_drop_retired_token_wallet_supplies_vertical). So a hard delete would now
 * succeed for most accounts. It is still the wrong operation: erasure's
 * obligation is to destroy the PERSONAL data, not the business records, and
 * anonymize-and-retain does exactly that while a DELETE would take the
 * transactional history with it. Do not "fix" this to call auth.admin.deleteUser
 * on the strength of the FKs now being clear — that is a different decision, and
 * a DPO one. The only real DELETE in the app is the abandoned-anon-draft sweep
 * (lib/anon-draft-sweep.ts), where the subject has no business records at all.
 *
 * Safety guards:
 * - Cannot delete yourself
 * - Cannot delete is_internal accounts (owner / § 10a)
 */
export async function deleteUser(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): deletions · escalated.
  await requireAdminCan('deletions', 'escalated');
  const targetUserId = formData.get('user_id');
  if (typeof targetUserId !== 'string') throw new Error('Invalid input');
  if (targetUserId === adminUserId) {
    throw new Error('You cannot delete your own account from this page');
  }
  // The typed word (owner 11 Dec 2026, ADMIN FIND AND HELP ANYONE): erasing cannot be undone, so the sheet asks for
  // it and the server checks it again — a post without it erases nothing.
  if (!eraseWordMatches(formData.get('typed'))) {
    throw new Error(`Type ${ERASE_WORD} to erase this account. Nothing was erased.`);
  }

  const admin = createAdminClient();
  // A8·D-2: FAILS CLOSED — an unread target is refused, never erased as
  // "not internal" (lib/erasure/purge.ts has no internal check of its own).
  const { data: target, error: targetErr } = await admin
    .from('users')
    .select('is_internal')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (targetErr || !target) {
    throw new Error('Couldn’t check the account just now. Nothing was erased. Refresh and try again.');
  }
  if (target.is_internal) {
    throw new Error('Cannot delete an internal account');
  }

  const { publicSlug } = await eraseUserAccount(admin, targetUserId, adminUserId, erasureIo());

  revalidatePath('/admin/users');
  // The anonymize nulls users.slug, but /u/[slug] is a cached public page — it
  // would keep serving the erased profile until its own revalidation window
  // expired. (The EVENT site at /[slug] is shared with the co-partner and is
  // deliberately not invalidated here; see the DPO note in the PR.)
  if (publicSlug) revalidatePath(`/u/${publicSlug}`);
}

/**
 * Erase a user (RA 10173) AND add their email to the permanent blacklist so the
 * signup server action rejects it. Same soft-delete + anonymize as `deleteUser`
 * (via `eraseUserAccount`), but the blacklist row captured here keeps the
 * original address blocked even though the tombstone frees it in auth. Reverse
 * with `unblacklistEmail`.
 *
 * Safety guards:
 * - Cannot blacklist yourself
 * - Cannot blacklist is_internal accounts
 */
export async function blacklistUser(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · escalated.
  await requireAdminCan('fraud', 'escalated');
  const targetUserId = formData.get('user_id');
  const reasonRaw = formData.get('reason');
  if (typeof targetUserId !== 'string') throw new Error('Invalid input');
  if (targetUserId === adminUserId) {
    throw new Error('You cannot blacklist your own account from this page');
  }

  const admin = createAdminClient();
  const { data: target } = await admin
    .from('users')
    .select('is_internal, email')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (!target) throw new Error('User not found');
  if (target.is_internal) {
    throw new Error('Cannot blacklist an internal account');
  }
  if (!target.email) {
    throw new Error('User has no email to blacklist');
  }

  const reason =
    typeof reasonRaw === 'string' && reasonRaw.trim().length > 0
      ? reasonRaw.trim()
      : null;

  // Insert blacklist row FIRST — capturing the ORIGINAL email BEFORE erasure
  // tombstones it — so a failure here doesn't leave the user erased but not
  // blacklisted. Duplicate-key just means the email is already blacklisted —
  // proceed to erase anyway.
  const { error: bError } = await admin.from('blacklisted_emails').insert({
    email: target.email.toLowerCase(),
    reason,
    blacklisted_by_user_id: adminUserId,
  });
  if (bError && !bError.message.toLowerCase().includes('duplicate')) {
    throw new Error(bError.message);
  }

  const { publicSlug } = await eraseUserAccount(admin, targetUserId, adminUserId, erasureIo());

  revalidatePath('/admin/users');
  if (publicSlug) revalidatePath(`/u/${publicSlug}`);
}

/**
 * Remove an email from the blacklist so it can be used to sign up again.
 * The associated account was erased (soft-deleted + anonymized) at blacklist
 * time and its auth email tombstoned, so the original address is free — this
 * only clears the blacklist gate at the signup action.
 */
export async function unblacklistEmail(formData: FormData) {
  await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · escalated.
  await requireAdminCan('fraud', 'escalated');
  const blacklistId = formData.get('blacklist_id');
  if (typeof blacklistId !== 'string') throw new Error('Invalid input');

  const admin = createAdminClient();
  const { error } = await admin
    .from('blacklisted_emails')
    .delete()
    .eq('id', blacklistId);
  if (error) throw new Error(error.message);

  revalidatePath('/admin/users');
}

/**
 * Generates a 12-char temporary password (no ambiguous chars like 0/O/1/l),
 * sets it on the target account via the admin API, and redirects with the
 * temp password in a short-TTL httpOnly cookie (NOT the URL) so the admin can
 * copy + share it without the secret leaking into request logs or history.
 *
 * Useful when Supabase's outbound email isn't wired (no Resend SMTP yet)
 * and a user can't reset their own password. Internal/team-pool only.
 */
export async function resetUserPassword(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): help · basic.
  await requireAdminCan('help', 'basic');
  const targetUserId = formData.get('user_id');
  if (typeof targetUserId !== 'string') {
    throw new Error('Invalid input');
  }

  const tempPassword = generateTempPassword();

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('users')
    .select('email')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (!existing?.email) {
    throw new Error('User not found');
  }

  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    password: tempPassword,
  });
  if (error) throw new Error(error.message);

  // Per CLAUDE.md 2026-05-12 § 9.1 admin discipline + System_Wiring_Map_2026-05-28
  // RED #3. Every admin mutation logs to admin_audit_log so the owner can
  // reconstruct who-did-what during pilot. We intentionally do NOT include the
  // temp password in the audit row — only the fact that a reset happened. The
  // temp password rides a short-TTL httpOnly cookie (set below) to the surface
  // that renders it, NOT a URL, and is never persisted server-side.
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'user_password_reset',
    target_id: targetUserId,
    actor_user_id: adminUserId,
    metadata: {
      target_email: existing.email,
    },
  });
  if (auditErr) {
    console.error('[resetUserPassword] audit log insert failed', auditErr.message);
  }

  // Deliver the temp password + email via a short-TTL httpOnly cookie instead of
  // the URL. Putting them in `?temp_password=…&for_email=…` (the old behaviour)
  // wrote plaintext credentials + the account email into Vercel/edge request
  // logs and the admin's browser history. The cookie is httpOnly (page JS can
  // never read it), path-scoped to /admin, and expires in ~2 minutes — a
  // copy-it-now flash the admin surface reads server-side and renders once.
  const jar = await cookies();
  jar.set(
    TEMP_PASSWORD_FLASH_COOKIE,
    serializeTempPasswordFlash({ password: tempPassword, email: existing.email }),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/admin',
      maxAge: TEMP_PASSWORD_FLASH_TTL_SECONDS,
    },
  );

  revalidatePath('/admin/users');
  redirect('/admin/users');
}

function generateTempPassword(): string {
  // Drop visually ambiguous chars (0, O, 1, I, l) so the password is easy to
  // dictate over the phone if needed.
  const alphabet =
    'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(12);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => alphabet[b % alphabet.length])
    .join('');
}

/**
 * Manually confirm a user's email — useful when Supabase's outbound email
 * doesn't arrive (rate limit, spam folder, misconfigured SMTP, etc.).
 * Internal/team-pool only.
 */
export async function confirmUserEmail(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): help · basic.
  await requireAdminCan('help', 'basic');
  const targetUserId = formData.get('user_id');
  if (typeof targetUserId !== 'string') {
    throw new Error('Invalid input');
  }

  const admin = createAdminClient();

  // Capture the target email for the audit row before the auth-side mutation.
  const { data: existing } = await admin
    .from('users')
    .select('email')
    .eq('user_id', targetUserId)
    .maybeSingle();

  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    email_confirm: true,
  });
  if (error) throw new Error(error.message);

  // Per CLAUDE.md 2026-05-12 § 9.1 admin discipline + System_Wiring_Map_2026-05-28
  // RED #3. Every admin mutation logs to admin_audit_log so the owner can
  // reconstruct who-did-what during pilot. Manual email confirmation is
  // particularly worth auditing — it bypasses the standard verification loop.
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'user_email_confirm',
    target_id: targetUserId,
    actor_user_id: adminUserId,
    metadata: {
      target_email: existing?.email ?? null,
    },
  });
  if (auditErr) {
    console.error('[confirmUserEmail] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/users');
}

/**
 * Where an `issueCompGrant` form came from, for the optional `return_to`
 * field. Allowlist, not a bare passthrough — mirrors
 * app/admin/vendors/actions.ts's `wantsGiftsReturn` / free-windows-actions.ts's
 * `RETURN_TARGETS`, so a form field can never become an open redirect.
 * `/admin/gifts` is the only surface that posts here besides `/admin/users`
 * (this action's own page) and `/admin/accounts?tab=users` (which does not
 * set this field, so it is unaffected).
 */
function wantsGiftsReturn(formData: FormData): boolean {
  return String(formData.get('return_to') ?? '').trim() === '/admin/gifts';
}

/**
 * Issue a comp grant against a target user account.
 *
 * Why this action exists
 * ----------------------
 * Pilot launches ~2026-06-01 with a 5-20 personal/family cohort (per
 * [[project_setnayan_pilot_timeline]]). Today /admin/users has only
 * Reset password / Delete / Blacklist / Unblacklist. If a pilot couple
 * is bound to wrong test data, hits a processing failure, or deserves
 * remediation, there's no way to gift them a service cleanly. This
 * action writes a `comp_grants` row scoped to that user so downstream
 * checkout flows (per 0034 § 6 + § 3.1a) can grant free access against
 * the scope.
 *
 * Schema landed via migrations 20260515020000 + 20260515030000 — full
 * canonical 0023 § 3.5b shape (public_id, user_id, source, scope,
 * scoped_skus, expiry, retail_value_centavos, rationale, granted_by,
 * approved_by, two_admin_approval_id, revoked_at). No new migration here.
 *
 * Inputs
 * ------
 *   - user_id (target)
 *   - scope: 'all_services' | 'specific_skus'
 *   - scoped_skus (TEXT[]) — required + non-empty when scope='specific_skus'
 *   - expiry_at (optional ISO timestamp — null = lifetime)
 *   - retail_value_php (int pesos · converted to centavos)
 *   - rationale (TEXT min 20 chars)
 *
 * Safety guards
 * -------------
 *   - Admin role required (is_internal OR is_team_member OR account_type='admin').
 *   - Self-grant blocked at action level — admins use the § 10a
 *     internal-account pattern (`is_internal = TRUE`) for owner-side
 *     unlimited access, not per-user comp grants.
 *   - Granting to existing `is_internal` accounts is blocked — they
 *     already carry a permanent grant; per-SKU comps on top of that
 *     would muddy audit + create dead rows.
 *   - A LARGE comp WAITS for a second admin (owner 11 Dec 2026, ADMIN FIND
 *     AND HELP ANYONE ruling 13). A grant worth more than
 *     COMP_GRANT_CO_REVIEW_PESOS grants NOTHING here: it files an
 *     `approve_comp_grant` request (`kind: 'customer_comp'`, the whole grant
 *     in the payload) and a DIFFERENT admin approves it on /admin/approvals,
 *     where `executeCustomerCompGrant` (lib/admin-help/person.server.ts)
 *     writes the row with granted_by + approved_by.
 *
 * Source = 'external_promo' for every grant issued through this surface.
 * Owner-internal (§ 10a) + team-pool (§ 10b) + dispute-remedy +
 * vendor-self-comp come through separate flows and are not exposed here.
 */
export async function issueCompGrant(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): gifts_comps · escalated.
  await requireAdminCan('gifts_comps', 'escalated');

  const targetUserId = formData.get('user_id');
  // Optional (2026-09-05, migration 20271205612762): scope the grant to ONE
  // event the target hosts, instead of every event on their account. Blank
  // means "every event", preserving every pre-existing call site's behavior.
  const eventIdRaw = formData.get('event_id');
  const eventId =
    typeof eventIdRaw === 'string' && eventIdRaw.trim().length > 0 ? eventIdRaw.trim() : null;
  const scopeRaw = formData.get('scope');
  // Checkboxes submit one value per checked service under the same name — use
  // getAll. Falls back gracefully if the form still sends a single string
  // (older browser / direct API call): split each value on comma/newline.
  const scopedSkusRaw = formData.getAll('scoped_skus').flatMap((v) =>
    typeof v === 'string' ? v.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) : [],
  );
  const expiryRaw = formData.get('expiry_at');
  const retailValueRaw = formData.get('retail_value_php');
  const rationaleRaw = formData.get('rationale');

  if (typeof targetUserId !== 'string' || targetUserId.length === 0) {
    throw new Error('Pick a user to comp.');
  }
  if (typeof scopeRaw !== 'string') {
    throw new Error('Pick a scope.');
  }
  if (scopeRaw !== 'all_services' && scopeRaw !== 'specific_skus') {
    throw new Error('Scope must be either "all_services" or "specific_skus".');
  }

  // Self-grant block. Owner/spouse use the § 10a internal-account
  // pattern (`is_internal = TRUE` set once by a different admin), not
  // per-user comp grants.
  if (targetUserId === adminUserId) {
    throw new Error(
      'You cannot issue a comp grant to your own account. Owner / spouse internal access uses the § 10a internal-account flag, not comp grants.',
    );
  }

  // Parse + validate scoped_skus when scope='specific_skus'. The form sends one
  // value per checked service (getAll above, already trimmed/split); dedupe to
  // match service_catalog.sku_code style.
  let scopedSkus: string[] | null = null;
  if (scopeRaw === 'specific_skus') {
    const skus = Array.from(new Set(scopedSkusRaw));
    if (skus.length === 0) {
      throw new Error('Select at least one service when scope is specific services.');
    }
    if (skus.length > 50) {
      throw new Error('Pick at most 50 services in a single grant.');
    }
    scopedSkus = skus;
  }

  // Validate rationale (audit-grade · min 20 chars).
  if (typeof rationaleRaw !== 'string' || rationaleRaw.trim().length < 20) {
    throw new Error(
      'Write a rationale of at least 20 characters explaining why this comp is being issued.',
    );
  }
  const rationale = rationaleRaw.trim();

  // Parse retail_value_php (pesos in form → centavos in DB).
  let retailValueCentavos: number | null = null;
  if (typeof retailValueRaw === 'string' && retailValueRaw.trim().length > 0) {
    const pesos = Number.parseInt(retailValueRaw.trim(), 10);
    if (!Number.isFinite(pesos) || pesos < 0) {
      throw new Error('Retail value must be a non-negative whole number of pesos.');
    }
    retailValueCentavos = pesos * 100;
  }

  // Parse expiry (optional), READ AT PH LOCAL.
  //
  // ⚠ The old comment here claimed the value was "treated as PH local" — it was
  // not. `new Date(raw)` on an offset-less `datetime-local` value reads it in
  // the runtime's zone, and a server action runs in UTC. So an admin who gifted
  // a couple a service "until 6 PM today" left it unlocked until 2 AM the next
  // morning, eight hours past the end typed into the audit row.
  let expiry: string | null = null;
  if (typeof expiryRaw === 'string' && expiryRaw.trim().length > 0) {
    const iso = datetimeLocalToIso(expiryRaw);
    if (iso === null) {
      throw new Error('Expiry is not a valid datetime.');
    }
    if (new Date(iso).getTime() < Date.now()) {
      throw new Error('Expiry cannot be in the past.');
    }
    expiry = iso;
  }

  const admin = createAdminClient();

  // Verify target exists + isn't internal. § 10a internal accounts already
  // carry permanent grants; layering per-SKU comps on top creates dead
  // rows + muddies the audit trail.
  const { data: target, error: targetErr } = await admin
    .from('users')
    .select('user_id, is_internal, email, display_name')
    .eq('user_id', targetUserId)
    .maybeSingle();
  if (targetErr) throw new Error(`Target lookup failed: ${targetErr.message}`);
  if (!target) {
    throw new Error('Target user not found.');
  }
  if (target.is_internal) {
    throw new Error(
      'Internal accounts (§ 10a) already carry a permanent grant. Per-SKU comps on top of internal status are not allowed.',
    );
  }

  // event_id is never trusted bare — the entitlement functions also re-check
  // host membership at read time, but a grant scoped to an event this target
  // doesn't even host is a silently-dead row, and an admin who typed the
  // wrong event_id deserves an error, not a comp that quietly does nothing.
  let eventDisplayName: string | null = null;
  if (eventId) {
    const { data: hostRow, error: hostErr } = await admin
      .from('event_members')
      .select('event_id, events(display_name)')
      .eq('event_id', eventId)
      .eq('user_id', targetUserId)
      .eq('member_type', 'couple')
      .maybeSingle();
    if (hostErr) throw new Error(`Event host check failed: ${hostErr.message}`);
    if (!hostRow) {
      throw new Error('That event is not hosted by this user — pick one of their own events.');
    }
    eventDisplayName =
      (hostRow as unknown as { events: { display_name: string } | null }).events
        ?.display_name ?? null;
  }

  // ⚖ RULING 13 (owner 11 Dec 2026): a comp over the § 9.1 limit WAITS. Nothing is granted here — a request is
  // filed and a different admin approves it on /admin/approvals (executeCustomerCompGrant grants it then).
  const needsReview = (retailValueCentavos ?? 0) > COMP_GRANT_CO_REVIEW_PESOS * 100;
  const scopeNote = scopeRaw === 'all_services' ? 'every Setnayan service' : `${scopedSkus?.length ?? 0} scoped services`;
  const eventNote = eventDisplayName ? ` on "${eventDisplayName}" only` : ' across every event they host';
  if (needsReview) {
    const payload: CustomerCompPayload = {
      kind: CUSTOMER_COMP_KIND,
      user_id: targetUserId,
      event_id: eventId,
      scope: scopeRaw,
      scoped_skus: scopedSkus,
      expiry,
      retail_value_centavos: retailValueCentavos,
      rationale,
    };
    const ask = `Comp worth ${formatRetailValueCentavos(retailValueCentavos ?? 0)} for ${target.email ?? 'this person'}: ${scopeNote}${eventNote}${expiry ? `, until ${expiry}` : ''}. ${rationale}`;
    const { data: filed, error: fileErr } = await admin
      .from('admin_approval_requests')
      .insert({
        action_type: 'approve_comp_grant',
        target_user_id: targetUserId,
        rationale: ask.slice(0, 2000),
        initiated_by: adminUserId,
        payload,
      })
      .select('approval_id, public_id')
      .maybeSingle();
    if (fileErr || !filed) {
      throw new Error(`Couldn’t file the comp for a second admin, so nothing was granted: ${fileErr?.message ?? 'no row'}`);
    }
    const { error: askAuditErr } = await admin.from('admin_audit_log').insert({
      action: 'comp_grant_requested',
      area: 'gifts_comps',
      target_table: 'admin_approval_requests',
      target_id: targetUserId,
      actor_user_id: adminUserId,
      reason: rationale,
      metadata: {
        approval_id: filed.approval_id,
        approval_public_id: filed.public_id ?? null,
        retail_value_centavos: retailValueCentavos,
        scope: scopeRaw,
        event_id: eventId,
        status: 'pending_second_admin',
      },
    });
    if (askAuditErr) console.error('[issueCompGrant] audit log insert failed', askAuditErr.message);
    revalidatePath('/admin/approvals');
    revalidatePath(`/admin/users/${targetUserId}`);
    const waitBanner = `This comp is worth more than ₱${COMP_GRANT_CO_REVIEW_PESOS.toLocaleString('en-PH')}, the limit where § 9.1 asks for a second admin. Nothing is granted yet: it waits on Approvals until another admin approves it.`;
    if (wantsGiftsReturn(formData)) {
      revalidatePath('/admin/gifts');
      redirect(`/admin/gifts?banner=${encodeURIComponent(waitBanner)}`);
    }
    redirect(
      `/admin/users?expand=${encodeURIComponent(targetUserId)}&grant_banner=${encodeURIComponent(waitBanner)}`,
    );
  }

  // Insert the grant. `public_id` defaults to generate_public_id('C')
  // per the schema. `approved_by` stays NULL — a comp at or under the
  // § 9.1 limit is one admin's call.
  const insertedAt = new Date().toISOString();
  const { data: inserted, error: insertErr } = await admin
    .from('comp_grants')
    .insert({
      user_id: targetUserId,
      event_id: eventId,
      source: 'external_promo',
      scope: scopeRaw,
      scoped_skus: scopedSkus,
      expiry,
      retail_value_centavos: retailValueCentavos,
      rationale,
      granted_by: adminUserId,
      approved_by: null,
      created_at: insertedAt,
    })
    .select('grant_id, public_id, retail_value_centavos')
    .single();
  if (insertErr) throw new Error(`Comp grant insert failed: ${insertErr.message}`);

  // Audit log — mandatory per [[feedback_setnayan_document_changes_with_why]].
  // The metadata blob carries the scope shape so a future read of the
  // audit row alone tells the full story without joining comp_grants.
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'issue_comp_grant',
    target_id: inserted.grant_id,
    actor_user_id: adminUserId,
    metadata: {
      grant_public_id: inserted.public_id,
      target_user_id: targetUserId,
      target_email: target.email ?? null,
      event_id: eventId,
      event_display_name: eventDisplayName,
      scope: scopeRaw,
      scoped_skus_count: scopedSkus?.length ?? 0,
      retail_value_centavos: retailValueCentavos,
      expiry,
      rationale_preview: rationale.slice(0, 120),
      requires_two_admin_review: false,
    },
  });
  // Don't throw on audit failure — the grant itself succeeded and rolling
  // it back would be worse than missing an audit row. Log via console for
  // Sentry capture (matches the pattern in vendor verify/actions.ts).
  if (auditErr) {
    console.error('[issueCompGrant] audit log insert failed', auditErr.message);
  }

  // 🎁 TELL THE COUPLE. The 'gift' notification type has existed in the
  // database since 2026-06-23 (20270213450358) for exactly this moment, and
  // nothing emitted it — PR #2027, which would have, closed unmerged. So a
  // gifted couple's feature switched on silently and nobody said why. The grant
  // is live the instant the row lands (eventHasCompGrant reads it at every
  // gate), so the notice can say so. In-app only, as #2027 designed it — NOT on
  // the email allowlist. emitNotification never throws and logs its own
  // failure, so a notice that fails cannot undo the gift.
  await emitNotification({
    userId: targetUserId,
    type: 'gift',
    title: 'A gift from the Setnayan team',
    body: compGiftNoticeBody({
      allServices: scopeRaw === 'all_services',
      serviceCount: scopedSkus?.length ?? 0,
      eventDisplayName,
      expiryIso: expiry,
    }),
    relatedUrl: eventId ? `/dashboard/${eventId}` : '/dashboard',
  });

  // Re-render the page + expand the target user's panel so the new grant
  // shows up immediately.
  revalidatePath('/admin/users');

  // A comp over the limit never reaches here (it waits, above).
  const banner = `Comp grant ${inserted.public_id} issued — ${target.email ?? 'target user'} can now access ${scopeNote}${eventNote}`;

  // Optional `return_to=/admin/gifts` — a grant made FROM the gifts console
  // lands back there instead of /admin/users. /admin/users reads its OWN
  // `grant_banner` + `expand` params, which this default keeps unchanged.
  if (wantsGiftsReturn(formData)) {
    revalidatePath('/admin/gifts');
    redirect(`/admin/gifts?banner=${encodeURIComponent(banner)}`);
  }
  redirect(
    `/admin/users?expand=${encodeURIComponent(targetUserId)}&grant_banner=${encodeURIComponent(banner)}`,
  );
}

/**
 * Revoke a comp grant. Idempotent — re-revoking a revoked grant is a
 * no-op on the row but still writes a separate audit-log entry for
 * traceability. The grant stays in the DB (soft-delete via revoked_at)
 * so the audit trail + downstream `orders.comp_grant_id` FKs survive.
 *
 * Safety guards
 * -------------
 *   - Admin role required.
 *   - Self-revoke check is moot — revoking your own past-issued grant
 *     against another user is allowed (audit captures who acted).
 *   - Revoking a grant on an active `orders.comp_grant_id` row does NOT
 *     refund or roll back the order — that's a separate refund flow per
 *     0034. Revocation only stops FUTURE uses of the grant.
 */
export async function revokeCompGrant(formData: FormData) {
  const { adminUserId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): gifts_comps · escalated.
  await requireAdminCan('gifts_comps', 'escalated');

  const grantId = formData.get('grant_id');
  const reasonRaw = formData.get('reason');
  if (typeof grantId !== 'string' || grantId.length === 0) {
    throw new Error('Pick a grant to revoke.');
  }
  if (typeof reasonRaw !== 'string' || reasonRaw.trim().length < 10) {
    throw new Error(
      'Write a short reason (at least 10 characters) for the revoke.',
    );
  }
  const reason = reasonRaw.trim();

  const admin = createAdminClient();

  // Read the grant first to capture its current state for the audit row.
  // Use maybeSingle so a missing grant returns a polite error, not throw.
  const { data: existing, error: readErr } = await admin
    .from('comp_grants')
    .select('grant_id, public_id, user_id, revoked_at, scope')
    .eq('grant_id', grantId)
    .maybeSingle();
  if (readErr) throw new Error(`Grant lookup failed: ${readErr.message}`);
  if (!existing) {
    throw new Error('Grant not found.');
  }

  const now = new Date().toISOString();
  const wasAlreadyRevoked = existing.revoked_at !== null;

  if (!wasAlreadyRevoked) {
    const { error: updateErr } = await admin
      .from('comp_grants')
      .update({ revoked_at: now })
      .eq('grant_id', grantId);
    if (updateErr) throw new Error(`Revoke update failed: ${updateErr.message}`);
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: wasAlreadyRevoked
      ? 'revoke_comp_grant_idempotent'
      : 'revoke_comp_grant',
    target_id: grantId,
    actor_user_id: adminUserId,
    metadata: {
      grant_public_id: existing.public_id,
      target_user_id: existing.user_id,
      reason,
      was_already_revoked: wasAlreadyRevoked,
    },
  });
  if (auditErr) {
    console.error('[revokeCompGrant] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/users');
}
