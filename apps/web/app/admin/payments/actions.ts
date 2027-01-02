'use server';

import { isRedirectError } from 'next/dist/client/components/redirect-error';

import { requireAdminCan } from '@/lib/admin/can.server';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
// Shared admin gate (council fix #1 2026-07-09) — same Forbidden contract the
// local requireAdmin had before it was promoted to lib/admin/require-admin.ts.
import { requireAdminAction as requireAdmin } from '@/lib/admin/require-admin';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { guestPaymentRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { receivingAccounts } from '@/lib/payment-channels';
import { NOT_RECEIVED_REASONS, dropReceived, isNotReceivedReason, leaveReceived, matchReceived } from './received';
import { undoAutoMatch } from './received-auto';
import {
  refundNeedsTwoAdmins,
  REFUND_TWO_ADMIN_THRESHOLD_PHP,
} from '@/lib/two-admin-promise';
import { formatPhp, isDecisivePaymentMatch } from '@/lib/orders';
import { fetchPlatformSettingsMeasured } from '@/lib/platform-settings';
import { releasePayoutHold } from '@/lib/payouts';
// Day 3 of the voucher + inline-checkout sprint (CLAUDE.md 2026-05-29 Day 3
// row). All admin payment-state transitions append a row to public.order_ledger
// via the canonical helper. Best-effort writes — never throws, never blocks
// the parent mutation. See lib/ledger.ts for the contract.
import { appendLedger } from '@/lib/ledger';
// Per-SKU activation dispatcher (PR3 hardening). After approvePayment flips an
// order to 'paid', SOME SKUs need a side effect to unlock the capability
// (concierge state machine, Setnayan AI boolean, vendor branch flag). The
// dispatcher owns those hooks behind a frozen, extensible map — non-fatal by
// contract (activateOrderSku never throws). PR4 registers PAPIC_SEATS there,
// never by re-editing approvePayment. Replaces the three hardcoded
// service_key branches that used to live in the promoteOrder block.
//
// Merge note (2026-06-14): main concurrently added the OLD-style inline
// concierge + SETNAYAN_AI + vendor-branch activation to this file; that work
// is fully subsumed by this dispatcher — lib/sku-activation.ts already
// registers `concierge_complete`, `SETNAYAN_AI`, and the branch-prefix hook —
// so main's inline imports/constants are dropped here (typecheck confirms
// nothing else references them).
import { NOT_A_BOOKING_FEE_BILL } from '@/lib/vendor-booking-fees';
import { deactivateOrderSku } from '@/lib/sku-activation';
import { mayaPaymentIdForOrder, readMayaReversalLive, reverseOnMaya } from '@/lib/maya-reversal.server';
import { MAYA_NO_LONGER_LINE, MAYA_UNREACHABLE_LINE } from '@/lib/maya-reversal';
import { customerOrderName } from '@/lib/order-naming';
import { manilaTodayISO } from '@/lib/event-board';
import { orderNoticeLinkForRow as noticeLinkFor } from '@/lib/pay-back-link';
import { canLogPaymentAgainstOrder } from '@/lib/order-promotion-rule';
import {
  convertOrderToPapicCredits,
  moveOrderToNextEvent,
} from '@/lib/admin/service-remedies.server';
import { feeRefundMayGoOn } from '@/lib/booking-fee-given-back.server';
import { feeChoiceInWords, readFeeChoice, type FeeChoice, type FeeRefundAsks } from '@/lib/booking-fee-given-back';
import { notifyBuyerIfAny, alreadyDecidedWords, approvePaymentCore } from './approve-payment.server';
import { type RefundableOrder, applyRefund } from './apply-refund.server';

/**
 * ────────────────────────────────────────────────────────────────────────────
 * WHERE A NOTICE SENDS ITS READER — asked ONCE, of the shared resolver.
 * ────────────────────────────────────────────────────────────────────────────
 *
 * 🚨 MEASURED IN PRODUCTION, 2026-09-20, on the first real booking-fee payment
 * the owner approved (order `S89O-DW67KBQADN`, ref `SN9B7485DD`, ₱837.50, the
 * supplier Saysay). Two notifications and two emails reached the SUPPLIER, and
 * all four pointed at `/dashboard/cc47d373-…/orders/7d1a014d-…` — the COUPLE's
 * planning dashboard.
 *
 * 🔑 THE CAUSE WAS ONE EXPRESSION, COPIED SIX TIMES:
 *
 *     relatedUrl: order?.event_id
 *       ? `/dashboard/${order.event_id}/orders/${payment.order_id}`
 *       : null,
 *
 * It reads `event_id` as "the payer owns this celebration". On a booking fee
 * `event_id` only says *the fee is FOR this event*; the order's `user_id` is
 * the supplier and its `vendor_profile_id` is the shop being billed. Six
 * copies of a wrong assumption is six places to forget, which is why this is
 * now ONE call — and why the guard COUNTS the emit sites: a seventh notice
 * added later must come through here or the count no longer agrees.
 *
 * ⚖ AND IT IS NOT A SEPARATE RULE FROM THE `/pay` BACK LINK. Both render the
 * same `orderLane` in `lib/pay-back-link.ts`. Forking a second rule for the
 * second surface is how the first one came to be wrong here after it was
 * already fixed there.
 */
function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

/**
 * The desk URL an approve/record lands back on. It CARRIES THE SEARCH (row 13):
 * an admin who looked one order up and approved it must land on that order,
 * not on the newest-100 list where it may not even appear.
 */
function deskUrl(q: string | null, notice?: string, warn = false): string {
  const parts = ['filter=all'];
  if (q) parts.push(`q=${encodeURIComponent(q)}`);
  if (notice) parts.push(`notice=${encodeURIComponent(notice)}`);
  if (warn) parts.push('noticeType=warn');
  return `/admin/payments?${parts.join('&')}`;
}

/**
 * A8·A-2 / A8·E-13: a refusal is said ON THE DESK, never as the crash page.
 * A production build hides a thrown server-action message, so "needs a second
 * admin — the request is open in Approvals", "already refunded" and Maya's own
 * refusal never reached the admin. Every throw these presses make is a plain
 * sentence; it lands back on the opened payment (or the searched order) as a
 * warn notice. Redirects and not-found pass straight through.
 */
async function sayRefusalOnTheDesk<T>(formData: FormData, run: () => Promise<T>): Promise<T> {
  // A server caller that shows the refusal in its own place (Admin › Work) asks for the throw.
  if (formData.get('refusal') === 'throw') return run();
  try {
    return await run();
  } catch (err) {
    if (isRedirectError(err) || !(err instanceof Error)) throw err;
    const paymentId = nullIfBlank(formData.get('payment_id'));
    if (paymentId) {
      redirect(
        `/admin/payments?open=${encodeURIComponent(paymentId)}&notice=${encodeURIComponent(err.message)}&noticeType=warn`,
      );
    }
    redirect(deskUrl(deskQuery(formData.get('q')), err.message, true));
  }
}

/** A Focus `next` address — only `/admin` or `/admin?card=…`, never a URL from elsewhere. */
function focusNext(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  if (raw === '/admin') return raw;
  return /^\/admin\?card=[A-Za-z0-9%:_-]{1,120}$/.test(raw) ? raw : null;
}

/** The search term as the desk sanitises it — never fed raw to a URL. */
function deskQuery(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const q = raw.trim().slice(0, 64).replace(/[^A-Za-z0-9@_-]/g, '');
  return q.length > 0 ? q : null;
}

export async function approvePayment(formData: FormData) {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
  await requireAdminCan('payments', 'basic');
  const q = deskQuery(formData.get('q'));
  // ── RECORD A PAYMENT RECEIVED (owner 2026-10-01, admin rows 13–16) ────────
  // An intent branch, not a new exported action: the server-action budget is
  // at its ceiling, and recording money an admin SAW arrive is approval with
  // the "I paid" step done on the customer's behalf.
  if (formData.get('intent') === 'record') return recordPaymentReceived(userId, q, formData);
  // ── RECEIVED SCREENSHOTS FROM OUR BDO (owner 2026-11-17) ──────────────────
  // Three more intent branches for the same reason as 'record': no new route.
  // ⛔ 'received-match' approves ONLY because the admin pressed Match, and only
  // through approvePaymentCore. Nothing matches by itself in this phase.
  const intent = formData.get('intent');
  if (intent === 'received-drop') {
    await dropReceived(userId, formData);
    revalidatePath('/admin/payments');
    revalidatePath('/admin');
    return;
  }
  // A card opened from Focus carries `next` — the following card ("after you
  // act, the next one opens", v5 drawing). Only an /admin address is followed.
  const next = focusNext(formData.get('next'));
  // ⏳ Phase 2: Undo on a match that happened by itself, inside its 30 minutes.
  // The payment was never touched by the hold; the received row goes back.
  if (intent === 'received-undo') {
    const res = await undoAutoMatch(userId, formData);
    revalidatePath('/admin/payments');
    revalidatePath('/admin');
    if (next && !res.warn) redirect(next);
    redirect(deskUrl(q, res.notice, res.warn));
  }
  if (intent === 'received-leave') {
    // A8·A-19: "Set aside" with no reason picked used to do nothing and say nothing; it now says what to do,
    // the same way "Not received" does.
    const leaveReason = formData.get('reason');
    if (leaveReason !== 'later' && leaveReason !== 'not_setnayan') {
      redirect(deskUrl(q, 'Pick why to set it aside.', true));
    }
    await leaveReceived(formData);
    revalidatePath('/admin/payments');
    revalidatePath('/admin');
    if (next) redirect(next);
    return;
  }
  if (intent === 'received-match') {
    const res = await matchReceived(userId, formData, approvePaymentCore);
    revalidatePath('/admin/payments');
    revalidatePath('/admin/payouts');
    revalidatePath('/admin');
    after(() => revalidatePath('/dashboard', 'layout'));
    if (res.openPaymentId) {
      redirect(`/admin/payments?open=${encodeURIComponent(res.openPaymentId)}&notice=${encodeURIComponent(res.notice)}&noticeType=warn`);
    }
    if (next && !res.warn) redirect(next);
    redirect(deskUrl(q, res.notice, res.warn));
  }
  // "Not received ▾" on a Buyer-says-paid card — the SHIPPED reject / ask-again
  // actions, with the reason's words as the note. Nothing new decides money.
  if (intent === 'received-not') {
    const reason = formData.get('reason');
    const paymentId = formData.get('payment_id');
    if (!isNotReceivedReason(reason) || typeof paymentId !== 'string' || paymentId === '') {
      redirect(deskUrl(q, 'Pick why it was not received.', true));
    }
    const fd = new FormData();
    fd.set('payment_id', paymentId);
    // The desk's own handler says the refusal, so it asks for the throw (as Work does).
    fd.set('refusal', 'throw');
    if (reason === 'unreadable') {
      fd.set('admin_resubmit_notice', NOT_RECEIVED_REASONS.unreadable.notes);
      await requestPaymentResubmit(fd);
    } else {
      fd.set('admin_notes', NOT_RECEIVED_REASONS[reason].notes);
      await rejectPayment(fd);
    }
    revalidatePath('/admin');
    redirect(next ?? deskUrl(q, reason === 'unreadable' ? 'Asked them for a clearer photo.' : 'Marked not received.'));
  }

  const paymentId = formData.get('payment_id');
  const adminNotes = nullIfBlank(formData.get('admin_notes'));
  const promoteOrder = formData.get('promote_order') === 'on';
  if (typeof paymentId !== 'string') throw new Error('Invalid input');

  const admin = createAdminClient();
  // Another admin (or a second tab) decided it first, or the save failed: said on the desk, never the crash page.
  const outcome = await sayRefusalOnTheDesk(formData, () =>
    approvePaymentCore({
      admin,
      userId,
      paymentId,
      adminNotes,
      promoteOrder,
      // Only ever true because the admin ticked the box after READING the
      // warning that named the other order. It cannot unlock the same-order
      // case, which the core refuses regardless.
      acknowledgeDuplicate: formData.get('acknowledge_duplicate') === 'on',
    }),
  );
  if (!outcome.ok) {
    // Shortfall or duplicate — surface the same inline warn notice + URL the guard used
    // before it was hoisted into the core helper. A NEXT_REDIRECT control exit,
    // so (exactly like the prior in-line throw/redirect) nothing below runs.
    redirect(deskUrl(q, outcome.message, true));
  }
  // The admin's OWN views revalidate synchronously so the queue reflects the
  // approval on this response.
  revalidatePath('/admin/payments');
  revalidatePath('/admin/payouts');
  // Couple-facing surfaces refresh a beat later, post-response — see the note
  // in approvePaymentCore's provisioning block for why this is deferred.
  after(() => revalidatePath('/dashboard', 'layout'));
  // A8·A-10: the payment is approved, but a receipt that did not issue is said on the desk, never silent.
  if (outcome.receiptFailed) {
    redirect(deskUrl(q, 'Payment approved, but its receipt did not issue. Open Records › Receipts and check before telling the buyer.', true));
  }
}

/**
 * Money arrived that nobody logged — a customer who paid and never pressed
 * "I paid", a transfer the owner spotted in the bank app. The admin records it
 * here and it goes straight through the SAME approval path.
 *
 * 🔑 THE ROW IS THE CUSTOMER'S ROW. It is written by the same helpers, in the
 * same shape, as the customer's own "I paid" (`logPayment` in
 * app/dashboard/[eventId]/orders/actions.ts): `paymentRowFor` binds it to the
 * order's BUYER (or `guestPaymentRowFor` for an order with no account) and
 * stamps it `pending`. Then `approvePaymentCore` — not a shortcut — flips it,
 * so the shortfall guard, the duplicate-reference rule, the receipt, payouts
 * and provisioning all run exactly as they do for any other payment.
 *
 * Refused, never guessed: a closed order (the same rule the customer's door
 * asks), an account that is not one of Setnayan's, an amount that is not a
 * positive number.
 */
async function recordPaymentReceived(
  adminUserId: string,
  q: string | null,
  formData: FormData,
): Promise<void> {
  const refuse = (message: string): never => redirect(deskUrl(q, message, true));

  const orderId = nullIfBlank(formData.get('order_id'));
  if (!orderId) refuse('Pick the order the money was for.');
  const amount = Number(nullIfBlank(formData.get('amount_php')) ?? NaN);
  if (!Number.isFinite(amount) || amount <= 0) refuse('Type the amount that arrived.');
  const paidAtRaw = nullIfBlank(formData.get('paid_at'));
  const paidAt =
    // 🗓 No date sent → today in MANILA, the same day the form's own date row opens on (walk 20 Dec 2026): the UTC day
    // is still yesterday until 8 a.m. here, and a payment recorded before breakfast was dated the day before.
    paidAtRaw && /^\d{4}-\d{2}-\d{2}$/.test(paidAtRaw) ? paidAtRaw : manilaTodayISO();
  const reference = nullIfBlank(formData.get('reference_number'))?.slice(0, 64) ?? null;
  const note = nullIfBlank(formData.get('admin_notes'))?.slice(0, 500) ?? null;
  const idempotencyKey = nullIfBlank(formData.get('client_idempotency_key'))?.slice(0, 64) ?? null;

  const admin = createAdminClient();

  // "Paid into" must be one of OUR accounts — the same id the customer's
  // picker posts, so the monthly-limit meter counts it (it matches by id).
  // A switched-OFF account still counts: money can land in it after it closed.
  const { settings, readFailed, accountsReadFailed } = await fetchPlatformSettingsMeasured(admin);
  if (readFailed || accountsReadFailed) {
    refuse('Couldn’t read our receiving accounts just now, so nothing was recorded. Try again.');
  }
  const channel = nullIfBlank(formData.get('channel'));
  if (!channel || !receivingAccounts(settings).some((a) => a.id === channel)) {
    refuse('Pick which of our accounts the money arrived in.');
  }

  const { data: orderRow, error: orderErr } = await admin
    .from('orders')
    .select('order_id, public_id, user_id, status')
    .eq('order_id', orderId!)
    .maybeSingle();
  if (orderErr) refuse('Couldn’t read that order just now, so nothing was recorded. Try again.');
  const order = orderRow as
    | { order_id: string; public_id: string | null; user_id: string | null; status: string }
    | null;
  if (!order) refuse('That order no longer exists.');
  // The customer's own door asks this exact question (CTRL-B1 build 2): money
  // attached to a closed order is money nothing will ever look at again.
  if (!canLogPaymentAgainstOrder(order!.status)) {
    refuse(
      `This order is “${order!.status}” and is no longer taking payments. Refund the money instead of recording it.`,
    );
  }

  const fields = {
    amount_php: Math.round(amount * 100) / 100,
    channel: channel!,
    reference_number: reference,
    paid_at: paidAt,
    client_idempotency_key: idempotencyKey,
  };
  const moneyWriter = createMoneyWriterClient();
  const { data: inserted, error: insErr } = await moneyWriter
    .from('payments')
    .insert(
      order!.user_id
        ? paymentRowFor({ userId: order!.user_id, verifiedOrderId: order!.order_id }, fields)
        : guestPaymentRowFor({ verifiedOrderId: order!.order_id, userId: null }, fields),
    )
    .select('payment_id')
    .maybeSingle();

  let paymentId = (inserted as { payment_id: string } | null)?.payment_id ?? null;
  if (insErr) {
    // 23505 on (order_id, client_idempotency_key) = the first press already
    // wrote it (a double tap, a retry). Find that row and carry on with it.
    if ((insErr as { code?: string }).code === '23505' && idempotencyKey) {
      const { data: prior } = await admin
        .from('payments')
        .select('payment_id, status')
        .eq('order_id', order!.order_id)
        .eq('client_idempotency_key', idempotencyKey)
        .maybeSingle();
      const p = prior as { payment_id: string; status: string } | null;
      if (p && p.status !== 'pending') {
        redirect(deskUrl(q ?? order!.public_id, 'That payment is already recorded.'));
      }
      paymentId = p?.payment_id ?? null;
    } else {
      await insertFaultLog({
        event_type: 'SUPABASE_SAVE_ERROR',
        element_name: 'Record a payment received (admin)',
        file_path: 'app/admin/payments/actions.ts',
        error_message: insErr.message,
        payload_snapshot: { orderId: order!.order_id, adminUserId },
      });
      refuse('Couldn’t record the payment. Nothing was saved — try again.');
    }
  }
  if (!paymentId) refuse('Couldn’t record the payment. Nothing was saved — try again.');

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'payment_recorded_by_admin',
    target_id: order!.order_id,
    actor_user_id: adminUserId,
    metadata: { payment_id: paymentId, public_id: order!.public_id, amount_php: fields.amount_php, channel },
  });
  // Non-fatal: the payment row and the ledger written by the core are the record.
  if (auditErr) console.error('[recordPaymentReceived] audit insert failed (non-fatal):', auditErr);

  const outcome = await approvePaymentCore({
    admin,
    userId: adminUserId,
    paymentId: paymentId!,
    adminNotes: note ?? 'Recorded by an admin from the payments desk',
    promoteOrder: true,
  });
  revalidatePath('/admin/payments');
  revalidatePath('/admin/payouts');
  revalidatePath('/admin/money');
  after(() => revalidatePath('/dashboard', 'layout'));
  const back = q ?? order!.public_id;
  if (!outcome.ok) {
    // The payment IS recorded and matched; only the order's promotion was held
    // back, and the message says why (short, duplicate, not promotable).
    redirect(deskUrl(back, `Recorded. ${outcome.message}`, true));
  }
  redirect(deskUrl(back, `Recorded ${formatPhp(fields.amount_php)} and confirmed.`));
}

