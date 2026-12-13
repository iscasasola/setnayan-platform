import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitAdminNotice, emitNotification } from '@/lib/notification-emit';
import { planWord } from '@/lib/vendor-plan-change-words';
import { routes } from '@/lib/routes';

/**
 * Notification helpers for the vendor SUBSCRIPTION (Pro/Enterprise) checkout
 * flow (Phase D). Fail-soft — a failed notification never affects the
 * underlying money action — and resolves everything it needs from the purchase
 * id, so the same call works from a server action OR the payment webhook.
 *
 * NOTIFICATION TYPES: the admin "pending" signal uses
 * 'order_awaiting_reconciliation' and the vendor "your plan is live" signal
 * uses 'subscription_activated' (both added 2026-06-24 in
 * 20270221018919_add_order_reconciliation_notification_type.sql). These USED to
 * borrow the token enum values 'vendor_token_purchase_pending' /
 * 'vendor_tokens_credited', which made the tray badge read "TOKEN PURCHASE
 * AWAITING PAYMENT" / "TOKENS CREDITED" on a subscription — wrong; a
 * subscription is not a token pack. Those two token types now have no emitter
 * at all (the token currency was retired 2026-08-07), but they stay in the
 * union because two already-read notifications in prod still carry one. The
 * rejected path keeps 'vendor_status_change' (an account event).
 */

const peso = (n: number) =>
  '₱' + new Intl.NumberFormat('en-PH').format(Math.round(n));

/**
 * 🏷 THE PLAN'S NAME IS `planWord` — the one the Plan screen prints (plan-purchase audit, 2026-11-16). A local
 * `{ pro, enterprise }` map lived here and had no `solo`, so every Supplier Plus purchase fell through to the raw
 * enum: the admin was told "started a solo (monthly) subscription" and the shop "Your solo plan is active".
 * 🔒 lib/a-plan-is-named-the-same-everywhere.test.ts
 */
const tierName = (tier: unknown): string => planWord(typeof tier === 'string' ? tier : null);

/**
 * Fan out to every admin/internal/team user that a vendor started a
 * subscription upgrade awaiting payment confirmation. Deep-links to the
 * reconcile queue.
 */
export async function notifyAdminsSubscriptionPending(
  purchaseId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: p } = await admin
      .from('vendor_subscriptions')
      .select('vendor_id, tier, billing_cycle, amount_php, reference_code')
      .eq('purchase_id', purchaseId)
      .maybeSingle();
    if (!p) return;

    const { data: v } = await admin
      .from('vendor_profiles')
      .select('business_name')
      .eq('vendor_profile_id', p.vendor_id)
      .maybeSingle();
    const name = v?.business_name ?? 'A supplier';
    const tier = tierName(p.tier);

    const { data: admins } = await admin
      .from('users')
      .select('user_id')
      .or('is_internal.eq.true,is_team_member.eq.true,account_type.eq.admin');
    if (!admins?.length) return;

    await Promise.all(
      admins.map((row) =>
        emitAdminNotice({
          userId: row.user_id as string,
          type: 'order_awaiting_reconciliation',
          title: `Subscription awaiting payment · ${name}`,
          body: `${name} started a ${tier} (${p.billing_cycle}) subscription (${peso(
            Number(p.amount_php),
          )}). Confirm payment once it lands. Ref ${p.reference_code}.`,
          relatedUrl: routes.admin.subscriptions(),
        }),
      ),
    );
  } catch (e) {
    console.error('[subscription] admin pending notify failed:', e);
  }
}

/**
 * Tell the vendor their subscription was activated. Deep-links to the
 * subscription page.
 */
export async function notifyVendorSubscriptionActivated(
  purchaseId: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: p } = await admin
      .from('vendor_subscriptions')
      .select('vendor_id, tier, billing_cycle, amount_php')
      .eq('purchase_id', purchaseId)
      .maybeSingle();
    if (!p) return;

    const { data: v } = await admin
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', p.vendor_id)
      .maybeSingle();
    if (!v?.user_id) return; // unclaimed vendor — no account to notify yet

    const tier = tierName(p.tier);

    await emitNotification({
      userId: v.user_id as string,
      type: 'subscription_activated',
      title: `Your ${tier} plan is active`,
      // ⚠ This used to end "…with the bundled tokens added to your wallet."
      // That became FALSE the moment migration 20271120530202 removed the
      // bundle grant from _apply_subscription_credit — and this body is EMAILED,
      // so every paying vendor was told they received something nothing granted.
      body: `We confirmed your ${peso(
        Number(p.amount_php),
      )} payment. Your ${tier} (${p.billing_cycle}) plan is live.`,
      relatedUrl: routes.vendorDashboard.subscription(),
    });
  } catch (e) {
    console.error('[subscription] vendor activated notify failed:', e);
  }
}

/**
 * Tell the vendor their subscription upgrade couldn't be confirmed (payment not
 * received / couldn't be matched) and what to do next. Deep-links to the
 * subscription page so they can retry or re-upload proof. Uses the
 * 'vendor_status_change' type (a vendor-recipient, email-enabled account event)
 * so the "your account upgrade didn't go through" copy reaches their inbox.
 * Fail-soft — a notify failure never affects the reject RPC that already ran.
 */
export async function notifyVendorSubscriptionRejected(
  purchaseId: string,
  reason: string,
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: p } = await admin
      .from('vendor_subscriptions')
      .select('vendor_id, tier, billing_cycle, amount_php')
      .eq('purchase_id', purchaseId)
      .maybeSingle();
    if (!p) return;

    const { data: v } = await admin
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', p.vendor_id)
      .maybeSingle();
    if (!v?.user_id) return; // unclaimed vendor — no account to notify yet

    const tier = tierName(p.tier);

    await emitNotification({
      userId: v.user_id as string,
      type: 'vendor_status_change',
      title: `Your ${tier} upgrade couldn't be confirmed`,
      body: `Your ${tier} (${p.billing_cycle}) subscription (${peso(
        Number(p.amount_php),
      )}) was not confirmed. Reason: ${reason}. You can start a new upgrade or re-upload your payment proof from your subscription page.`,
      relatedUrl: routes.vendorDashboard.subscription(),
    });
  } catch (e) {
    console.error('[subscription] vendor rejected notify failed:', e);
  }
}
