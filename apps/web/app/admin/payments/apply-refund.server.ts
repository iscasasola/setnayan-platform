import 'server-only';

/**
 * 💸 ONE REFUND, APPLIED: the refund itself, and the § 9.1 one a second admin runs from Approvals.
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatPhp } from '@/lib/orders';
import { deactivateOrderSku } from '@/lib/sku-activation';
import { reverseOnMaya } from '@/lib/maya-reversal.server';
import { orderNoticeLinkForRow as noticeLinkFor } from '@/lib/pay-back-link';
import { answerGivenBackFee, feeRefundMayGoOn } from '@/lib/booking-fee-given-back.server';
import type { FeeChoice, FeeRefundAsks } from '@/lib/booking-fee-given-back';
import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { notifyBuyerIfAny } from './approve-payment.server';

/**
 * executeLargeRefund — the § 9.1 refund, run by the SECOND admin.
 *
 * Called only from the approvals dispatcher, which has already claimed the row
 * atomically and enforced `decided_by <> initiated_by` (the DB constraint
 * `admin_approval_four_eyes` enforces it again). It re-reads and re-guards the
 * order rather than trusting the payload: the request may have sat for up to 72
 * hours, and the order can have been refunded, cancelled or paid again since.
 */
export async function executeLargeRefund(
  admin: ReturnType<typeof createAdminClient>,
  params: {
    orderId: string;
    reason: string;
    proofUrl: string | null;
    amountPhp: number;
    initiatedByAdminId: string;
    confirmingAdminId: string;
    /** Set when the order was paid through Maya: Maya is asked first, for exactly the approved amount. */
    mayaPaymentId?: string | null;
    /** A booking fee given back whole: what the first admin chose, approved with the refund. */
    feeChoice?: FeeChoice | null;
  },
): Promise<void> {
  const { orderId, reason, proofUrl, amountPhp, confirmingAdminId, mayaPaymentId, feeChoice = null } = params;

  const { data: orderBefore, error: readErr } = await admin
    .from('orders')
    .select(
      'order_id, user_id, vendor_profile_id, event_id, public_id, status, service_key, requested_total_php, confirmed_total_php',
    )
    .eq('order_id', orderId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!orderBefore) throw new Error('Order not found — it may have been deleted since the request.');
  if (orderBefore.status === 'refunded') {
    throw new Error(
      `Order ${orderBefore.public_id} was already refunded while this approval was pending.`,
    );
  }
  if (!(orderBefore.status === 'paid' || orderBefore.status === 'fulfilled')) {
    throw new Error(
      `Order ${orderBefore.public_id} is ${orderBefore.status}, not paid or fulfilled — it cannot be refunded now.`,
    );
  }

  // Asked again now: the booking may have been cancelled since the request, and then there is no question and no bill.
  const feeAsks = await feeRefundMayGoOn(admin, orderBefore, Math.round(amountPhp * 100), feeChoice);

  // 💳 A Maya-paid order: Maya hands it back first, or nothing is recorded (the throw re-opens the request).
  let maya: { mayaPaymentId: string; kind: 'void' | 'refund' | 'already' } | undefined;
  if (mayaPaymentId) {
    const out = await reverseOnMaya({ mayaPaymentId, reason, expectAmountPhp: amountPhp });
    if (!out.ok) throw new Error(out.line);
    maya = { mayaPaymentId, kind: out.kind };
  }

  await applyRefund(admin, {
    orderId,
    orderBefore,
    reason,
    proofUrl,
    amountPhp,
    refundCentavos: Math.round(amountPhp * 100),
    // The audit trail records the admin who COMPLETED the refund. The initiator
    // is on the approval row, and the dispatcher writes its own
    // `approval_approved:` entry naming both.
    actingAdminId: confirmingAdminId,
    maya,
    feeAsks,
    feeChoice,
  });
}

/** The order row `applyRefund` needs. Structural, so both callers' reads fit. */
export type RefundableOrder = {
  order_id: string;
  user_id: string | null;
  vendor_profile_id: string | null;
  event_id: string | null;
  public_id: string;
  status: string;
  service_key: string | null;
  requested_total_php: number | null;
  confirmed_total_php: number | null;
};

/**
 * The refund itself — flip, revoke entitlements, record, notify, revalidate.
 *
 * Extracted 2026-09-22 so the single-admin path and the two-admin path do
 * exactly the same thing. 🔑 Two code paths for one money movement is how the
 * approved refund quietly grows a different set of side effects from the direct
 * one; there is one body and both doors open onto it.
 */
