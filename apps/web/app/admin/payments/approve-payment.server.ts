import 'server-only';

/**
 * 💸 ONE PAYMENT, APPROVED: the single money path every approval runs (the desk, the batch, the work list, a match, Maya).
 *
 * A plain server module, NOT a "use server" file (24 Dec 2026): every export of one of those is a door the browser can
 * knock on, and only server code runs this. Moved here as it was, word for word.
 */

import { logQueryError } from '@/lib/supabase/error-detect';
import { after } from 'next/server';
// Couple referral rewards (2026-07-01). QUALIFYING EVENT = the referred
// couple's FIRST PAID ORDER. Fired best-effort off an after() hook the moment
// an order flips to 'paid' — never blocks or fails the reconciliation flow.
// Idempotent + inert-when-reward-unset (see lib/referrals.ts).
import { qualifyReferralOnFirstPaidOrder } from '@/lib/referrals';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { classifyDuplicate, normalizeReference, MONEY_STATUSES } from '@/lib/payment-reference-match';
import { emitNotification } from '@/lib/notification-emit';
import {
  formatPhp,
  orderGrossOwed,
  isVatInclusiveServiceKey,
  orderReconciledToPaid,
  shouldProvisionOnApproval,
} from '@/lib/orders';
import { computeVatFromBase, computeVatFromGross } from '@/lib/receipts';
import { getEffectiveVatRatePct } from '@/lib/platform-settings';
import { guestReceiptName } from '@/lib/papic-guest-buy';
import {
  computePayoutBreakdown,
  dispatchVendorPayouts,
  getSetnayanFeeBps,
  phpToCentavos,
  resolveVendorVerificationState,
} from '@/lib/payouts';
import { vendorPaysSetnayan } from '@/lib/vendor-pays-setnayan';
import { branchIdFromServiceKey } from '@/lib/vendor-branches';
import { appendLedger } from '@/lib/ledger';
import { activateOrderSku } from '@/lib/sku-activation';
import { VENDOR_DEEP_SEARCH_SKU_CODE } from '@/lib/vendor-deep-search-addon';
import { customerOrderName, orderSubject } from '@/lib/order-naming';
import { orderNoticeLinkForRow as noticeLinkFor, orderPaidBodyForRow } from '@/lib/pay-back-link';
import { PROMOTABLE_ORDER_STATUSES, canPromoteOrderToPaid, promotionRefusedReason } from '@/lib/order-promotion-rule';
import { scanAllPriors } from '@/lib/payment-priors-scan';

/**
 * Notify the buyer — UNLESS the order has no account behind it.
 *
 * A GUEST order (owner-locked 2026-07-29) is minted from a Papic capture
 * surface by someone with no Setnayan account, so `payments.user_id` is NULL and
 * there is nobody to notify: `notifications.user_id` is NOT NULL, and the
 * FK would reject the insert anyway. Their status lives on the bearer-token
 * order page they were handed at checkout (/papic/order/[token]).
 *
 * Silent by design, and safe by contract: every notification on this path is
 * already best-effort — a missing one must never make a fully-successful
 * approval look like a failure to the admin.
 */
export async function notifyBuyerIfAny(
  userId: string | null | undefined,
  args: Omit<Parameters<typeof emitNotification>[0], 'userId'>,
): Promise<void> {
  if (!userId) return;
  await emitNotification({ userId, ...args });
}

/** What to say when somebody decided this payment first. */
export function alreadyDecidedWords(status: string): string {
  const how: Record<string, string> = {
    matched: 'It is approved.',
    rejected: 'It was rejected.',
    resubmit_requested: 'They were asked for a clearer proof.',
  };
  return `This payment was already decided. ${how[status] ?? ''}`.trim();
}

/**
 * The shared core of admin payment approval. Runs EVERY guard end-to-end — the
 * pending→matched state-machine flip, ledger + notifications, the SHORTFALL
 * GUARD, order promotion, receipt issuance, vendor payouts, and per-SKU
 * provisioning — and RETURNS its outcome instead of redirecting, so both the
 * single-row `approvePayment` action and the `batchApprovePayments` action
 * drive the identical money path:
 *
 *   • `{ ok: true }`             — payment matched (and, when promote+reconciled,
 *                                  the order fully paid + provisioned).
 *   • `{ ok: false, shortfall }` — payment matched but the transfer is short, so
 *                                  the order was NOT promoted/provisioned.
 *
 * Genuine failures (payment already resolved, DB write errors) still THROW —
 * the single action surfaces them as before; the batch action catches them
 * per-row so one bad row never aborts the rest. Callers own revalidation.
 */