/**
 * Server-side re-verification of the DECISIVE-MATCH predicate for one payment.
 * NEVER trust the client's checkbox — a hand-rolled POST could list any
 * payment_id. This re-loads the payment + its order fresh and re-runs the same
 * pure `isDecisivePaymentMatch` the queue used to render the badge, so the
 * batch path can only ever approve rows the server independently agrees are
 * clean. Only `pending` payments are eligible.
 */
async function isPaymentDecisiveById(
  admin: ReturnType<typeof createAdminClient>,
  paymentId: string,
): Promise<boolean> {
  const { data } = await admin
    .from('payments')
    .select(
      'status, amount_php, reference_number, order:orders!inner(reference_code, requested_total_php, confirmed_total_php, voucher_discount_centavos, service_key)',
    )
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (!data || data.status !== 'pending') return false;
  const order = (data as unknown as {
    order: {
      reference_code: string | null;
      requested_total_php: number | null;
      confirmed_total_php: number | null;
      voucher_discount_centavos: number | null;
      service_key: string | null;
    } | null;
  }).order;
  if (!order) return false;
  return isDecisivePaymentMatch({
    referenceNumber: (data as { reference_number: string | null }).reference_number,
    referenceCode: order.reference_code,
    amountPhp: Number((data as { amount_php: number }).amount_php),
    requestedTotalPhp: order.requested_total_php,
    confirmedTotalPhp: order.confirmed_total_php,
    voucherDiscountPhp:
      order.voucher_discount_centavos != null ? Number(order.voucher_discount_centavos) / 100 : 0,
    serviceKey: order.service_key,
  });
}

