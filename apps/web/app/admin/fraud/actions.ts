'use server';

/**
 * /admin/fraud server actions — the Phase-4 fraud queue + two-stage enforcement.
 * Spec: 03_Strategy/Anti_Fraud_Trust_Integrity_2026-07-05.md § 5.
 *
 * ENFORCEMENT MODEL (owner-locked § 5):
 *   • DISMISS      — admin clears a vendor's open signals as a false positive.
 *                    If the vendor was auto-suspended, ALSO un-suspends it.
 *                    Audited (`dismiss` [+ `unsuspend`]).
 *   • UN-SUSPEND   — reverse an auto-suspend WITHOUT clearing signals (the
 *                    vendor is un-frozen but stays in the queue). Audited.
 *   • CONFIRM FRAUD → WIPE + BAN — the IRREVERSIBLE action. It is NEVER
 *                    performed directly here — it is ROUTED THROUGH the existing
 *                    two-admin (four-eyes) approval gate (admin_approval_requests
 *                    action_type='approve_fraud_wipe_ban'). One admin initiates
 *                    (`initiateFraudWipeBan`); a DIFFERENT admin confirms in
 *                    /admin/approvals, which calls `executeFraudWipeBan` from the
 *                    approvals executor. The actual wipe: void the ring's
 *                    reviews/events, tombstone + permanently ban, +1 demotion,
 *                    refresh matviews, audit with an evidence snapshot, and open
 *                    a help-center appeal ticket stub.
 *
 * SECURITY (mirrors app/admin/approvals/actions.ts + app/admin/verify/actions.ts):
 *   requireAdmin() asserts the caller is an admin via the authenticated client;
 *   all reads/writes then go through the service-role client (createAdminClient),
 *   which bypasses RLS. The table RLS (is_admin()) is defense-in-depth.
 */

import { requireAdminCan } from '@/lib/admin/can.server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { logQueryError } from '@/lib/supabase/error-detect';
import * as Sentry from '@sentry/nextjs';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  buildFraudEvidenceSnapshot,
  writeFraudEnforcementAudit,
} from '@/lib/fraud-enforcement-runner';
import { deriveVendorFraudState } from '@/lib/fraud-enforcement';

// Shared admin gate (require-admin.ts) — identical contract to the local
// requireAdmin this file used to duplicate (login redirect · Forbidden throw).
import { requireAdminAction as requireAdmin } from '@/lib/admin/require-admin';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { revalidateShopPage } from '@/lib/shop-page-cache';
function requireVendorId(formData: FormData): string {
  const v = formData.get('vendor_profile_id');
  if (typeof v !== 'string' || !v) throw new Error('Missing supplier');
  return v;
}

/**
 * DISMISS — mark this vendor's OPEN fraud signals dismissed (false positive).
 * If the vendor was auto-suspended, ALSO un-suspend it (clears the freeze and
 * restores it to the private 'hidden' visibility — `coming_soon` was retired
 * by the owner on 2026-07-27). Audited.
 */