export async function approvePaymentCore(args: {
  admin: ReturnType<typeof createAdminClient>;
  userId: string;
  paymentId: string;
  adminNotes: string | null;
  promoteOrder: boolean;
  /**
   * The admin has SEEN a cross-order duplicate warning and confirmed that one
   * real transfer covers both. Never defaults to true: the whole value of the
   * warning is that a human with the bank app open said so.
   *
   * ⚠ Does NOT unlock the same-order case. That one is refused outright,
   * because there is no honest reading of one transfer counted twice against
   * one bill — and the shortfall guard would happily add it up.
   */
  acknowledgeDuplicate?: boolean;
  /**
   * 💳 A PAYMENT GATEWAY CONFIRMED IT, NOT AN ADMIN (owner 2026-11-21, Maya Checkout).
   * Set ONLY by lib/maya-settle.ts's callers, after Maya's API — asked with our secret
   * key — said PAYMENT_SUCCESS for this order's exact reference and amount. `userId` is
   * then the BUYER (the ledger's actor, as the App Store path records it), the ledger
   * role is 'system', no reviewer is stamped, and activation gets no admin session.
   * 🔒 lib/an-ai-may-not-approve-money.test.ts pins who may pass it.
   */
  gateway?: 'maya';
}): Promise<
  | { ok: true; receiptFailed?: true }
  | { ok: false; shortfall: true; message: string }
  | { ok: false; duplicate: true; message: string; blocking: boolean }
  /**
   * The order was not in a state that can be promoted to `paid` — CTRL-B1
   * build 2. The payment stays matched and recorded; only the promotion is
   * withheld, and `message` names the status that stopped it.
   */
  | { ok: false; notPromotable: true; message: string }
