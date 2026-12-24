'use server';

import { isRedirectError } from 'next/dist/client/components/redirect-error';

import { requireAdminCan } from '@/lib/admin/can.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
// Shared admin gate (council fix #1 2026-07-09) — same Forbidden contract the
// local requireAdmin had before it was promoted to lib/admin/require-admin.ts.
import { requireAdminAction as requireAdmin } from '@/lib/admin/require-admin';
// Couple referral rewards (2026-07-01). QUALIFYING EVENT = the referred
// couple's FIRST PAID ORDER. Fired best-effort off an after() hook the moment
// an order flips to 'paid' — never blocks or fails the reconciliation flow.
// Idempotent + inert-when-reward-unset (see lib/referrals.ts).
import { qualifyReferralOnFirstPaidOrder } from '@/lib/referrals';
import { insertFaultLog } from '@/lib/telemetry/fault-log';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { guestPaymentRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { receivingAccounts } from '@/lib/payment-channels';
import { NOT_RECEIVED_REASONS, dropReceived, isNotReceivedReason, leaveReceived, matchReceived } from './received';
import { undoAutoMatch } from './received-auto';
import { createClient } from '@/lib/supabase/server';
import { classifyDuplicate, normalizeReference, MONEY_STATUSES } from '@/lib/payment-reference-match';
import { emitNotification } from '@/lib/notification-emit';
import {
  refundNeedsTwoAdmins,
  REFUND_TWO_ADMIN_THRESHOLD_PHP,
} from '@/lib/two-admin-promise';
import {
  formatPhp,
  orderGrossOwed,
  isVatInclusiveServiceKey,
  isDecisivePaymentMatch,
  orderReconciledToPaid,
  shouldProvisionOnApproval,
} from '@/lib/orders';
import { computeVatFromBase, computeVatFromGross } from '@/lib/receipts';
import { fetchPlatformSettingsMeasured, getEffectiveVatRatePct } from '@/lib/platform-settings';
import { guestReceiptName } from '@/lib/papic-guest-buy';
import {
  computePayoutBreakdown,
  dispatchVendorPayouts,
  getSetnayanFeeBps,
  phpToCentavos,
  releasePayoutHold,
  resolveVendorVerificationState,
} from '@/lib/payouts';
import { vendorPaysSetnayan } from '@/lib/vendor-pays-setnayan';
import { branchIdFromServiceKey } from '@/lib/vendor-branches';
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
import { activateOrderSku, deactivateOrderSku } from '@/lib/sku-activation';
import { mayaPaymentIdForOrder, readMayaReversalLive, reverseOnMaya } from '@/lib/maya-reversal.server';
import { MAYA_NO_LONGER_LINE, MAYA_UNREACHABLE_LINE } from '@/lib/maya-reversal';
import { VENDOR_DEEP_SEARCH_SKU_CODE } from '@/lib/vendor-deep-search-addon';
import { customerOrderName, orderSubject } from '@/lib/order-naming';
import { manilaTodayISO } from '@/lib/event-board';
import {
  orderNoticeLinkForRow as noticeLinkFor,
  orderPaidBodyForRow,
} from '@/lib/pay-back-link';
import {
  PROMOTABLE_ORDER_STATUSES,
  canLogPaymentAgainstOrder,
  canPromoteOrderToPaid,
  promotionRefusedReason,
} from '@/lib/order-promotion-rule';
import { scanAllPriors } from '@/lib/payment-priors-scan';
import {
  convertOrderToPapicCredits,
  moveOrderToNextEvent,
} from '@/lib/admin/service-remedies.server';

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
async function notifyBuyerIfAny(
  userId: string | null | undefined,
  args: Omit<Parameters<typeof emitNotification>[0], 'userId'>,
): Promise<void> {
  if (!userId) return;
  await emitNotification({ userId, ...args });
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

/** What to say when somebody decided this payment first. */
function alreadyDecidedWords(status: string): string {
  const how: Record<string, string> = {
    matched: 'It is approved.',
    rejected: 'It was rejected.',
    resubmit_requested: 'They were asked for a clearer proof.',
  };
  return `This payment was already decided. ${how[status] ?? ''}`.trim();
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
    .select('user_id, service_key, confirmed_total_php, requested_total_php, voucher_discount_centavos')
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
    issued_to_name: buyer?.display_name ?? guestReceiptFallback,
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
    const { data: cancelledOrder, error: cancelErr } = await admin
      .from('orders')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('order_id', payment.order_id)
      .in('status', ['draft', 'submitted', 'awaiting_payment'])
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
      await openLargeRefundApproval(admin, { orderId, orderBefore, amountPhp, reason, proofUrl, adminUserId });
    }

    await applyRefund(admin, {
      orderId,
      orderBefore,
      reason,
      proofUrl,
      amountPhp,
      refundCentavos,
      actingAdminId: adminUserId,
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
  if (read.kind !== 'already' && refundNeedsTwoAdmins(read.amountPhp)) {
    await openLargeRefundApproval(admin, {
      orderId,
      orderBefore,
      amountPhp: read.amountPhp,
      reason,
      proofUrl: null,
      adminUserId,
      mayaPaymentId,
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
  },
): Promise<void> {
  const { orderId, reason, proofUrl, amountPhp, confirmingAdminId, mayaPaymentId } = params;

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
  });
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
  },
): Promise<never> {
  const { orderId, orderBefore, amountPhp, reason, proofUrl, adminUserId, mayaPaymentId } = args;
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
    },
    rationale: reason,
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

/** The order row `applyRefund` needs. Structural, so both callers' reads fit. */
type RefundableOrder = {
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
async function applyRefund(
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
  },
): Promise<void> {
  const { orderId, orderBefore, reason, proofUrl, amountPhp, refundCentavos, actingAdminId, maya } = ctx;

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
  await deactivateOrderSku({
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
