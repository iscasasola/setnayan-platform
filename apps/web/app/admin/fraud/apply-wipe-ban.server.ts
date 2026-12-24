import 'server-only';

/**
 * THE FRAUD WIPE AND BAN a second admin runs from Approvals.
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { revalidatePath } from 'next/cache';
import * as Sentry from '@sentry/nextjs';
import { createAdminClient } from '@/lib/supabase/admin';
import { buildFraudEvidenceSnapshot, writeFraudEnforcementAudit } from '@/lib/fraud-enforcement-runner';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { revalidateShopPage } from '@/lib/shop-page-cache';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * EXECUTE the irreversible wipe + ban. Called ONLY by the two-admin approvals
 * executor (app/admin/approvals/actions.ts) AFTER a different admin confirms the
 * pending approve_fraud_wipe_ban request. NOT a public server action — it takes
 * the service-role client + the confirming admin's id from the executor, which
 * has already enforced four-eyes.
 *
 * Steps (§ 5):
 *   1. Snapshot the fraud picture (for the audit evidence trail).
 *   2. VOID the ring's reviews + self-dealt/imported events from every stat via
 *      voided_by_fraud flags (soft-delete — evidence survives; the vetted views
 *      already exclude voided rows).
 *   3. Tombstone + permanently ban the vendor (+1 demotion_count) and hide it.
 *   4. Refresh the affected matviews.
 *   5. Write a `ban_wipe` audit row with the evidence snapshot.
 *   6. Open a help-center appeal ticket stub (0029) for the banned vendor.
 */