/**
 * Batch-approve every SELECTED clean-match payment.
 *
 * SAFETY MODEL — this is the admin ACTING on rows they've already reviewed, not
 * the system auto-approving on load:
 *   • Only payments the admin explicitly checked are submitted.
 *   • Each id is RE-VERIFIED server-side as a decisive clean match
 *     (isPaymentDecisiveById) before any write — a non-clean / shortfall /
 *     already-resolved row is skipped, never force-approved. This is the
 *     "only rows that pass the decisive-match test are batch-approvable"
 *     guarantee; there is deliberately no select-all-and-force path.
 *   • Approval runs through the SAME approvePaymentCore money path as the
 *     single-row action, so the shortfall guard, receipt, payout, and
 *     provisioning logic are all preserved unchanged. `promoteOrder` is true
 *     because a decisive match by definition fully covers the amount owed — but
 *     if that ever fails to reconcile at write time (stale row, concurrent
 *     partial), the core's shortfall guard still refuses to promote it and it's
 *     reported as a failure, not silently paid.
 *   • Per-row success/failure is aggregated into an inline notice; one bad row
 *     never aborts the rest.
 */
export async function batchApprovePayments(formData: FormData) {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
  await requireAdminCan('payments', 'basic');
  const ids = formData
    .getAll('batch_payment_ids')
    .filter((v): v is string => typeof v === 'string' && v.length > 0);
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) {
    redirect(
      `/admin/payments?filter=pending&notice=${encodeURIComponent(
        'No payments were selected.',
      )}&noticeType=warn`,
    );
  }

  const admin = createAdminClient();
  let approved = 0;
  let skipped = 0; // not a clean match at write time (never force-approved)
  let failed = 0; // shortfall / DB error — surfaced, never silently paid

  for (const id of uniqueIds) {
    // Re-verify decisive server-side. A row that isn't a clean match right now
    // is skipped — it keeps its full manual confirm on the queue.
    if (!(await isPaymentDecisiveById(admin, id))) {
      skipped += 1;
      continue;
    }
    try {
      const outcome = await approvePaymentCore({
        admin,
        userId,
        paymentId: id,
        adminNotes: null,
        promoteOrder: true,
      });
      if (outcome.ok) approved += 1;
      // A shortfall (the decisive check should preclude it) or a DUPLICATE
      // REFERENCE. 🔑 A DUPLICATE MUST NEVER CLEAR IN A BATCH: the whole point
      // of the cross-order warning is that a human with the bank app open
      // decides, and `acknowledgeDuplicate` is deliberately not passed here —
      // batch is the one place nobody is reading.
      else failed += 1;
    } catch (e) {
      // Already-resolved (race) or a DB write error — count it, keep going.
      console.error('batchApprovePayments row failed (non-fatal to batch):', id, e);
      failed += 1;
    }
  }

  // Revalidate once for the whole batch — same surfaces the single action
  // refreshes, deferring the broad couple-facing layout to after().
  revalidatePath('/admin/payments');
  revalidatePath('/admin/payouts');
  after(() => revalidatePath('/dashboard', 'layout'));

  const parts = [`${approved} approved`];
  if (skipped > 0) parts.push(`${skipped} skipped (no longer a clean match)`);
  if (failed > 0) parts.push(`${failed} failed (review individually)`);
  const noticeType = skipped > 0 || failed > 0 ? 'warn' : 'success';
  redirect(
    `/admin/payments?filter=pending&notice=${encodeURIComponent(
      parts.join(' · '),
    )}&noticeType=${noticeType}`,
  );
}