export async function dismissVendorSignals(formData: FormData) {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · basic.
  await requireAdminCan('fraud', 'basic');
  const vendorProfileId = requireVendorId(formData);
  const reasonRaw = formData.get('reason');
  const reason = typeof reasonRaw === 'string' ? reasonRaw.trim().slice(0, 2000) : '';

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // Snapshot BEFORE we mutate, so the audit captures the picture that was open.
  const snapshot = await buildFraudEvidenceSnapshot(admin, vendorProfileId);

  const { data: vendorRow } = await admin
    .from('vendor_profiles')
    .select('fraud_suspended_at, fraud_banned_at, public_visibility')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  const v = (vendorRow ?? {}) as {
    fraud_suspended_at: string | null;
    fraud_banned_at: string | null;
    public_visibility: string | null;
  };
  const state = deriveVendorFraudState(v);
  if (state === 'banned') {
    throw new Error('This supplier is already permanently banned — nothing to dismiss.');
  }

  // Resolve the open signals as dismissed.
  const { error: sigErr } = await admin
    .from('fraud_signals')
    .update({
      status: 'dismissed',
      resolution_notes: reason || 'Dismissed by admin (false positive)',
      reviewed_by: userId,
      reviewed_at: nowIso,
    })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'open');
  if (sigErr) throw new Error(`Could not dismiss signals: ${sigErr.message}`);

  // If suspended, un-suspend (un-freeze) at the same time.
  if (state === 'suspended') {
    const { error: unsuspErr } = await admin
      .from('vendor_profiles')
      // 🔒 Owner 2026-07-27 — un-freeze restores to `hidden`, not the retired
      // `coming_soon`. Clearing a fraud suspension must NOT silently relist the
      // vendor: re-listing is /admin/verify's decision, made once, deliberately.
      .update({ fraud_suspended_at: null, public_visibility: 'hidden' })
      .eq('vendor_profile_id', vendorProfileId)
      .not('fraud_suspended_at', 'is', null)
      .is('fraud_banned_at', null);
    // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
    clearHomeShelf('shops');
    if (unsuspErr) throw new Error(`Could not un-suspend: ${unsuspErr.message}`);
    revalidateShopPage(vendorProfileId);
    await writeFraudEnforcementAudit(admin, {
      vendorProfileId,
      action: 'unsuspend',
      actorUserId: userId,
      reason: reason || 'Un-suspended on dismiss (false positive)',
      evidenceSnapshot: snapshot,
    });
  }

  await writeFraudEnforcementAudit(admin, {
    vendorProfileId,
    action: 'dismiss',
    actorUserId: userId,
    reason: reason || 'Dismissed (false positive)',
    evidenceSnapshot: snapshot,
  });

  // .rpc() RETURNS a database error, it does not throw it — read { error } or a failed refresh is silent.
  // The try/catch stays for a network throw. Fail-soft: the dismissal already landed.
  try {
    const { error: refreshErr } = await admin.rpc('refresh_vendor_fraud_scores');
    if (refreshErr) {
      Sentry.captureException(new Error(`refresh_vendor_fraud_scores failed: ${refreshErr.message}`), {
        tags: { feature: 'fraud-dismiss-refresh' },
        extra: { rpc: 'refresh_vendor_fraud_scores', vendorProfileId, code: refreshErr.code },
      });
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { feature: 'fraud-dismiss-refresh' } });
  }

  revalidatePath('/admin/fraud');
  revalidatePath('/admin');
}

/**
 * UN-SUSPEND — reverse an auto-suspend WITHOUT clearing the signals. The vendor
 * is un-frozen (restored to the private 'hidden' visibility) but stays in the queue so
 * an admin can keep watching. Audited.
 */
export async function unsuspendVendor(formData: FormData) {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · escalated.
  await requireAdminCan('fraud', 'escalated');
  const vendorProfileId = requireVendorId(formData);
  const reasonRaw = formData.get('reason');
  const reason = typeof reasonRaw === 'string' ? reasonRaw.trim().slice(0, 2000) : '';

  const admin = createAdminClient();
  const snapshot = await buildFraudEvidenceSnapshot(admin, vendorProfileId);

  const { data: updated, error } = await admin
    .from('vendor_profiles')
    // 🔒 Owner 2026-07-27 — see the un-freeze note above: restore to `hidden`,
    // never to the retired (and formerly public) `coming_soon`.
    .update({ fraud_suspended_at: null, public_visibility: 'hidden' })
    .eq('vendor_profile_id', vendorProfileId)
    .not('fraud_suspended_at', 'is', null)
    .is('fraud_banned_at', null)
    .select('vendor_profile_id')
    .maybeSingle();
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('shops');
  // A8·E-13: said on the page (the app-wide `?error=` + `msg` toast), never the crash page.
  if (error) redirect(`/admin/fraud?error=1&msg=${encodeURIComponent('Couldn’t un-suspend just now. Nothing changed. Try again.')}`);
  if (!updated) {
    redirect(`/admin/fraud?error=1&msg=${encodeURIComponent('This supplier is not auto-suspended any more (or is already banned). Nothing changed.')}`);
  }

  await writeFraudEnforcementAudit(admin, {
    vendorProfileId,
    action: 'unsuspend',
    actorUserId: userId,
    reason: reason || 'Un-suspended by admin',
    evidenceSnapshot: snapshot,
  });

  revalidateShopPage(vendorProfileId);
  revalidatePath('/admin/fraud');
  revalidatePath('/admin');
}