export async function executeFraudWipeBan(
  admin: AdminClient,
  args: { vendorProfileId: string; confirmingAdminId: string; rationale?: string | null },
): Promise<void> {
  const { vendorProfileId, confirmingAdminId } = args;
  const rationale = args.rationale ?? null;
  const nowIso = new Date().toISOString();

  const { data: vendorRow } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, user_id, demotion_count, fraud_banned_at, contact_email, verification_state')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!vendorRow) throw new Error('Supplier not found');
  const vendor = vendorRow as {
    verification_state: string | null;
    business_name: string | null;
    user_id: string | null;
    demotion_count: number | null;
    fraud_banned_at: string | null;
    contact_email: string | null;
  };
  if (vendor.fraud_banned_at) {
    // Idempotent: already banned — nothing more to do.
    return;
  }

  // 1. Evidence snapshot BEFORE voiding.
  const snapshot = await buildFraudEvidenceSnapshot(admin, vendorProfileId);

  // 2. VOID the ring's reviews + events. Reviews keyed by vendor_profile_id;
  //    events by linked_vendor_profile_id (the marketplace-attribution key the
  //    vetted stats join on). Soft-delete via voided_by_fraud so the evidence
  //    trail survives for appeal / counsel review.
  const { count: reviewsVoided } = await admin
    .from('vendor_reviews')
    .update({ voided_by_fraud: true }, { count: 'exact' })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('voided_by_fraud', false);
  const { count: eventsVoided } = await admin
    .from('event_vendors')
    .update({ voided_by_fraud: true }, { count: 'exact' })
    .eq('linked_vendor_profile_id', vendorProfileId)
    .eq('voided_by_fraud', false);

  // 3. Tombstone + permanently ban + demotion++ + hide.
  const { error: banErr } = await admin
    .from('vendor_profiles')
    .update({
      fraud_banned_at: nowIso,
      fraud_tombstoned: true,
      fraud_suspended_at: nowIso, // banned implies frozen; keep the timestamp set
      public_visibility: 'hidden',
      demotion_count: (vendor.demotion_count ?? 0) + 1,
      // 🔴 Lane G item 1 (audit C1, 2026-11-10): the ban bumped demotion_count but left the state 'verified', so the
      // booking gate — which read only that column — still let a shortlisting couple lock a banned shop. The gate now
      // also reads fraud_banned_at; the state follows the count so the badge and every state-only reader agree.
      // Only a verified shop is demoted: 'demoted' means "was verified and lost the badge".
      ...(vendor.verification_state === 'verified'
        ? { verification_state: 'demoted' as const, last_demoted_at: nowIso }
        : {}),
    })
    .eq('vendor_profile_id', vendorProfileId);
  // The home page remembers this for 60 s — forget it now (lib/home-shelf-clear.ts).
  clearHomeShelf('shops');
  if (banErr) throw new Error(`Ban write failed: ${banErr.message}`);

  // 4. Refresh the matviews that read the now-voided rows + the fraud aggregate.
  //    Fail-soft: a failing refresh must not roll back the ban.
  //    Only CALLABLE functions here: refresh_vendor_review_stats() and refresh_vendor_completed_events_stats() are
  //    TRIGGER functions — PostgREST cannot call them, so naming them here refreshed nothing.
  //      · refresh_vendor_completed_events_stats_now() — identity_clusters, vendor_proof_events and both
  //        completed-events views (migration 20271377385347).
  //      · refresh_vendor_review_stats_now() — identity_clusters, vendor_proof_events, the raw vendor_review_stats
  //        (the star breakdown) and vendor_trusted_review_stats, the stars every public surface reads
  //        (migration 20271378739449). Together with the call above it covers every view
  //        booking_fee_top_up_refresh_stars() refreshes, so that one is no longer called here.
  //      · refresh_vendor_fraud_scores() — the fraud aggregate.
  //    .rpc() RETURNS a database error rather than throwing it, so { error } is read; the catch is for a network throw.
  for (const rpc of [
    'refresh_vendor_completed_events_stats_now',
    'refresh_vendor_review_stats_now',
    'refresh_vendor_fraud_scores',
  ] as const) {
    try {
      const { error: refreshErr } = await admin.rpc(rpc);
      if (refreshErr) {
        Sentry.captureException(new Error(`${rpc} failed: ${refreshErr.message}`), {
          tags: { feature: 'fraud-wipe-refresh' },
          extra: { rpc, vendorProfileId, code: refreshErr.code },
        });
      }
    } catch (err) {
      Sentry.captureException(err, {
        tags: { feature: 'fraud-wipe-refresh' },
        extra: { rpc, vendorProfileId },
      });
    }
  }

  // 5. Audit the irreversible action with the evidence snapshot + void counts.
  snapshot.reviews_voided = reviewsVoided ?? 0;
  snapshot.events_voided = eventsVoided ?? 0;
  snapshot.business_name = vendor.business_name;
  await writeFraudEnforcementAudit(admin, {
    vendorProfileId,
    action: 'ban_wipe',
    actorUserId: confirmingAdminId,
    reason: rationale || 'Confirmed fraud — permanent wipe + ban (two-admin gate)',
    evidenceSnapshot: snapshot,
  });

  // 6. Open a help-center appeal ticket stub (0029). Best-effort — a failed
  //    ticket insert never rolls back the ban; the appeal path is a courtesy on
  //    top of the enforcement, and the banned vendor can always reach /help
  //    directly. Only opened when we have a contact to route the appeal to.
  const appealEmail = vendor.contact_email?.trim();
  if (appealEmail) {
    try {
      await admin.from('help_messages').insert({
        user_id: vendor.user_id ?? null,
        sender_email: appealEmail,
        sender_name: vendor.business_name ?? null,
        topic: 'fraud_ban_appeal',
        subject: `Appeal · account suspended for policy violation (${vendor.business_name ?? 'vendor'})`,
        body:
          'This ticket was opened automatically when this business account was ' +
          'permanently disabled for violating Setnayan’s trust & integrity policy. ' +
          'If you believe this was a mistake, reply here with any context and our ' +
          'team will review the appeal.',
        status: 'new',
      });
    } catch (err) {
      Sentry.captureException(err, {
        tags: { feature: 'fraud-ban-appeal-ticket' },
        extra: { vendorProfileId },
      });
    }
  }

  revalidateShopPage(vendorProfileId);
  revalidatePath('/admin/fraud');
  revalidatePath('/admin');
}