export async function rejectPayment(formData: FormData) {
  return sayRefusalOnTheDesk(formData, async () => {
    const { userId } = await requireAdmin();
    // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
    await requireAdminCan('payments', 'basic');
    const paymentId = formData.get('payment_id');
    const adminNotes = nullIfBlank(formData.get('admin_notes'));
    if (typeof paymentId !== 'string') throw new Error('Invalid input');

    const admin = createAdminClient();
    // State-machine guard (Task 8 pilot hardening, 2026-06-01): only flip
    // pending → rejected. Mirrors approvePayment guard — if another admin
    // already approved or rejected this payment, the WHERE filter zeros the
    // update and we surface "already resolved" rather than overwriting a
    // matched payment + double-notifying the customer.
    const { data: payment, error } = await admin
      .from('payments')
      .update({
        status: 'rejected',
        admin_notes: adminNotes,
        reviewed_by_user_id: userId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('payment_id', paymentId)
      .eq('status', 'pending')
      .select('order_id, user_id, amount_php')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!payment) {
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

    const { data: order } = await admin
      .from('orders')
      .select('event_id, user_id, vendor_profile_id, status, service_key')
      .eq('order_id', payment.order_id)
      .maybeSingle();

    // PR4 dead-unlock repair (2026-06-15): a permanent rejection must REVOKE
    // access. checkOrderOwnership() treats any order whose status is NOT in
    // {cancelled, refunded, lapsed} as OWNED — so leaving the order at
    // 'submitted' after rejecting its only payment let the couple keep the
    // unlocked SKU ("pay nothing, keep everything"). Move the order out of the
    // owned set by flipping it to 'cancelled'. This is the HARD-reject path; the
    // separate requestPaymentResubmit() action keeps the order alive on purpose
    // (the couple re-uploads against the same order_id), so it must NOT cancel.
    //
    // Only flip orders that are still in a pre-fulfillment, non-terminal state —
    // never stomp a 'paid'/'fulfilled' order (e.g. a later payment already
    // settled it) or one already 'cancelled'/'refunded'/'lapsed'. The .in()
    // WHERE makes this idempotent + race-safe.
    //
    // 🧾 A BOOKING FEE BILL STAYS OPEN. It unlocks nothing (the event opens on the settled fee), it is the only bill its
    // fee can ever have, and the fee is still owed: the shop pays it again. A bill of a booking that already ended is
    // closed by the database as the payment is rejected (`booking_fee_refused_payment_closes_an_ended_bill`). The
    // condition sits in the write itself, so it holds when the order could not be read above.
    const { data: cancelledOrder, error: cancelErr } = await admin
      .from('orders')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('order_id', payment.order_id)
      .in('status', ['draft', 'submitted', 'awaiting_payment'])
      .or(NOT_A_BOOKING_FEE_BILL)
      .select('order_id')
      .maybeSingle();
    if (cancelErr) {
      // Non-fatal: the payment is already rejected + the couple is notified
      // below. A failed cancel leaves a recoverable state (admin re-runs /
      // flips the row manually) rather than blocking the rejection. Log it so
      // the order-status drift is visible.
      await insertFaultLog({
        event_type: 'SUPABASE_SAVE_ERROR',
        element_name: 'Reject payment — cancel order to revoke access',
        file_path: 'app/admin/payments/actions.ts',
        error_message: cancelErr.message,
        payload_snapshot: { paymentId, orderId: payment.order_id, priorStatus: order?.status ?? null },
      });
    }

    // If the reject actually cancelled the order, revoke any flag-backed
    // entitlement it granted (today: SETNAYAN_AI). deactivateOrderSku re-derives
    // ownership from the post-cancel state and clears events.setnayan_ai_active
    // iff the event no longer owns AI by any other live order/bundle — symmetric
    // to refundOrder. (In practice reject only cancels pre-paid orders, which
    // never stamped the flag, so this is defensive symmetry; the re-derive makes
    // it safe either way — it never clears a flag the couple still owns.)
    if (cancelledOrder) {
      await deactivateOrderSku({
        admin,
        orderId: payment.order_id,
        eventId: order?.event_id ?? null,
        serviceKey: order?.service_key ?? '',
        actorUserId: userId,
      });
    }

    // Day 3 voucher sprint: ledger write for the payment_rejected transition.
    // Snapshot the rejected amount + admin reasoning.
    await appendLedger(admin, {
      order_id: payment.order_id,
      event_type: 'payment_rejected',
      actor_user_id: userId,
      actor_role: 'admin',
      amount_centavos: Math.round(Number(payment.amount_php) * 100),
      payment_id: paymentId,
      metadata: {
        admin_notes: adminNotes,
        // Record whether the reject also cancelled the order (it's a no-op when
        // the order had already settled to paid/fulfilled by another payment).
        order_cancelled: Boolean(cancelledOrder),
        prior_order_status: order?.status ?? null,
      },
    });

    await notifyBuyerIfAny(payment.user_id, {
      type: 'payment_rejected',
      title: `Payment of ${formatPhp(payment.amount_php)} couldn't be matched`,
      body: adminNotes ?? 'Please review and try again, or reach out to support.',
      relatedUrl: noticeLinkFor(order, payment.order_id, payment.user_id),
    });

    revalidatePath('/admin/payments');
    // PR4: the reject may have cancelled the order (revoking a SKU), so force the
    // couple's gated surfaces to re-render locked — mirrors the layout-level
    // revalidate approvePayment + refundOrder use for the access flip.
    revalidatePath('/dashboard', 'layout');
  });
}

// ============================================================================
// requestPaymentResubmit — 3rd state of the admin payment review action
// ============================================================================
//
// Day 3 of the voucher + inline-checkout sprint (CLAUDE.md 2026-05-29 Day 3
// row · sprint brief at VOUCHER_SPRINT_BRIEF.md). The previous Approve /
// Reject binary forces admins into a hard rejection for payments that just
// need a clearer screenshot or a corrected reference code. This adds a
// middle path: "Request resubmit" leaves the payment in a labeled state +
// emails the couple with a brand-voice notice so they upload again without
// having to start over.
//
// Behavior:
//   1. Authorize: actor must be admin/internal/team_member (requireAdmin).
//   2. Validate: payment_id is a string, admin_resubmit_notice is a non-
//      blank string with ≥ 10 chars (so admins can't fire blank notices
//      that leave the couple guessing what went wrong).
//   3. State-machine guard: only flip pending → resubmit_requested. If the
//      payment was already approved/rejected by a parallel admin, the
//      WHERE clause zeros the update + we surface "already resolved" —
//      same idempotent pattern approvePayment + rejectPayment use.
//   4. Stamp payments.admin_resubmit_notice + reviewed_by_user_id +
//      reviewed_at (analogous to the approve/reject paths).
//   5. order_ledger 'payment_resubmit_requested' write (best-effort).
//   6. emitNotification with type='payment_resubmit_requested' (newly
//      added enum value via migration 20260529030000) — auto-fires both
//      the in-app notification row AND a Resend email per
//      lib/notification-emit.ts.
//   7. revalidatePath('/admin/payments') so the admin's queue refreshes.
//
// Schema state on prod (post-migration 20260529010000_voucher_system_day1):
//   • payment_status enum includes 'resubmit_requested'
//   • payments.admin_resubmit_notice TEXT column exists
//   • order_ledger event_type CHECK includes 'payment_resubmit_requested'
//     (from 20260529020000 line 179)
//   • notification_type enum includes 'payment_resubmit_requested' as of
//     migration 20260529030000_voucher_system_day3_admin_resubmit.sql
//
// Couple recovery path: the order detail page renders the resubmit notice
// in an amber banner + re-opens the upload form whenever payments.status =
// 'resubmit_requested'. See apps/web/app/dashboard/[eventId]/orders/
// [orderId]/page.tsx (Day 3 wiring).
//
// Single-admin authority for V1 — no two-admin gate. The action is
// reversible (admin can flip to approved or rejected on the resubmission)
// so the four-eyes lock from 0023 § 9.1 (two-admin for high-stakes
// irreversible actions) doesn't apply.
// ============================================================================

export async function requestPaymentResubmit(formData: FormData) {
  return sayRefusalOnTheDesk(formData, async () => {
    const { userId } = await requireAdmin();
    // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
    await requireAdminCan('payments', 'basic');
    const paymentId = formData.get('payment_id');
    const noticeRaw = formData.get('admin_resubmit_notice');
    if (typeof paymentId !== 'string') throw new Error('Invalid input');

    // Resubmit notice is REQUIRED — the couple needs to know what was wrong
    // so they can fix it before re-uploading. A blank notice would be worse
    // than a hard rejection (at least rejection has a clear next-action:
    // contact support). Enforce server-side too · the admin form already
    // has minLength=10 client-side but a hand-rolled POST could slip past.
    if (typeof noticeRaw !== 'string') {
      throw new Error('Resubmit notice is required.');
    }
    const notice = noticeRaw.trim();
    if (notice.length < 10) {
      throw new Error(
        'Resubmit notice needs at least 10 characters so the couple knows what to fix.',
      );
    }
    if (notice.length > 2000) {
      throw new Error('Resubmit notice is too long — please keep it under 2000 characters.');
    }

    const admin = createAdminClient();

    // State-machine guard: only flip pending → resubmit_requested. Mirrors the
    // race-guard pattern from approvePayment + rejectPayment above. If the
    // payment is already matched/rejected/resubmit_requested by a parallel
    // admin (race · double-click · stale page), surface "already resolved"
    // instead of overwriting.
    const { data: payment, error: pErr } = await admin
      .from('payments')
      .update({
        status: 'resubmit_requested',
        admin_resubmit_notice: notice,
        reviewed_by_user_id: userId,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('payment_id', paymentId)
      .eq('status', 'pending')
      .select('order_id, user_id, amount_php')
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!payment) {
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

    // Look up the order so the couple's email + in-app notification can deep-
    // link directly to the order detail page where they re-upload.
    const { data: order } = await admin
      .from('orders')
      .select('event_id, user_id, vendor_profile_id, service_key, public_id, reference_code')
      .eq('order_id', payment.order_id)
      .maybeSingle();

    // Day 3 voucher sprint: ledger write for the payment_resubmit_requested
    // transition. Snapshot the admin's reasoning in the metadata.
    await appendLedger(admin, {
      order_id: payment.order_id,
      event_type: 'payment_resubmit_requested',
      actor_user_id: userId,
      actor_role: 'admin',
      amount_centavos: Math.round(Number(payment.amount_php) * 100),
      payment_id: paymentId,
      metadata: { admin_resubmit_notice: notice },
    });

    // emitNotification auto-fires both the in-app row AND a Resend email when
    // RESEND_API_KEY is configured (lib/notification-emit.ts:46). The email
    // body is composed from the title + body + relatedUrl — brand-voice copy
    // here surfaces verbatim to the couple's inbox.
    await notifyBuyerIfAny(payment.user_id, {
      type: 'payment_resubmit_requested',
      title: customerOrderName(order)
        ? `Please re-upload your payment for order ${customerOrderName(order)}`
        : 'Please re-upload your payment',
      // The admin's notice IS the body — they know what the couple needs to
      // fix. We don't editorialize · we pass it through verbatim.
      body: notice,
      relatedUrl: noticeLinkFor(order, payment.order_id, payment.user_id),
    });

    revalidatePath('/admin/payments');
  });
}

// ============================================================================
// refundOrder — record an external bank-transfer reversal against a paid order
// ============================================================================
//
// WHY (CLAUDE.md 2026-05-23 row "Refund action on /admin/payments"):
// Pilot launches ~2026-06-01 with 5-20 personal/family cohort exercising real
// BDO/GCash payments. Manual reconciliation makes duplicate transfers common
// (couple sends GCash, doesn't see confirmation, resends). Today's only
// recovery path is Supabase Studio under live customer pressure. This action
// records the refund + notifies the couple in a single in-app step.
//
// Behavior:
//   1. Authorize: actor must be admin/internal/team_member.
//   2. Validate input: order_id is a string, reason ≥ 20 chars, amount > 0
//      and ≤ a sanity ceiling (same ₱100M ceiling confirmOrderTotal uses
//      below — refunds inherit the same paste-typo guard).
//   3. Idempotent guard: the orders.update flips status only when the
//      current row is in ('paid', 'fulfilled'). If the row is already
//      'refunded' (concurrent admin, double-click, stale page), the WHERE
//      clause returns zero rows and we surface a clean no-op message.
//   4. Insert order_refunds (UNIQUE on order_id catches the race that
//      slips past the WHERE filter — a 23505 unique-violation is also
//      surfaced as "already refunded").
//   5. admin_audit_log entry per 0023 § 2 (action='refund_order' + before/
//      after JSON in metadata).
//   6. emitNotification with type='payment_refunded' (newly registered in
//      lib/notifications.ts + the notification_type enum via the same
//      20260607060000 migration).
//   7. Revalidate /admin/payments + the couple's order detail layout.
//
// Setnayan does NOT auto-credit money back; refunds happen off-platform via
// reverse bank transfer. This action just records the truth.
//
// Two-admin gate per 0023 § 9.1 (refunds > ₱25K) is V1.x — this V1 action
// is single-admin authority for the pilot cohort.
// ============================================================================

export async function refundOrder(formData: FormData) {
  // A8·A-2: the whole press runs inside the desk's refusal catcher, so the two-admin request, "already refunded"
  // and Maya's own refusal land on the opened payment as a notice — never the crash page.
  return sayRefusalOnTheDesk(formData, async () => {
    const { userId: adminUserId } = await requireAdmin();
    // Areas × levels (DECISION_LOG 2026-11-13): refunds · escalated.
    await requireAdminCan('refunds', 'escalated');
    // ── A SERVICE THEY CANNOT USE (owner 2026-11-05 "yes to refund"; /refunds) ──
    // Two intent branches, not new exported actions: the server-action budget is
    // at its ceiling, and both sit beside this refund tool on the same order row.
    // Neither moves money. See lib/admin/service-remedies.server.ts.
    const intent = formData.get('intent');
    if (intent === 'convert_to_papic_credits' || intent === 'move_to_next_event') {
      return serviceRemedy(adminUserId, intent, formData);
    }
    // ── 💳 A MAYA-PAID ORDER IS HANDED BACK THROUGH MAYA (owner 2026-11-22 · specs 86f20253) ──
    // An intent branch, not a new action (the budget is at its ceiling). Maya is asked FIRST; only its yes is
    // recorded, through applyRefund below — the same flip, revocations, ledger row, audit and notice.
    if (intent === 'maya_reverse') {
      return mayaReverse(adminUserId, formData);
    }
    const orderId = formData.get('order_id');
    const reason = nullIfBlank(formData.get('reason'));
    const proofUrl = nullIfBlank(formData.get('proof_url'));
    const amountRaw = formData.get('refund_amount_php');

    if (typeof orderId !== 'string') {
      throw new Error('Refund missing order_id.');
    }
    if (!reason || reason.length < 20) {
      throw new Error(
        'Refund needs a reason (at least 20 characters) so we have a paper trail for the couple.',
      );
    }
    if (typeof amountRaw !== 'string') {
      throw new Error('Refund amount is required.');
    }
    const amountPhp = Number(amountRaw);
    if (!Number.isFinite(amountPhp) || amountPhp <= 0) {
      throw new Error('Refund amount must be a positive number.');
    }
    // Inherit the same ₱100M paste-typo guard confirmOrderTotal uses below —
    // wedding totals never approach this in practice.
    const MAX_REFUND_AMOUNT_PHP = 100_000_000;
    if (amountPhp > MAX_REFUND_AMOUNT_PHP) {
      throw new Error(
        `Refund amount ${amountPhp} exceeds the ₱${MAX_REFUND_AMOUNT_PHP.toLocaleString()} sanity ceiling — double-check the input.`,
      );
    }
    const refundCentavos = Math.round(amountPhp * 100);

    const admin = createAdminClient();

    // Step 1: read current order state so the audit-log carries before-JSON +
    // we can surface useful messages when the idempotent flip is a no-op.
    const { data: orderBefore, error: readErr } = await admin
      .from('orders')
      .select(
        'order_id, user_id, vendor_profile_id, event_id, public_id, status, service_key, requested_total_php, confirmed_total_php',
      )
      .eq('order_id', orderId)
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!orderBefore) throw new Error('Order not found.');

    // Idempotent no-op when the order is already refunded — surface a friendly
    // message rather than re-firing the notification and audit row. The same
    // path catches the case where a concurrent admin refunded a few seconds
    // ago: the read here would already show status='refunded'.
    if (orderBefore.status === 'refunded') {
      revalidatePath('/admin/payments');
      throw new Error(
        `Order ${orderBefore.public_id} is already marked refunded. Nothing to do — refresh the page.`,
      );
    }

    // Only paid / fulfilled orders can be refunded. Cancelled / draft /
    // submitted / awaiting_payment orders shouldn't surface a refund button
    // in the UI, but we guard server-side too so a hand-rolled form post
    // can't slip past.
    if (!(orderBefore.status === 'paid' || orderBefore.status === 'fulfilled')) {
      throw new Error(
        `Refund only applies to paid or fulfilled orders. This order is ${orderBefore.status} — cancel or close it instead.`,
      );
    }

    // A booking fee: a whole refund needs the admin's choice first. Asked before anything is written or requested.
    const feeChoice = readFeeChoice(formData.get('fee_choice'));
    const feeAsks = await feeRefundMayGoOn(admin, orderBefore, refundCentavos, feeChoice);

    // ── VENDOR AGREEMENT § 9.1 · a refund over ₱25,000 takes two admins ───────
    //
    // The clause is explicit in both directions: "Refund any single transaction
    // > ₱25,000" is a major decision, and "Process a refund ≤ ₱25,000" is named
    // as single-admin authority for the Disputes and Payments Handlers. So this
    // gate is STRICT — at exactly ₱25,000 one admin is enough, and widening it
    // would take back authority the vendor was promised.
    //
    // Gated HERE, after the order has been read and proved refundable, so a
    // second admin is never asked to approve a refund against an order that is
    // already refunded or was never paid.
    if (refundNeedsTwoAdmins(amountPhp)) {
      await openLargeRefundApproval(admin, { orderId, orderBefore, amountPhp, reason, proofUrl, adminUserId, feeAsks, feeChoice });
    }

    await applyRefund(admin, {
      orderId,
      orderBefore,
      reason,
      proofUrl,
      amountPhp,
      refundCentavos,
      actingAdminId: adminUserId,
      feeAsks,
      feeChoice,
    });
  });
}

/**
 * 💳 Void or refund a Maya-paid order ON MAYA, then record it (owner 2026-11-22 "make it possible to allow refund
 * until maya allow refund" · specs DECISION_LOG 86f20253). Lib: lib/maya-reversal.ts (the decision, the lines, what
 * Maya's docs do and do not confirm).
 *
 * · The Maya payment id is read from the order's approved Maya payment — never from the form.
 * · Full amount only: Maya's own amount for the payment, sent and recorded as one number.
 * · Over ₱25,000 it opens the § 9.1 two-admin request instead, and NOTHING goes to Maya until a second admin
 *   approves (executeLargeRefund asks Maya then).
 * · Idempotent: a refunded order stops at the read; a second press that races the first reaches Maya, which
 *   refuses it (PY0045/PY0082/PY0093), so nothing is recorded twice. Maya already showing it VOIDED/REFUNDED while
 *   the order is still paid (a record lost after Maya's yes) records it WITHOUT asking Maya again.
 */
async function mayaReverse(adminUserId: string, formData: FormData): Promise<void> {
  const orderId = formData.get('order_id');
  const reason = nullIfBlank(formData.get('reason'));
  if (typeof orderId !== 'string') throw new Error('Refund missing order_id.');
  if (!reason || reason.length < 20) {
    throw new Error(
      'Refund needs a reason (at least 20 characters) so we have a paper trail for the couple.',
    );
  }

  const admin = createAdminClient();
  const { data: orderBefore, error: readErr } = await admin
    .from('orders')
    .select(
      'order_id, user_id, vendor_profile_id, event_id, public_id, status, service_key, requested_total_php, confirmed_total_php',
    )
    .eq('order_id', orderId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!orderBefore) throw new Error('Order not found.');
  if (orderBefore.status === 'refunded') {
    revalidatePath('/admin/payments');
    throw new Error(
      `Order ${orderBefore.public_id} is already marked refunded. Nothing to do — refresh the page.`,
    );
  }
  if (!(orderBefore.status === 'paid' || orderBefore.status === 'fulfilled')) {
    throw new Error(
      `Refund only applies to paid or fulfilled orders. This order is ${orderBefore.status} — cancel or close it instead.`,
    );
  }

  const mayaPaymentId = await mayaPaymentIdForOrder(admin, orderId);
  if (mayaPaymentId === 'error') throw new Error('Couldn’t read this order’s Maya payment — try again. Nothing was recorded.');
  if (!mayaPaymentId) throw new Error('This order has no Maya payment. Record a refund by hand instead.');

  // The amount is MAYA's, read now: the ₱25,000 gate needs it before anything is sent.
  const read = await readMayaReversalLive(mayaPaymentId);
  if (read.kind === 'error') throw new Error(`${MAYA_UNREACHABLE_LINE} Nothing was recorded.`);
  if (read.kind === 'neither') throw new Error(`${MAYA_NO_LONGER_LINE} Nothing was recorded.`);
  const feeChoice = readFeeChoice(formData.get('fee_choice'));
  const feeAsks = await feeRefundMayGoOn(admin, orderBefore, Math.round(read.amountPhp * 100), feeChoice);
  if (read.kind !== 'already' && refundNeedsTwoAdmins(read.amountPhp)) {
    await openLargeRefundApproval(admin, {
      orderId,
      orderBefore,
      amountPhp: read.amountPhp,
      reason,
      proofUrl: null,
      adminUserId,
      mayaPaymentId,
      feeAsks,
      feeChoice,
    });
  }

  const out = await reverseOnMaya({ mayaPaymentId, reason });
  if (!out.ok) {
    revalidatePath('/admin/payments');
    throw new Error(out.line);
  }
  await applyRefund(admin, {
    orderId,
    orderBefore,
    reason,
    proofUrl: null,
    amountPhp: out.amountPhp,
    refundCentavos: Math.round(out.amountPhp * 100),
    actingAdminId: adminUserId,
    maya: { mayaPaymentId, kind: out.kind },
    feeAsks,
    feeChoice,
  });
}

/**
 * "Convert to Papic credits" / "Move to the couple's next event" — the two
 * things the public refund page promises instead of money back. The work and the
 * double-click guard are one SQL transaction each; this lands the admin back on
 * the desk with the outcome as a notice (refusals in the warn style).
 */
async function serviceRemedy(
  adminUserId: string,
  intent: 'convert_to_papic_credits' | 'move_to_next_event',
  formData: FormData,
): Promise<never> {
  const orderId = formData.get('order_id');
  if (typeof orderId !== 'string') throw new Error('Missing order_id.');
  const q = deskQuery(formData.get('q'));
  const reason = nullIfBlank(formData.get('reason'));
  const admin = createAdminClient();

  const outcome =
    intent === 'convert_to_papic_credits'
      ? await convertOrderToPapicCredits(admin, {
          adminUserId,
          orderId,
          expectedCreditsRaw: formData.get('expected_credits'),
          reason,
        })
      : await moveOrderToNextEvent(admin, {
          adminUserId,
          orderId,
          toEventId: nullIfBlank(formData.get('to_event_id')),
          reason,
        });

  revalidatePath('/admin/payments');
  if (outcome.ok) after(() => revalidatePath('/dashboard', 'layout'));
  redirect(deskUrl(q, outcome.message, !outcome.ok));
}

/**
 * Open the § 9.1 two-admin request for a refund over ₱25,000 and THROW the sentence that says so. Shared by the
 * by-hand refund and the Maya one, so both open exactly the same request (a Maya one also carries its payment id).
 */
async function openLargeRefundApproval(
  admin: ReturnType<typeof createAdminClient>,
  args: {
    orderId: string;
    orderBefore: RefundableOrder;
    amountPhp: number;
    reason: string;
    proofUrl: string | null;
    adminUserId: string;
    mayaPaymentId?: string;
    feeAsks: FeeRefundAsks;
    feeChoice: FeeChoice | null;
  },
): Promise<never> {
  const { orderId, orderBefore, amountPhp, reason, proofUrl, adminUserId, mayaPaymentId, feeAsks, feeChoice } = args;
  const feeWords = feeChoiceInWords(feeAsks, feeChoice);
  // One pending approval per order. A second press must not open a second
  // request that two different admins could each approve.
  const { data: alreadyPending } = await admin
    .from('admin_approval_requests')
    .select('approval_id')
    .eq('action_type', 'approve_large_refund')
    .eq('target_id', orderId)
    .eq('status', 'pending')
    .maybeSingle();
  if (alreadyPending) {
    revalidatePath('/admin/payments');
    throw new Error(
      `A refund for order ${orderBefore.public_id} is already waiting on a second admin — ` +
        'open /admin/approvals rather than starting another.',
    );
  }

  const { error: insErr } = await admin.from('admin_approval_requests').insert({
    action_type: 'approve_large_refund',
    target_id: orderId,
    target_user_id: orderBefore.user_id,
    payload: {
      amount_php: amountPhp,
      reason,
      proof_url: proofUrl,
      // A Maya-paid order: the second admin's approval asks MAYA first (executeLargeRefund).
      ...(mayaPaymentId ? { maya_payment_id: mayaPaymentId } : {}),
      // The booking fee's choice: approved or refused together with the refund, never picked again by the second admin.
      ...(feeAsks === 'choose' && feeChoice ? { fee_choice: feeChoice } : {}),
    },
    // 1 to 2,000 characters in the database; the whole reason is in the payload.
    rationale: feeWords ? `${feeWords} ${reason}`.slice(0, 2000) : reason,
    initiated_by: adminUserId,
    // 72 hours, matching the comp-grant window. A couple waiting on money
    // should not wait on a stale request either: an expired one is re-opened
    // deliberately rather than approved days later by someone with no memory
    // of the dispute.
    expires_at: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(),
  });
  if (insErr) throw new Error(`Could not open the refund approval: ${insErr.message}`);

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'refund_order_requested',
    target_id: orderId,
    actor_user_id: adminUserId,
    metadata: {
      public_id: orderBefore.public_id,
      amount_php: amountPhp,
      threshold_php: REFUND_TWO_ADMIN_THRESHOLD_PHP,
      reason,
    },
  });
  if (auditErr) {
    console.error('[refundOrder] approval audit insert failed (non-fatal):', auditErr);
  }

  revalidatePath('/admin/payments');
  revalidatePath('/admin/approvals');
  // Thrown, not returned: this is the file's existing way of getting a
  // sentence in front of the admin, and "nothing visibly happened" is the
  // failure this whole change exists to prevent.
  throw new Error(
    `${formatPhp(amountPhp)} is over the ₱${REFUND_TWO_ADMIN_THRESHOLD_PHP.toLocaleString()} ` +
      'limit in Vendor Agreement § 9.1, so it needs a second admin. The request is open in ' +
      '/admin/approvals with your reason attached — nothing has been refunded yet.',
  );
}

export async function confirmOrderTotal(formData: FormData) {
  return sayRefusalOnTheDesk(formData, async () => {
    await requireAdmin();
    // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
    await requireAdminCan('payments', 'basic');
    const orderId = formData.get('order_id');
    const confirmedRaw = formData.get('confirmed_total_php');
    const adminNotes = nullIfBlank(formData.get('admin_notes'));
    if (typeof orderId !== 'string' || typeof confirmedRaw !== 'string') {
      throw new Error('Invalid input');
    }
    const amount = Number(confirmedRaw);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('Confirmed amount must be a non-negative number');
    }
    // Sanity ceiling. ₱100M is well above any realistic wedding total
    // (the largest V1 SKU bundles are well under ₱1M) so anything
    // higher is a paste-typo, not a real number. Catching it here
    // beats baking the wrong value into orders + payouts.
    const MAX_CONFIRMED_AMOUNT_PHP = 100_000_000;
    if (amount > MAX_CONFIRMED_AMOUNT_PHP) {
      throw new Error(
        `Confirmed amount ${amount} exceeds the ₱${MAX_CONFIRMED_AMOUNT_PHP.toLocaleString()} sanity ceiling — double-check the input.`,
      );
    }

    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from('orders')
      .update({
        confirmed_total_php: Math.round(amount * 100) / 100,
        admin_notes: adminNotes,
        status: 'awaiting_payment',
        updated_at: new Date().toISOString(),
      })
      .eq('order_id', orderId)
      .select('user_id, vendor_profile_id, service_key, event_id, public_id, confirmed_total_php')
      .single();
    if (error || !order) {
      await insertFaultLog({
        event_type: 'SUPABASE_SAVE_ERROR',
        element_name: 'Confirm order total — quote and set awaiting_payment',
        file_path: 'app/admin/payments/actions.ts',
        error_message: error?.message ?? 'Could not update order',
        payload_snapshot: { orderId, amount },
      });
      throw new Error(error?.message ?? 'Could not update order');
    }

    await notifyBuyerIfAny(order.user_id, {
      type: 'order_quoted',
      title: `Order ${order.public_id} quoted at ${formatPhp(order.confirmed_total_php)}`,
      body: adminNotes ?? 'Open the order to view payment instructions.',
      relatedUrl: noticeLinkFor(order, orderId, order.user_id),
    });

    revalidatePath('/admin/payments');
  });
}