/**
 * INITIATE the irreversible wipe + ban — routes THROUGH the two-admin gate.
 * This does NOT wipe or ban anything. It creates a pending
 * admin_approval_requests row (action_type='approve_fraud_wipe_ban',
 * target_id=vendor_profile_id) that a DIFFERENT admin must confirm in
 * /admin/approvals. A typed-confirmation ("type the business name") guards the
 * INITIATION here too, so a mis-click can't even open the request.
 */
/**
 * A8·E-12: the expected refusals come back to the queue as a sentence (a thrown message is hidden in production, so a
 * second press used to land on the crash page); success says it was sent and waits for a second admin.
 */
function wipeBanBack(kind: 'wipe_error' | 'wipe_sent', msg: string): never {
  redirect(`/admin/fraud?${kind}=${encodeURIComponent(msg)}`);
}

export async function initiateFraudWipeBan(formData: FormData): Promise<void> {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): fraud · escalated.
  await requireAdminCan('fraud', 'escalated');
  const vendorProfileId = requireVendorId(formData);
  const typedName = String(formData.get('confirm_name') ?? '').trim();
  const rationaleRaw = formData.get('rationale');
  const rationale = typeof rationaleRaw === 'string' ? rationaleRaw.trim() : '';

  if (rationale.length < 3) {
    wipeBanBack('wipe_error', 'Say why in a few words — it is recorded in the audit trail.');
  }

  const admin = createAdminClient();

  const { data: vendorRow } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, fraud_banned_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!vendorRow) wipeBanBack('wipe_error', 'That supplier couldn’t be found, so nothing was sent.');
  const vendor = vendorRow as {
    business_name: string | null;
    fraud_banned_at: string | null;
  };
  if (vendor.fraud_banned_at) {
    wipeBanBack('wipe_error', 'This supplier is already permanently banned.');
  }

  // Typed-confirmation gate — the admin must retype the exact business name.
  const expected = (vendor.business_name ?? '').trim();
  if (!expected || typedName !== expected) {
    wipeBanBack('wipe_error', 'The business name did not match. Type the supplier’s exact business name.');
  }

  // Guard against a duplicate pending request for the same vendor.
  const { data: existing } = await admin
    .from('admin_approval_requests')
    .select('approval_id')
    .eq('action_type', 'approve_fraud_wipe_ban')
    .eq('target_id', vendorProfileId)
    .eq('status', 'pending')
    .limit(1);
  if (existing && existing.length > 0) {
    wipeBanBack('wipe_error', 'A wipe + ban request for this supplier is already pending a second admin’s confirmation in Approvals.');
  }

  const { error: insErr } = await admin.from('admin_approval_requests').insert({
    action_type: 'approve_fraud_wipe_ban',
    target_id: vendorProfileId,
    rationale: rationale.slice(0, 2000),
    initiated_by: userId,
  });
  if (insErr) {
    logQueryError('initiateFraudWipeBan.insert', insErr);
    wipeBanBack('wipe_error', 'The wipe + ban request couldn’t be opened, so nothing was sent. Try again.');
  }

  // Audit the intent (not the execution — that's logged on confirm). Uses the
  // canonical admin_audit_log columns (target_table / target_id TEXT / reason /
  // after_json), matching the /admin/approvals audit() helper.
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'fraud_wipe_ban_initiated',
    target_table: 'vendor_profiles',
    target_id: vendorProfileId,
    actor_user_id: userId,
    reason: rationale.slice(0, 2000),
    after_json: { business_name: expected },
  });
  if (auditErr) {
    // eslint-disable-next-line no-console
    console.error('[fraud initiate audit] insert failed', auditErr.message);
  }

  revalidatePath('/admin/fraud');
  revalidatePath('/admin/approvals');
  revalidatePath('/admin');
  wipeBanBack('wipe_sent', 'Sent — waiting for a second admin in Approvals.');
}