export async function applyRefund(
  admin: ReturnType<typeof createAdminClient>,
  ctx: {
    orderId: string;
    orderBefore: RefundableOrder;
    reason: string;
    proofUrl: string | null;
    amountPhp: number;
    refundCentavos: number;
    actingAdminId: string;
    /** Set when Maya handed the money back (lib/maya-reversal.ts) — carried into the audit row. */
    maya?: { mayaPaymentId: string; kind: 'void' | 'refund' | 'already' };
    /** Read by the caller BEFORE any money moved (`feeRefundMayGoOn`): nothing about the fee may stop the record after it. */
    feeAsks: FeeRefundAsks;
    feeChoice: FeeChoice | null;
  },
): Promise<void> {
  const { orderId, orderBefore, reason, proofUrl, amountPhp, refundCentavos, actingAdminId, maya, feeAsks, feeChoice } = ctx;

  // Step 2: flip the order to refunded. Conditional WHERE guards against
  // a concurrent admin who already flipped it between the read and this
  // update (race window is small but real).
  const { data: orderAfter, error: updErr } = await admin
    .from('orders')
    .update({ status: 'refunded', updated_at: new Date().toISOString() })
    .eq('order_id', orderId)
    .in('status', ['paid', 'fulfilled'])
    .select('order_id, status')
    .maybeSingle();
  if (updErr) throw new Error(`Order refund flip failed: ${updErr.message}`);
  if (!orderAfter) {
    // The WHERE filter zeroed out — another admin or a prior call beat us.
    revalidatePath('/admin/payments');
    throw new Error(
      `Order ${orderBefore.public_id} was refunded by another admin or has moved out of paid/fulfilled. Refresh the page.`,
    );
  }

  // Revoke flag-backed entitlements (today: SETNAYAN_AI's stored
  // events.setnayan_ai_active). The order is now 'refunded' and out of the owned
  // set, so deactivateOrderSku re-derives ownership and clears the AI flag iff
  // the event no longer owns it via any other live order/bundle. Without this
  // the paid AI capability would survive a full refund ("refund the money, keep
  // the AI"). Non-fatal + idempotent; runs AFTER the flip so the re-derive sees
  // the refunded state. Orders-backed gates (monogram/QR/papic/website) re-lock
  // for free, so they need nothing here.
  // A part refund of a booking fee leaves the fee paid, with everything it gave; a whole one is answered below.
  if (feeAsks !== 'part') await deactivateOrderSku({
    admin,
    orderId,
    eventId: orderBefore.event_id ?? null,
    serviceKey: orderBefore.service_key ?? '',
    actorUserId: actingAdminId,
  });

  // Step 3: insert the order_refunds audit row. The UNIQUE(order_id) index
  // is the belt-and-suspenders idempotency guard — a 23505 unique-violation
  // here means another concurrent refund already inserted, which we surface
  // the same way as the WHERE-clause no-op above.
  const { error: refundInsertErr } = await admin.from('order_refunds').insert({
    order_id: orderId,
    refund_amount_centavos: refundCentavos,
    reason,
    refunded_by_admin_id: actingAdminId,
    proof_url: proofUrl,
    status: 'sent',
  });
  if (refundInsertErr) {
    // The order row already flipped to refunded above — if we can't write
    // the audit row, the order state is inconsistent with the ledger.
    // Re-throw so the admin sees the error and the operator can decide
    // whether to roll the order back via Supabase Studio. This is a rare
    // path (UNIQUE collision on a row we just guarded against above).
    throw new Error(
      `Order ${orderBefore.public_id} status flipped to refunded but the order_refunds row failed to insert: ${refundInsertErr.message}. Check Supabase Studio + revert the order status if needed.`,
    );
  }

  // The fee's answer, now that the refund is on record. Not saved, the fee waits for it on Fees owed and nobody is held.
  const chargeId = chargeIdFromBookingFeeLockServiceKey(orderBefore.service_key);
  if (feeAsks === 'choose' && feeChoice && chargeId) await answerGivenBackFee(admin, chargeId, feeChoice, actingAdminId);

  // Step 4: admin_audit_log entry per 0023 § 2. Best-effort — a failed
  // audit-log insert should NOT block the refund (the order_refunds row IS
  // the load-bearing audit trail; admin_audit_log is the cross-surface
  // stream).
  try {
    await admin.from('admin_audit_log').insert({
      action: 'refund_order',
      target_id: orderId,
      actor_user_id: actingAdminId,
      metadata: {
        order_public_id: orderBefore.public_id,
        before: { status: orderBefore.status },
        after: { status: 'refunded' },
        refund_amount_centavos: refundCentavos,
        refund_amount_php: amountPhp,
        reason,
        proof_url: proofUrl,
        ...(feeAsks === 'no_question' ? {} : { booking_fee: feeAsks === 'part' ? 'stays_paid' : feeChoice }),
        ...(maya ? { paid_through: 'maya', maya_payment_id: maya.mayaPaymentId, maya_reversal: maya.kind } : {}),
      },
    });
  } catch (auditErr) {
    console.error('[refundOrder] admin_audit_log insert failed (non-fatal):', auditErr);
  }

  // Step 5: notify the couple. Polite brand voice per [[feedback_setnayan_no_dev_text_post_launch]] —
  // we tell them what landed, not what the database did.
  await notifyBuyerIfAny(orderBefore.user_id, {
    type: 'payment_refunded',
    title: `Refund recorded for order ${orderBefore.public_id}`,
    body:
      `Setnayan returned ${formatPhp(amountPhp)} to your bank or e-wallet. ` +
      `Reach out if you don’t see the transfer within 1–3 banking days.`,
    relatedUrl: noticeLinkFor(orderBefore, orderId, orderBefore.user_id),
  });

  revalidatePath('/admin/payments');
  revalidatePath('/admin/payouts');
  // Couple-side dashboard re-reads the orders row + the status pill flips
  // to "Refunded" without a hard refresh. Mirrors the layout-level
  // revalidate approvePayment uses for the activation flip above.
  revalidatePath('/dashboard', 'layout');
}