/**
 * Release a vendor payout that was previously placed on hold (m3).
 *
 * The hold path (`holdPayout` / `holdPayoutAction` in app/admin/payouts/)
 * could set `on_hold=true` with no admin-facing way back — a held payout was
 * stuck until someone hand-edited the DB. This action reverses it: clears
 * `on_hold` + `hold_reason` and records a `released_hold` audit entry.
 *
 * Single-admin authority is fine for V1 (same gate as mark-paid / hold; the
 * audit_log captures who released and why). The release UI button belongs next
 * to the existing Mark-paid / Place-on-hold controls in
 * app/admin/payouts/page.tsx; wiring that button is a 1-line follow-up in that
 * page (outside this unit's owned files). Until then this action is callable
 * directly and via any form posting `payout_id` (+ optional `reason`).
 */
export async function releasePayoutHoldAction(formData: FormData) {
  const { userId } = await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): payments · escalated.
  await requireAdminCan('payments', 'escalated');
  const payoutId = nullIfBlank(formData.get('payout_id'));
  if (!payoutId) throw new Error('Missing payout_id.');
  const reason = nullIfBlank(formData.get('reason'));

  const result = await releasePayoutHold(createAdminClient(), {
    payoutId,
    actorUserId: userId,
    reason,
  });

  if (!result.ok) {
    redirect(`/admin/payouts?error=${encodeURIComponent(result.error)}`);
  }

  revalidatePath('/admin/payouts');
  revalidatePath('/vendor-dashboard/earnings');
  redirect(
    `/admin/payouts?flash=${encodeURIComponent('Payout hold released.')}`,
  );
}