> {
  const { admin, userId, paymentId, adminNotes, promoteOrder } = args;
  const byGateway = args.gateway === 'maya';

  // ---- DUPLICATE REFERENCE (owner, 2026-08-05) ---------------------------
  // Runs BEFORE the flip to 'matched', because after it this row would be its
  // own duplicate — and because refusing a row we already counted is not a
  // refusal.
  //
  // 🔑 A REFERENCE IS NOT UNIQUE, AND MUST NOT BE. Three repeats are honest:
  // the corrected re-send after "send me a clearer picture", one lump sum
  // covering two orders, and the BDO rail where our code wraps theirs. So the
  // rule lives in lib/payment-reference-match.ts and only ONE case is refused
  // outright — the same transfer counted twice against the same bill, which
  // the shortfall guard would otherwise add up into a false "fully paid".
  {
    const { data: me, error: meErr } = await admin
      .from('payments')
      .select('order_id, reference_number')
      .eq('payment_id', paymentId)
      .maybeSingle();
    // A8·A-1: the same rule as the priors read below — a money guard that cannot read must not pass. An unread
    // payment row used to skip the whole duplicate check and approve.
    if (meErr) {
      return {
        ok: false,
        duplicate: true,
        blocking: true,
        message:
          'Couldn’t check this payment against previous payments, so it is not safe to confirm yet. ' +
          'Nothing was approved — try again in a moment.',
      };
    }
    const mine = me as { order_id: string; reference_number: string | null } | null;
    if (mine && normalizeReference(mine.reference_number) !== '') {
      // Cast a wide net and let the pure rule narrow it: an exact SQL match
      // would miss the BDO shape entirely, which is most large transfers.
      // 🚨 'paid' IS NOT A PAYMENT STATUS. The enum is pending / matched /
      // rejected (migration 20260513150000). Shipping `.in('status',
      // ['matched','paid'])` made Postgres reject the WHOLE query — so `data`
      // came back null, the loop saw zero priors, and this guard concluded
      // "no duplicates" on every payment, forever, from the hour it merged.
      // Its seven tests passed because they read the source and exercised the
      // pure comparison; neither runs the query.
      //
      // 🔑 THE HOUSE RULE I ALREADY KNEW, APPLIED ONE LEVEL TOO SHALLOW: a
      // Supabase call naming something the schema does not have returns an
      // ERROR, not a crash. I had internalised that for COLUMN names and
      // missed it for ENUM VALUES, which fail exactly the same way.
      //
      // ── 🔑 AND IT READ AN UNBOUNDED SUBSET (CTRL-B1 build 3, 2026-09-22) ──
      // The query below carried no `.limit()` and no `.range()`. PostgREST caps
      // rows server-side, so past that cap this returned an ARBITRARY SUBSET
      // with no error and no flag — and a money guard that reads a subset
      // passes on the duplicate it never loaded, in the reassuring shape of
      // "no duplicates found". Same family as the enum bug above: the read was
      // wrong and the failure looked like a clean answer.
      //
      // ⚠ The cap is Supabase PLATFORM config — not in this repo, not in the
      // database, and NOT measured. So nothing here depends on its value.
      //
      // TWO READS NOW, because the two verdicts have different reach:
      //   · SAME ORDER — the only source of the BLOCKING `refuse` verdict.
      //     Narrowed with `.eq('order_id', …)`, so it is bounded by the
      //     payments on one bill and can never be truncated in practice.
      //   · CROSS ORDER — the `warn` verdict, which must survive the BDO rail
      //     where the bank wraps our code in theirs. `compareReferences`
      //     catches that by NORMALISING both sides, and SQL cannot, because the
      //     normalisation strips the characters an `ilike` would match on. So
      //     it is paged exhaustively rather than narrowed.
      const priorsScan = await scanAllPriors<{
        payment_id: string;
        order_id: string;
        reference_number: string | null;
        status: string;
      }>(async (from, to) => {
        const { data, error } = await admin
          .from('payments')
          .select('payment_id, order_id, reference_number, status')
          .neq('payment_id', paymentId)
          .in('status', MONEY_STATUSES)
          .order('payment_id', { ascending: true })
          .range(from, to);
        if (error) return { ok: false, error: error.message };
        return { ok: true, rows: (data ?? []) as Array<{
          payment_id: string;
          order_id: string;
          reference_number: string | null;
          status: string;
        }> };
      });
      const others = priorsScan.ok ? priorsScan.rows : null;
      const othersErr = priorsScan.ok ? null : { message: priorsScan.error };

      // 🔑 A MONEY GUARD THAT CANNOT READ MUST NOT PASS. Swallowing this is
      // what made the bug above invisible: "the check found nothing" and "the
      // check could not run" produced identical, reassuring behaviour. Refuse
      // instead, so a schema change is loud on the first payment rather than
      // silent for a month.
      if (othersErr) {
        return {
          ok: false,
          duplicate: true,
          blocking: true,
          message:
            'Could not check this reference against previous payments, so it is not safe ' +
            'to confirm yet. This is a fault on our side — the check itself failed.',
        };
      }
      const verdict = classifyDuplicate({
        reference: mine.reference_number,
        orderId: mine.order_id,
        priors: ((others ?? []) as {
          payment_id: string;
          order_id: string;
          reference_number: string | null;
          status: string;
        }[]).map((o) => ({
          paymentId: o.payment_id,
          orderId: o.order_id,
          referenceNumber: o.reference_number,
          status: o.status,
        })),
      });
      if (verdict.kind === 'refuse') {
        return { ok: false, duplicate: true, message: verdict.message, blocking: true };
      }
      if (verdict.kind === 'warn' && !args.acknowledgeDuplicate) {
        return { ok: false, duplicate: true, message: verdict.message, blocking: false };
      }
    }
  }
  // State-machine guard (Task 8 pilot hardening, 2026-06-01): only flip
  // pending → matched. If the row was already matched/rejected (race with
  // another admin, double-click after 503, stale page render), the WHERE
  // clause filters it out and the .single() below raises — surface to the
  // admin as "Payment already resolved" instead of silently re-firing the
  // downstream activation + payout + receipt + notification fan-out.
  const { data: payment, error: pErr } = await admin
    .from('payments')
    .update({
      status: 'matched',
      admin_notes: adminNotes,
      reviewed_by_user_id: byGateway ? null : userId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('payment_id', paymentId)
    .eq('status', 'pending')
    .select('order_id, user_id, amount_php')
    .maybeSingle();
  if (pErr) {
    await insertFaultLog({
      event_type: 'SUPABASE_SAVE_ERROR',
      element_name: 'Approve payment — mark payment matched',
      file_path: 'app/admin/payments/actions.ts',
      error_message: pErr.message,
      payload_snapshot: { paymentId, promoteOrder },
    });
    throw new Error(pErr.message);
  }
  if (!payment) {
    // Either the payment_id doesn't exist or it's already been resolved.
    // Re-read so we can give the admin a useful message.
    const { data: existing } = await admin
      .from('payments')
      .select('status')
      .eq('payment_id', paymentId)
      .maybeSingle();
    if (!existing) throw new Error('Payment not found');
    throw new Error(
      alreadyDecidedWords(existing.status),
    );
  }

  // Look up the order so the notification can link directly + name the order,
  // and read its `service_key`.
  const { data: order } = await admin
    .from('orders')
    // `status` added 2026-09-22 (CTRL-B1 build 2): the promote below now has a
    // precondition, and it could not have one while the status was never read.
    .select('event_id, user_id, vendor_profile_id, public_id, reference_code, service_key, requested_total_php, confirmed_total_php, voucher_discount_centavos, status')
    .eq('order_id', payment.order_id)
    .maybeSingle();

  // Day 3 voucher sprint: ledger write for the payment_approved transition.
  // Snapshot the amount in centavos + the admin's userId. Best-effort —
  // appendLedger never throws.
  await appendLedger(admin, {
    order_id: payment.order_id,
    event_type: 'payment_approved',
    actor_user_id: userId,
    actor_role: byGateway ? 'system' : 'admin',
    amount_centavos: Math.round(Number(payment.amount_php) * 100),
    payment_id: paymentId,
    metadata: {
      service_key: order?.service_key ?? null,
      admin_notes: adminNotes,
    },
  });

  // Best-effort — a notification write must NEVER fail the reconciliation.
  // The payment is already matched (the critical write above committed); if
  // notifying the buyer throws, the admin should still see a clean success
  // rather than a 500 that makes them re-click an already-done approval.
  try {
    await notifyBuyerIfAny(payment.user_id, {
      type: 'payment_matched',
      // Names the order: this notice used to identify nothing at all, so a
      // buyer with more than one open order could not tell which was paid.
      title: customerOrderName(order)
        ? `Payment of ${formatPhp(payment.amount_php)} matched · order ${customerOrderName(order)}`
        : `Payment of ${formatPhp(payment.amount_php)} matched`,
      body: adminNotes ?? 'The Setnayan team confirmed your payment.',
      relatedUrl: noticeLinkFor(order, payment.order_id, payment.user_id),
    });
  } catch (e) {
    console.error('payment_matched notification failed (non-fatal):', e);
  }

  // Did this approval FULLY reconcile the order to 'paid'? SKU activation below
  // is gated on this (shouldProvisionOnApproval) so a partial/short payment —
  // or an approval with "promote" unchecked — never provisions the full SKU.
  let reconciledToPaid = false;
  // A8·A-10: the receipt's outcome travels back to the desk.
  let receipt: 'issued' | 'not_needed' | 'failed' | null = null;

  if (promoteOrder) {
    // SHORTFALL GUARD (2026-06-25): an order must not be marked fully 'paid'
    // (which issues a receipt + fires vendor payouts) unless the MATCHED payments
    // cover the gross owed — base + the CONFIGURED rate (0 today), net of any voucher. The
    // payment above is matched either way; a short/partial transfer simply must
    // NOT promote the order. The admin leaves "promote to paid" off to record it
    // as partial, or re-runs once the balance is matched. Closes the audit's
    // "short transfer silently passes on the happy path" gap.
    const { data: orderPayments, error: orderPaymentsErr } = await admin
      .from('payments')
      .select('amount_php, status')
      .eq('order_id', payment.order_id);
    // A8·A-3: an unread payments list is not "₱0 received". Say it plainly, name no peso figure, and do not promote.
    if (orderPaymentsErr) {
      logQueryError('approvePaymentCore.orderPayments', orderPaymentsErr);
      return {
        ok: false,
        shortfall: true,
        message:
          'Payment matched, but the order was NOT marked paid: couldn’t check what was received on this order. ' +
          'Try “Also mark order as paid” again in a moment.',
      };
    }
    const matchedTotal = (orderPayments ?? [])
      .filter((p) => p.status === 'matched')
      .reduce((acc, p) => acc + Number(p.amount_php), 0);
    if (order && order.requested_total_php != null) {
      const owed = orderGrossOwed({
        requestedTotalPhp: Number(order.requested_total_php),
        confirmedTotalPhp:
          order.confirmed_total_php != null ? Number(order.confirmed_total_php) : null,
        voucherDiscountPhp:
          order.voucher_discount_centavos != null
            ? Number(order.voucher_discount_centavos) / 100
            : 0,
        // Vendor charm prices (₱999 branch add-on, tiers, tokens) are quoted
        // ALL-IN — the stored total already includes VAT, so owed = that total,
        // not total×1.12. Without this the guard demanded base×1.12 and stranded
        // every vendor order "matched but never promoted" (owner-locked
        // 2026-07-05; see isVatInclusiveServiceKey + DECISION_LOG).
        vatInclusive: isVatInclusiveServiceKey(order.service_key),
      });
      reconciledToPaid = orderReconciledToPaid({
        matchedTotalPhp: matchedTotal,
        owedPhp: owed,
      });
      if (!reconciledToPaid) {
        // A short/partial transfer is a NORMAL business case — it must not
        // promote the order, but it must NOT crash the admin with a generic
        // 500 either. The payment is already matched (recorded); surface the
        // "why" as an inline notice on the queue instead of an uncaught throw,
        // so the admin can record it as partial or chase the balance. (Was a
        // `throw new Error(...)` that rendered the generic error page — see
        // DECISION_LOG 2026-07-05.) Returning here (rather than redirecting
        // in-line) is what lets the single + batch callers each surface this
        // their own way; either way activation below does NOT run for a
        // short-paid order, and the order was never promoted.
        const notice =
          `Payment matched, but the order was NOT marked paid: ` +
          // `owed` already IS the amount owed at the configured rate (0 today),
          // so naming a 12% VAT inside it was describing a tax that is not in
          // the figure. Owner 2026-08-20: remove the 12%.
          `${formatPhp(matchedTotal)} received vs ${formatPhp(owed)} owed — ` +
          `${formatPhp(owed - matchedTotal)} short. Leave “Also mark order as paid” unchecked to ` +
          `record it as partial, or promote once the balance is paid.`;
        return { ok: false, shortfall: true, message: notice };
      }
    } else {
      // No stored total to reconcile against (legacy/ad-hoc order with a null
      // requested_total_php). The admin's explicit "promote to paid" governs —
      // there is no shortfall basis to check — so the order does reach 'paid'.
      reconciledToPaid = true;
    }

    // Capture the update result. If this silently failed we'd notify
    // the buyer "your order is paid" while the DB row still says
    // pending — and downstream payout / receipt logic would diverge.
    // Fail loudly so the admin can re-run rather than leaking a
    // half-promoted order.
    // 🔒 THE PRECONDITION (CTRL-B1 build 2, 2026-09-22). This update used to
    // carry NO condition on the status it was LEAVING, so a payment could be
    // approved against a `cancelled`, `refunded` or already-`paid` order —
    // re-running `activateOrderSku`, which re-activates the SKU, re-schedules
    // payouts and re-grants Papic credits and the couple's gift.
    //
    // Refused BEFORE the write, so the admin is told which status stopped it
    // rather than reading an unexplained no-op. The payment stays matched and
    // recorded; only the promotion is withheld.
    if (!canPromoteOrderToPaid(order?.status)) {
      return { ok: false, notPromotable: true, message: promotionRefusedReason(order?.status) };
    }

    // 🔑 AND THE SAME RULE IN THE WHERE CLAUSE — not belt-and-braces, a race.
    // The check above read a row fetched earlier in this request; a second admin
    // approving the same payment between the two would promote twice. The `.in()`
    // makes the database the arbiter, and `.select()` makes the outcome COUNTABLE:
    // a zero-row UPDATE is success-shaped, and without the rows back this would
    // report "paid" for a promote that changed nothing.
    const { data: promoted, error: promoteErr } = await admin
      .from('orders')
      .update({ status: 'paid', updated_at: new Date().toISOString() })
      .eq('order_id', payment.order_id)
      .in('status', PROMOTABLE_ORDER_STATUSES)
      .select('order_id');
    if (!promoteErr && (promoted ?? []).length === 0) {
      // Lost the race, or the status moved under us. Not a fault — an answer.
      return { ok: false, notPromotable: true, message: promotionRefusedReason(order?.status) };
    }
    if (promoteErr) {
      await insertFaultLog({
        event_type: 'SUPABASE_SAVE_ERROR',
        element_name: 'Approve payment — promote order to paid',
        file_path: 'app/admin/payments/actions.ts',
        error_message: promoteErr.message,
        payload_snapshot: { paymentId, orderId: payment.order_id, serviceKey: order?.service_key ?? null },
      });
      throw new Error(
        `Failed to promote order ${payment.order_id} to paid: ${promoteErr.message}`,
      );
    }

    // Best-effort (same contract as payment_matched above): the order is
    // already promoted to 'paid'; a notification failure must not surface a
    // 500 that makes the admin think the fully-successful approval failed.
    try {
      await notifyBuyerIfAny(payment.user_id, {
        type: 'order_paid',
        title: orderSubject('Your order is marked paid', 'marked paid', order),
        // 🪤 THIS BODY USED TO PROMISE THE WRONG PARTY'S WORK. It read "Your
        // order is fully paid. We'll start work right away." — sent, on a
        // booking fee, to the SUPPLIER who does the work. Setnayan starts
        // nothing when a shop settles the fee it owes us. Keyed on the same
        // lane as the link, so a notice cannot route right and still address
        // the reader as a couple.
        body: orderPaidBodyForRow(order, payment.order_id, payment.user_id),
        relatedUrl: noticeLinkFor(order, payment.order_id, payment.user_id),
      });
    } catch (e) {
      console.error('order_paid notification failed (non-fatal):', e);
    }

    // Couple referral rewards — QUALIFYING EVENT is this buyer's FIRST PAID
    // ORDER. If they signed up via a ?refc= code, the hook marks their open
    // redemption qualified and (when the admin-managed reward is set) mints the
    // two single-use reward vouchers. after() runs post-response so it never
    // delays the admin's reconciliation click; the helper is best-effort and
    // never throws. Idempotent — the redemption lookup only matches an `open`
    // row, so re-approvals / partial-then-full flows can't double-mint.
    // A GUEST order has no account, so there is no referral to qualify and no
    // person to attribute the funnel event to — skip both rather than passing a
    // null id down two helpers that reasonably assume a buyer exists.
    if (payment.user_id) {
      after(() => qualifyReferralOnFirstPaidOrder(payment.user_id as string));
    }

    // Auto-issue an app transaction receipt — one per order. This is NOT a
    // BIR Official Receipt (the actual BIR OR is issued separately, offline).
    // The unique constraint on receipts.order_id makes the insert idempotent
    // across retries; subsequent runs silently no-op.
    receipt = await issueReceiptForOrder({ admin, orderId: payment.order_id });

    // Vendor Payout dispatcher (locked 2026-05-16). If this order is linked
    // to a vendor_profile (vendor_profile_id column on orders, populated by
    // the legacy Setnayan Pay cart flow), schedule the payout rows now.
    // Verified vendors get a single T+1 immediate stage; coming_soon /
    // demoted get the 20/60/20 staged release.
    //
    // No-op when the order isn't a vendor booking (vendor_profile_id NULL)
    // — couples buying Setnayan SKUs don't trigger vendor payouts. Failures
    // here NEVER block the payment-approval flow; payouts can be retried
    // from /admin/payouts.
    //
    // Retired 2026-05-28 V2 cutover — Setnayan Pay 5% convenience fee is
    // retired entirely; Setnayan is now a software publisher, not a
    // marketplace intermediary, and vendor bookings settle directly
    // off-platform. This dispatcher stays wired for any
    // legacy orders still carrying vendor_profile_id; new V2 orders won't
    // route through it.
    try {
      await schedulePayoutsForOrder({
        admin,
        orderId: payment.order_id,
        actorUserId: userId,
      });
    } catch (e) {
      console.error('supplier payout scheduling failed (non-fatal):', e);
    }
  }

  // Per-SKU activation dispatcher (PR3 hardening). Provisions the SKU side
  // effect (SETNAYAN_AI boolean, concierge state machine, vendor branch flag,
  // Papic seats, …).
  //
  // MONEY FIX (c): this MUST fire only when the order actually reaches
  // status='paid' — i.e. the admin promoted it AND the matched payments fully
  // reconcile the amount owed (shouldProvisionOnApproval). A prior "PR4
  // dead-unlock repair" (2026-06-15) moved it OUT of the promote block so it
  // ran on EVERY approval, reasoning that a matched payment = owned capability.
  // But that let approving a ₱1 partial payment (or approving with "promote"
  // unchecked) provision the FULL SKU without full payment — directly
  // contradicting the shortfall notice at the top of the promote block ("the
  // order was NOT marked paid"). Provisioning now tracks 'paid', not merely
  // 'matched'. (The separate ownership-CTA question — checkOrderOwnership()
  // counting a 'submitted' order as owned — is not provisioning and is out of
  // scope here.)
  //
  // Non-fatal by contract — activateOrderSku never throws, so a failed
  // activation leaves a recoverable state (admin re-runs / flips the row
  // manually) but never rolls back the already-approved payment. Hooks are
  // idempotent, so a later re-approval is safe. PR4 registers PAPIC_SEATS by
  // editing lib/sku-activation.ts, NOT this block.
  if (order && shouldProvisionOnApproval({ promoteOrder, reconciledToPaid })) {
    const activationCtx = {
      admin,
      // The approving admin's OWN session — required by any hook whose RPC
      // gates on is_console_admin()/is_admin(), because the service_role
      // client has no auth.uid() and is refused by the database. Built here
      // rather than inside the hook so the dependency is visible at the call
      // site. `createClient()` reads this request's cookies, so it is the
      // admin who just clicked Approve.
      sessionClient: byGateway ? undefined : await createClient(),
      orderId: payment.order_id,
      eventId: order.event_id ?? null,
      serviceKey: order.service_key ?? '',
      actorUserId: userId,
    };
    // Deep Search runs a 10–30s live web + AI pass inside its activation hook.
    // Awaiting it here would hold the admin's Approve click open for the whole
    // run — and a request timeout could strand the order half-activated but
    // re-clickable. Defer it to after(): approval returns fast, and the hook is
    // idempotent (ledger + UNIQUE(order_id) guards) so the post-response run is
    // safe. Every other SKU's hook is fast → stays synchronous so a failure still
    // surfaces on this response.
    if (activationCtx.serviceKey === VENDOR_DEEP_SEARCH_SKU_CODE) {
      after(() => activateOrderSku(activationCtx));
    } else {
      await activateOrderSku(activationCtx);
    }
  }

  // Fully successful. The caller owns revalidation:
  //   • the admin queue (/admin/payments, /admin/payouts) revalidates
  //     synchronously so the row reflects the approval on this response;
  //   • the broad couple-facing `/dashboard` layout revalidate is DEFERRED to
  //     after() by the caller (2026-07-05) — that re-render can hit a
  //     render-time fault in a couple page (Sentry JAVASCRIPT-NEXTJS-B) which
  //     would otherwise surface a generic 500 to the admin even though the
  //     approval fully succeeded, making them re-click an already-done
  //     reconciliation. Post-response it can't. See DECISION_LOG 2026-07-05.
  return receipt === 'failed' ? { ok: true, receiptFailed: true } : { ok: true };
}

async function schedulePayoutsForOrder(args: {
  admin: ReturnType<typeof createAdminClient>;
  orderId: string;
  actorUserId: string;
}): Promise<void> {
  const { admin, orderId, actorUserId } = args;

  // Pull the order + linked vendor + linked event date in one round-trip.
  const { data: orderRow } = await admin
    .from('orders')
    .select(
      `order_id, vendor_profile_id, confirmed_total_php, requested_total_php,
       setnayan_fee_bps, gateway_fee_centavos, payment_method_key, event_id,
       service_key,
       vendor:vendor_profiles!orders_vendor_profile_id_fkey(public_visibility),
       event:events!orders_event_id_fkey(event_date)`,
    )
    .eq('order_id', orderId)
    .maybeSingle();

  if (!orderRow) return;
  const row = orderRow as unknown as {
    order_id: string;
    vendor_profile_id: string | null;
    confirmed_total_php: number | null;
    requested_total_php: number;
    setnayan_fee_bps: number | null;
    gateway_fee_centavos: number | null;
    payment_method_key: string | null;
    event_id: string | null;
    service_key: string | null;
    vendor: { public_visibility: string | null } | null;
    event: { event_date: string | null } | null;
  };

  // Skip non-vendor orders silently — couples buying Setnayan SKUs don't
  // generate a vendor payout schedule.
  if (!row.vendor_profile_id) return;

  // MONEY-DIRECTION GUARD (M1): a vendor payout must only ever be dispatched
  // for a COUPLE BOOKING — i.e. an order where a couple paid Setnayan for a
  // vendor's service and we owe the vendor their net. A vendor BRANCH
  // activation order (`vendor_additional_branch__{id}`, owner-locked
  // 2026-06-05) runs the OTHER direction: the VENDOR pays Setnayan ₱999 for an
  // Enterprise sub-location. Those orders carry `vendor_profile_id` (the paying
  // vendor) but NO `event_id` (there's no wedding behind them), so the old
  // `if (!row.vendor_profile_id) return;` guard let them fall through and
  // wrongly queued a vendor PAYOUT — i.e. Setnayan would pay the vendor for an
  // order the vendor was paying US for.
  //
  // Two independent signals, either of which means "not a couple booking":
  //   1. No linked event   → couple bookings always carry an event_id.
  //   2. A branch service_key → the vendor-pays-Setnayan direction explicitly.
  // The event_id check alone is robust; the service_key check is belt-and-
  // suspenders for any other vendor-pays-Setnayan SKU that joins this code path.
  const isBranchOrder =
    !!row.service_key && branchIdFromServiceKey(row.service_key) !== null;

  // 🔴 M1 EXTENDED 2026-09-18 — THE TWO SIGNALS ABOVE BOTH MISS A PER-EVENT
  // SUPPLIER PURCHASE. `vendor_3d_booth_event` and `vendor_papic_portfolio_pack`
  // carry a REAL `event_id` (there is genuinely a wedding behind them) and
  // neither is a branch key, so approving a supplier's ₱500 payment scheduled
  // ~₱447.50 to be paid BACK to that supplier. The comment above hoped the
  // service_key check was "belt-and-suspenders for any other
  // vendor-pays-Setnayan SKU that joins this code path" — it only ever knew
  // about branches.
  //
  // 🔑 The direction of money is a property of the SKU, not of whether a
  // wedding is attached. It is now declared as ONE LIST in
  // lib/vendor-pays-setnayan.ts instead of inferred from two proxies that
  // happen to correlate. The older checks stay: this one is authoritative
  // about the SKUs we know, and `!row.event_id` still catches an
  // account-level order whose SKU nobody has classified yet.
  if (vendorPaysSetnayan(row.service_key) || !row.event_id || isBranchOrder) return;

  const basePhp = Number(row.confirmed_total_php ?? row.requested_total_php ?? 0);
  if (basePhp <= 0) return;

  // Gross = base + the CONFIGURED rate (0 today), never a hardcoded 12%.
  const { gross } = computeVatFromBase(basePhp, await getEffectiveVatRatePct(admin));
  const grossCentavos = phpToCentavos(gross);

  // Effective convenience-fee bps: a per-order snapshot wins (orders.setnayan_fee_bps,
  // captured at checkout) so historical orders keep their original fee; otherwise
  // use the admin-set platform fee from platform_settings, which itself falls back
  // to the 5.0% code constant when unset (= unchanged behavior pre-migration).
  const effectiveFeeBps =
    row.setnayan_fee_bps ?? (await getSetnayanFeeBps(admin));

  const breakdown = computePayoutBreakdown({
    grossCentavos,
    setnayanFeeBps: effectiveFeeBps,
    gatewayFeeCentavos: row.gateway_fee_centavos ?? undefined,
  });

  // Write the breakdown back onto the order row so receipts / vendor surfaces
  // can read it without re-computing.
  await admin
    .from('orders')
    .update({
      gateway_fee_centavos: breakdown.gatewayFeeCentavos,
      bir_withholding_centavos: breakdown.birWithholdingCentavos,
      vendor_net_centavos: breakdown.vendorNetCentavos,
      disbursement_fee_centavos: breakdown.disbursementFeeCentavos,
      updated_at: new Date().toISOString(),
    })
    .eq('order_id', orderId);

  const verificationState = resolveVendorVerificationState({
    public_visibility: row.vendor?.public_visibility ?? null,
  });

  await dispatchVendorPayouts(admin, {
    orderId,
    vendorProfileId: row.vendor_profile_id,
    verificationState,
    paidAt: new Date().toISOString(),
    eventDate: row.event?.event_date ?? null,
    breakdown,
    // Default disbursement rail until the vendor sets a preferred one in
    // their profile (V1.5 field). `maya_account` maps to the spec's
    // 'maya' rail in the legacy `payout_method` CHECK column on
    // vendor_payouts (migration 20260516020000).
    payoutMethod: 'maya_account',
    actorUserId,
  });
}

async function issueReceiptForOrder(args: {
  admin: ReturnType<typeof createAdminClient>;
  orderId: string;
}): Promise<'issued' | 'not_needed' | 'failed'> {
  const { admin, orderId } = args;

  // A8·A-10: every read and the insert are checked — a receipt that did not issue is reported to the desk, never
  // silent. (Display only: no amount is computed differently.)
  // Skip if a receipt was already issued for this order.
  const { data: existing, error: existingErr } = await admin
    .from('receipts')
    .select('receipt_id')
    .eq('order_id', orderId)
    .maybeSingle();
  if (existingErr) {
    logQueryError('issueReceiptForOrder (receipts existing)', existingErr);
    return 'failed';
  }
  if (existing) return 'not_needed';

  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('user_id, service_key, confirmed_total_php, requested_total_php, voucher_discount_centavos, event_id, shop:vendor_profiles!orders_vendor_profile_id_fkey(business_name)')
    .eq('order_id', orderId)
    .maybeSingle();
  if (orderErr || !order) {
    if (orderErr) logQueryError('issueReceiptForOrder (orders)', orderErr);
    return 'failed';
  }

  // For customer SKUs the order's *_total_php fields are the **pre-VAT base**
  // (the value Setnayan quotes); VAT is added on top, so the buyer paid
  // base + 12%. For vendor charm prices the stored total is ALREADY the
  // all-in gross (VAT baked in) — see isVatInclusiveServiceKey.
  //
  // #3 (money bug-hunt 2026-06-26): a BIR Official Receipt must reflect the
  // amount actually paid. `requested_total_php` is the PRE-voucher base, so a
  // voucher-discounted order whose `confirmed_total_php` is still NULL was
  // getting a receipt overstating the pre-VAT/VAT/gross. Mirror `orderGrossOwed`:
  // net the voucher discount off the requested base when not yet confirmed.
  const voucherDiscountPhp = Number(order.voucher_discount_centavos ?? 0) / 100;
  const storedTotal =
    order.confirmed_total_php != null
      ? Number(order.confirmed_total_php)
      : Math.max(0, Number(order.requested_total_php ?? 0) - voucherDiscountPhp);
  if (storedTotal <= 0) return 'not_needed';

  // The buyer, when there is one. A GUEST order (owner-locked 2026-07-29) has
  // `user_id` NULL — nobody to look up — so the receipt is issued to whatever
  // name the payer typed on the payment form, falling back to
  // "Guest of <event>".
  //
  // ⚠ BIR: an anonymous Official Receipt is FLAGGED FOR THE ACCOUNTANT, not
  // blocked. The transaction happened, the money is real, and a receipt that
  // refuses to exist because the payer had no account is worse for the audit
  // trail than one that says who we honestly know them to be. (Standing
  // interim-payments default: document, don't block.)
  const { data: buyer } = order.user_id
    ? await admin
        .from('users')
        .select('email, display_name')
        .eq('user_id', order.user_id)
        .maybeSingle()
    : { data: null };

  let guestReceiptFallback: string | null = null;
  if (!order.user_id) {
    // `events.display_name`, NOT `event_name` — the latter does not exist on the
    // table, and a query naming a phantom column returns an error that a
    // `?? null` would quietly render as "no event". (Phantom-column class: 26
    // live bugs, same shape.)
    const { data: guestRow } = await admin
      .from('papic_guest_orders')
      .select('payer_name, event:events(display_name)')
      .eq('order_id', orderId)
      .maybeSingle();
    guestReceiptFallback = guestReceiptName(
      (guestRow as { payer_name?: string | null } | null)?.payer_name ?? null,
      ((guestRow as { event?: { display_name?: string | null } | null } | null)?.event
        ?.display_name as string | null) ?? null,
    );
  }

  const shopName = order.event_id || !order.service_key?.startsWith('vendor_') ? null : ((order.shop as { business_name?: string | null } | null)?.business_name?.trim() || null);

  // VAT-inclusive vendor orders: back the VAT OUT of the gross so the receipt's
  // pre_vat + vat sum to the ₱999 actually paid (not ₱999 + ₱119.88). Customer
  // orders: build VAT UP from the pre-VAT base, unchanged.
  // ONE rate, resolved once, used by BOTH branches and WRITTEN DOWN.
  //
  // 🚨 THE RECEIPT USED TO DECLARE A TAX SETNAYAN DOES NOT CHARGE, TWO WAYS.
  // (a) The insert below never passed `vat_rate_pct`, so it fell to the column
  //     DEFAULT of 12.00 — on a customer receipt whose VAT amount was correctly
  //     ₱0.00. The printed document read "VAT @ 12%  ₱0.00": it contradicted
  //     itself in front of the buyer.
  // (b) The vendor branch called `computeVatFromGross` with no rate at all, and
  //     that argument defaulted to 12 — so a ₱999 receipt actually stated ~₱107
  //     of VAT, a tax this business is not registered to collect, on a document
  //     the vendor hands to their accountant.
  // Nobody had met either one only because no receipt has ever been generated.
  //
  // 🔑 AND NOTHING WOULD HAVE COMPLAINED. The table's CHECK constraint only
  // asserts pre_vat + vat ≈ gross; it never cross-checks the RATE against the
  // amount. So the row inserts cleanly and is wrong — accepted, not rejected.
  const vatRatePct = await getEffectiveVatRatePct(admin);
  const { preVat, vat, gross } = isVatInclusiveServiceKey(order.service_key)
    ? computeVatFromGross(storedTotal, vatRatePct)
    : computeVatFromBase(storedTotal, vatRatePct);

  // or_serial defaults from public.or_serial_seq (atomic) — don't pass it.
  // The display "Transaction No." is composed at read-time via formatReceiptNumber().
  const { error: insertErr } = await admin.from('receipts').insert({
    order_id: orderId,
    user_id: order.user_id ?? null,
    issued_to_email: buyer?.email ?? 'unknown@setnayan.com',
    // A shop's own bill (no event) is the shop's, whoever of the team started or paid it.
    issued_to_name: shopName ?? buyer?.display_name ?? guestReceiptFallback,
    pre_vat_php: preVat,
    vat_rate_pct: vatRatePct,
    vat_amount_php: vat,
    gross_total_php: gross,
  });
  if (insertErr) {
    logQueryError('issueReceiptForOrder (receipts insert)', insertErr);
    return 'failed';
  }
  return 'issued';
}