/**
 * Read this payment's screenshot again — ON THE ADMIN'S PHONE.
 *
 * Owner, 2026-08-28: *"can we assign an AI to verify if that last 6 digits do
 * exist on the photo?"*; then 19 Nov 2026 (specs DECISION_LOG): "BDO buyer
 * receipts are read on the phone; the outside AI call is removed". The button
 * (`_components/reread-on-this-phone.tsx`) opens the picture the admin's screen
 * already holds (signed under `paymentProofPolicy` in page.tsx), reads it with
 * the in-app reader (Tesseract, lib/on-phone-reader.ts) and posts only the TEXT
 * here. No picture is fetched by the server and nothing is sent to an outside AI.
 *
 * ⛔ IT MOVES NOTHING. No status, no promotion, no notification — it writes one
 * advisory row and re-renders the page. The one-person admin plan (2026-07-11)
 * is the rule it obeys: the machine may prepare and may hold back, it may never
 * be the thing that lets money through.
 */
export async function rereadPaymentReceipt(formData: FormData): Promise<void> {
  await requireAdmin();
  // Areas × levels (DECISION_LOG 2026-11-13): payments · basic.
  await requireAdminCan('payments', 'basic');

  const paymentId = nullIfBlank(formData.get('payment_id'));
  if (!paymentId) throw new Error('Missing payment_id.');

  const admin = createAdminClient();
  const { data, error: readError } = await admin
    .from('payments')
    .select('payment_id,screenshot_url,reference_number,amount_php,channel')
    .eq('payment_id', paymentId)
    .maybeSingle();
  const back = `/admin/payments?open=${encodeURIComponent(paymentId)}`;
  if (readError) {
    console.error('[rereadPaymentReceipt] payment read failed', readError.message);
    // A8·A-18: a refused read is said, never redirected as if it worked.
    revalidatePath('/admin/payments');
    redirect(`${back}&notice=${encodeURIComponent('Couldn’t read this payment, so nothing was read. Try again.')}&noticeType=warn`);
  }

  const row = data as {
    screenshot_url: string | null;
    reference_number: string | null;
    amount_php: number | string | null;
    channel: string | null;
  } | null;

  if (row?.screenshot_url) {
    const { recordPhoneReceiptRead } = await import('@/lib/payment-receipt-read.server');
    await recordPhoneReceiptRead(admin, paymentId, {
      form: formData,
      typed: row.reference_number,
      // The amount ON THE PAYMENT ROW, which is the order's own figure.
      expectedPhp: row.amount_php == null ? null : Number(row.amount_php),
      channel: row.channel,
    });
  }

  revalidatePath('/admin/payments');
  // A8·A-18: back to the same opened payment, where the read card shows the result.
  redirect(back);
}
