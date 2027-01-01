'use server';

/**
 * Vendor Transaction Lifecycle · Phase 2 · PR-C — vendor confirms a payment.
 *
 * The couple logs an off-platform payment (with optional proof) against their
 * booking. event_vendor_payments is the COUPLE's table (couple-RLS) — a vendor
 * can't read or write it directly. So the confirm flows through the DB guard
 * confirm_vendor_payment() (SECURITY DEFINER, ownership-checked), exactly the
 * way pax-actions.ts moves a couple-owned event_vendors total only after
 * proving the vendor owns the booking.
 *
 * On success this also notifies the couple (payment_confirmed) so they see the
 * vendor acknowledged the money. Best-effort: the DB write already happened
 * inside the RPC; a failed notify must never roll it back.
 */

import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import { routes } from '@/lib/routes';
import { revalidatePath } from 'next/cache';
import { quotedWords } from '@/lib/quoted-words';
import { NO_FIRST_PAYMENT_WORDS } from '@/lib/first-payment-once';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { runDepositAcknowledgedEffects } from '@/lib/deposit-acknowledged-effects.server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { mayOnProfile, seesClientMoney } from '@/lib/vendor-role';
import { fetchThreadById } from '@/lib/chat';
import { lockAnswerReturnTo } from '@/lib/lock-answer-notice';
import { parseClientRef, lockedQrProofPolicy } from '@/lib/r2-client-ref';
import { refundDayWords, refundRefusalWords, type RefundAnswer } from '@/lib/client-refunds';
import { formatPhp } from '@/lib/php';
import { PLAN_PAYMENT_COLUMNS, planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { paymentsToName, type PlanInstance } from '@/lib/vendor-service-payment-schedules';
import {
  fetchPendingVendorPayments,
  readPendingVendorPayments,
  readPlanProgressForVendor,
  type fetchPlanProgressForVendor,
} from '@/lib/vendor-service-payment-schedules.server';

/**
 * The supplier's CUSTOMER CARD answers a logged payment too (Suppliers Pair 3,
 * 2026-10-13 — the Money fold, `clients/[eventId]/_components/customer-money-fold.tsx`).
 * Its forms post `return_to` = the card's own path, and the answer re-draws that
 * page. Only the bare card path is honoured — the one-shape allowlist of
 * `lockAnswerReturnTo` (lib/lock-answer-notice.ts), never a free URL. Anything
 * else is `null` and changes nothing.
 */
function payConfirmReturnTo(raw: FormDataEntryValue | null): string | null {
  const to = lockAnswerReturnTo(raw);
  return to.startsWith('/vendor-dashboard/clients/') ? to : null;
}

/** Answered on Today: its list is drawn again. */
function redrawToday(raw: FormDataEntryValue | null): void {
  if (raw === '/vendor-dashboard') revalidatePath('/vendor-dashboard');
}
/** An answer that did not go through is said under the button that was pressed (`NotThroughForm`), never silent. */
type PaymentAnswer = { status: 'error'; message: string } | void;
const ANSWER_IS_NOT_YOURS: PaymentAnswer = { status: 'error', message: 'Nothing was saved. The owner, a Shop Manager or whoever handles this client says a payment arrived. Ask them.' };
const ANSWER_NOT_SAVED: PaymentAnswer = { status: 'error', message: 'Your answer was not saved. Try again.' };
/** No row to answer: the hosts removed the payment. A read that failed says so, and nothing is saved either way. */
function noPaymentToAnswer(error: { message: string } | null): PaymentAnswer {
  if (!error) return { status: 'error', message: NO_FIRST_PAYMENT_WORDS.takenBack };
  console.error('[pay-confirm] the payment could not be read:', error.message);
  return { status: 'error', message: NO_FIRST_PAYMENT_WORDS.unread };
}

/**
 * Confirm a couple-logged payment was received. The DB guard
 * (confirm_vendor_payment) re-verifies the caller owns the booking, so this is
 * defense-in-depth, not the only gate. No-ops (returns) on any unauthorized /
 * missing input rather than throwing — the card just won't re-render.
 */
export async function confirmVendorPayment(formData: FormData): Promise<PaymentAnswer> {
  const paymentId = String(formData.get('payment_id') ?? '');
  const threadId = String(formData.get('thread_id') ?? '');
  if (!paymentId) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return;

  // Pre-resolve the booking for the ownership gate + the post-confirm couple
  // notify. The RPC enforces ownership itself; we mirror the pax-actions gate
  // here so we never call the RPC for a booking that isn't ours and so we can
  // resolve the couple + amount for the notification.
  const admin = createAdminClient();
  const { data: pay, error: payError } = await admin
    .from('event_vendor_payments')
    .select('payment_id, event_id, vendor_id, amount_php, vendor_confirmed_at, is_deposit_record')
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (!pay) return noPaymentToAnswer(payError);

  const { data: ev } = await admin
    .from('event_vendors')
    .select('vendor_id, marketplace_vendor_id')
    .eq('vendor_id', pay.vendor_id)
    .maybeSingle();
  // Ownership gate: the vendor may only confirm a payment on a booking of theirs.
  if (!ev || ev.marketplace_vendor_id !== profile.vendor_profile_id) return;

  // The DB guard. SECURITY DEFINER + re-checks ownership; sets only
  // vendor_confirmed_at/by; idempotent. The authed (couple-RLS) client can't
  // touch the row, but RPC EXECUTE is granted to authenticated, so call it via
  // the authed client — the function runs as definer + reads auth.uid() = us.
  const wasUnconfirmed = pay.vendor_confirmed_at == null;
  await tellIfThisBookingIsAPlace(pay.vendor_id);
  const { error } = await supabase.rpc('confirm_vendor_payment', {
    p_payment_id: paymentId,
  });
  if (error) {
    console.error('[pay-confirm] confirm_vendor_payment failed:', error.message);
    if (error.code === '42501') return ANSWER_IS_NOT_YOURS;
    return ANSWER_NOT_SAVED;
  }

  // ── THIS DOOR ACKNOWLEDGES THE DEPOSIT TOO (H4), SO IT OWNS THE EFFECTS ──
  // For the deposit's own row, `confirm_vendor_payment` calls
  // `acknowledge_vendor_deposit` inside SQL. That stamped the acknowledgement
  // and did nothing else: the booking fee and the schedule reservation lived
  // only in `vendorAcknowledgeDeposit`'s TypeScript, one door over. The
  // platform's first real booking (2026-09-18 13:51:44Z) was confirmed from
  // THIS card — acknowledged, emailed, never billed, nothing logged.
  //
  // Run the shared effects whenever this was the deposit's row. Not gated on
  // `wasUnconfirmed`: the effects are idempotent (one live charge per booking,
  // one order per charge, re-acquiring a pool is a no-op), and a re-press is a
  // second chance for a booking whose first attempt was skipped. Every outcome
  // is recorded inside; this never throws.
  if (pay.is_deposit_record) {
    await runDepositAcknowledgedEffects(admin, {
      eventVendorId: pay.vendor_id,
      door: 'payment_card',
    });
  }

  // Notify the couple — only on a transition (skip if it was already confirmed,
  // so a double-tap doesn't double-notify). Best-effort.
  if (wasUnconfirmed) {
    try {
      const vendorName = profile.business_name?.trim() || 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', pay.event_id)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'payment_confirmed',
          title: `${vendorName} confirmed your payment`,
          body: `${vendorName} confirmed receiving your ${formatPhp(Number(pay.amount_php ?? 0))} payment.`,
          relatedUrl: `${routes.dashboard.vendors.workspace(pay.event_id, pay.vendor_id)}?tab=payments`,
        });
      }
    } catch (e) {
      console.error('[pay-confirm] couple notify failed:', e);
    }
  }

  if (threadId) revalidatePath(supplierThreadPageHref(threadId));
  revalidatePath('/vendor-dashboard/messages');
  const card = payConfirmReturnTo(formData.get('return_to'));
  if (card) revalidatePath(card);
  redrawToday(formData.get('return_to'));
  // ✅ The confirm (or the refusal) is what turns a logged payment Paid (owner 6 Dec 2026), so every host page that
  //    reads the one money reader — Today's "to pay", the Suppliers tab, Budget, the booking — reads it again.
  revalidatePath(routes.dashboard.detail(pay.event_id), 'layout');
}

/**
 * H4 · "It never reached me" — for ANY payment the couple logged.
 *
 * ⚖ Owner 2026-09-11, "one path for every payment": `refuse_vendor_payment`
 * sends the DEPOSIT's row through the deposit's own refusal
 * (reject_vendor_deposit → /admin/disputes), and marks an INSTALLMENT on its
 * own row for Setnayan to referee. Nothing the couple sent is deleted either way.
 *
 * Same shape as `confirmVendorPayment`: an ownership pre-gate so the RPC is
 * never called for a booking that isn't ours, the RPC under the supplier's own
 * session (it reads auth.uid()), and a best-effort notify of the couple on a
 * fresh refusal only. The RPC re-checks everything; this is not the gate.
 */
export async function refuseVendorPayment(formData: FormData): Promise<PaymentAnswer> {
  const paymentId = String(formData.get('payment_id') ?? '');
  const threadId = String(formData.get('thread_id') ?? '');
  const reasonRaw = String(formData.get('reason') ?? '').trim();
  const reason = reasonRaw.length > 0 ? reasonRaw.slice(0, 240) : null;
  if (!paymentId) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return;

  const admin = createAdminClient();
  const { data: pay, error: payError } = await admin
    .from('event_vendor_payments')
    .select('payment_id, event_id, vendor_id, amount_php')
    .eq('payment_id', paymentId)
    .maybeSingle();
  if (!pay) return noPaymentToAnswer(payError);
  const { data: ev } = await admin
    .from('event_vendors')
    .select('vendor_id, marketplace_vendor_id')
    .eq('vendor_id', pay.vendor_id)
    .maybeSingle();
  if (!ev || ev.marketplace_vendor_id !== profile.vendor_profile_id) return;

  await tellIfThisBookingIsAPlace(pay.vendor_id);
  const { data, error } = await supabase.rpc('refuse_vendor_payment', {
    p_payment_id: paymentId,
    p_reason: reason,
  });
  if (error) {
    console.error('[pay-refuse] refuse_vendor_payment failed:', error.message);
    return ANSWER_NOT_SAVED;
  }
  const env = (data ?? {}) as { status?: string; routed?: string };

  // Notify the couple — only on a FRESH refusal, so a double-tap is silent.
  if (env.status === 'ok') {
    try {
      const vendorName = profile.business_name?.trim() || 'Your supplier';
      const amount = `₱${Number(pay.amount_php ?? 0).toLocaleString('en-PH')}`;
      const isDeposit = env.routed === 'deposit';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', pay.event_id)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'payment_rejected',
          title: isDeposit
            ? `${vendorName} couldn't confirm your first payment`
            : `${vendorName} says your ${amount} payment hasn't reached them`,
          body: reason
            ? `Their words: ${quotedWords(reason)}. Nothing you sent is deleted — Setnayan checks it with both of you.`
            : 'Nothing you sent is deleted — Setnayan checks it with both of you.',
          // The deposit's answer lives on the workspace card; an installment's
          // on the conversation's Decisions line.
          relatedUrl:
            isDeposit || !threadId
              ? `${routes.dashboard.vendors.workspace(pay.event_id, pay.vendor_id)}?tab=payments`
              : `${routes.dashboard.messages.detail(pay.event_id, threadId)}?view=decisions`,
        });
      }
    } catch (e) {
      console.error('[pay-refuse] couple notify failed:', e);
    }
  }

  if (threadId) revalidatePath(supplierThreadPageHref(threadId));
  revalidatePath('/vendor-dashboard/messages');
  const card = payConfirmReturnTo(formData.get('return_to'));
  if (card) revalidatePath(card);
  redrawToday(formData.get('return_to'));
  // ✅ The confirm (or the refusal) is what turns a logged payment Paid (owner 6 Dec 2026), so every host page that
  //    reads the one money reader — Today's "to pay", the Suppliers tab, Budget, the booking — reads it again.
  revalidatePath(routes.dashboard.detail(pay.event_id), 'layout');
}

/**
 * Vendor Transaction Lifecycle · Phase 2 · PR-D — the vendor marks a booking's
 * whole PAYMENT PLAN cleared once every installment is paid + confirmed (or the
 * booking carries no formal schedule). Flows through the DB guard
 * clear_vendor_payment_plan() (SECURITY DEFINER, ownership-checked + gated on no
 * unconfirmed installments), then notifies the couple (payment_cleared).
 *
 * No-ops (returns) on unauthorized / missing input rather than throwing — the
 * card just won't re-render. The RPC itself raises on a real gate failure
 * (unconfirmed installments); the pre-gate here mirrors the vendor-ownership
 * check so we never call the RPC for a booking that isn't ours.
 */
export async function clearVendorPaymentPlan(formData: FormData): Promise<void> {
  const eventVendorId = String(formData.get('event_vendor_id') ?? '');
  const threadId = String(formData.get('thread_id') ?? '');
  if (!eventVendorId) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return;
  // The first write below runs with the server's rights, so the person's role is asked before it: the plan is a money
  // setting of the shop, for its owner and its Shop Managers.
  if (!(await mayOnProfile(supabase, user.id, profile.vendor_profile_id, 'money_settings'))) return;

  // Pre-resolve the booking for the ownership gate + the couple notify. The RPC
  // enforces ownership itself; mirroring it here avoids calling the RPC for a
  // booking that isn't ours and lets us resolve the couple to notify.
  const admin = createAdminClient();
  const { data: ev } = await admin
    .from('event_vendors')
    .select('vendor_id, event_id, marketplace_vendor_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (!ev || ev.marketplace_vendor_id !== profile.vendor_profile_id) return;

  // Was it already cleared? Skip the couple notify on a re-clear (idempotent).
  const { data: plan } = await admin
    .from('event_vendor_payment_plan')
    .select('cleared_at, instances_json')
    .eq('event_id', ev.event_id)
    .eq('event_vendor_id', eventVendorId)
    .maybeSingle();
  const wasUncleared = plan != null && plan.cleared_at == null;

  // A confirmed payment that names no instalment is given the one it paid, so the database's gate below can see it.
  // Scoped to the booking checked above; if it cannot be written, the gate refuses as it did before.
  if (wasUncleared && Array.isArray(plan.instances_json)) {
    const { data: rows } = await admin
      .from('event_vendor_payments')
      .select(`payment_id, ${PLAN_PAYMENT_COLUMNS}`)
      .eq('event_id', ev.event_id)
      .eq('vendor_id', eventVendorId)
      .order('created_at', { ascending: true });
    const paid = (rows ?? []) as unknown as Array<PlanPaymentRow & { payment_id: string }>;
    for (const n of paymentsToName(plan.instances_json as PlanInstance[], paid.map((p) => planPaymentOf(p, null)))) {
      const { error: nameErr } = await admin
        .from('event_vendor_payments')
        .update({ schedule_instance_seq: n.seq })
        .eq('payment_id', paid[n.index]!.payment_id)
        .eq('vendor_id', eventVendorId);
      if (nameErr) console.error('[pay-clear] payment not named:', nameErr.message);
    }
  }

  // The DB guard. SECURITY DEFINER + re-checks ownership + gates on no
  // unconfirmed installments; sets only cleared_at/by; idempotent. EXECUTE is
  // granted to authenticated, so call via the authed client — it runs as definer
  // and reads auth.uid() = us. A gate failure (installments unconfirmed) surfaces
  // as an error here; the UI disables the button in that case, so this is a
  // defense-in-depth backstop rather than the primary guard.
  const { error } = await supabase.rpc('clear_vendor_payment_plan', {
    p_event_vendor_id: eventVendorId,
  });
  if (error) {
    console.error('[pay-clear] clear_vendor_payment_plan failed:', error.message);
    return;
  }

  // Notify the couple — only on a real transition (uncleared → cleared).
  // Best-effort: the DB write already happened; a failed notify must not undo it.
  if (wasUncleared) {
    try {
      const vendorName = profile.business_name?.trim() || 'Your supplier';
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', ev.event_id)
        .eq('member_type', 'couple');
      for (const m of members ?? []) {
        if (!m.user_id) continue;
        await emitNotification({
          userId: m.user_id,
          type: 'payment_cleared',
          title: `${vendorName} marked your payments cleared`,
          body: `${vendorName} confirmed your payment plan is fully settled. Nothing more is owed.`,
          relatedUrl: `${routes.dashboard.vendors.workspace(ev.event_id, ev.vendor_id)}?tab=payments`,
        });
      }
    } catch (e) {
      console.error('[pay-clear] couple notify failed:', e);
    }
  }

  if (threadId) revalidatePath(supplierThreadPageHref(threadId));
  revalidatePath('/vendor-dashboard/messages');
}

/**
 * Re-read this thread's vendor payment state — pending couple-logged payments
 * awaiting confirmation + the per-booking plan progress. Called by
 * VendorPaymentLive whenever a Realtime change lands on the event's payments or
 * line items, so the vendor's payment cards refresh without a reload.
 *
 * Same ownership gate as the page: the caller must own the thread. Admin-reads
 * the couple-RLS payment tables AFTER that gate (mirrors the page's load).
 * Returns null on no-auth / not-owner / bad input — the card keeps its
 * last-known state rather than flashing empty.
 */
export async function getVendorPaymentState(threadId: string): Promise<{
  pending: Awaited<ReturnType<typeof fetchPendingVendorPayments>>;
  plans: Awaited<ReturnType<typeof fetchPlanProgressForVendor>>;
} | null> {
  if (typeof threadId !== 'string' || threadId.length === 0) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return null;
  const thread = await fetchThreadById(supabase, threadId);
  if (!thread || thread.vendor_profile_id !== profile.vendor_profile_id) return null;
  if (!(await seesClientMoney(supabase, user.id, profile.vendor_profile_id))) return null;

  const admin = createAdminClient();
  try {
    const [pendingRead, planRead] = await Promise.all([
      readPendingVendorPayments({
        adminClient: admin,
        eventId: thread.event_id,
        vendorProfileId: profile.vendor_profile_id,
      }),
      readPlanProgressForVendor({
        adminClient: admin,
        eventId: thread.event_id,
        vendorProfileId: profile.vendor_profile_id,
      }),
    ]);
    // A6-02: a refused re-read keeps the cards' last-known state (null) — never an empty list that drops a payment.
    if (!pendingRead.complete) return null;
    // A6-01: the same for the plans — a refused re-read keeps the last-known plan cards, never "₱0 of ₱X received".
    if (!planRead.complete) return null;
    return { pending: pendingRead.payments, plans: planRead.plans };
  } catch (e) {
    console.error('[getVendorPaymentState] threw', e);
    return null;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 💸 RECORD A REFUND THE SUPPLIER GAVE THIS CLIENT (Supplier Build 2 lane E) — the Payment page's "Record a refund"
 * sheet, after its confirm step. NO MONEY MOVES: a record, like a logged payment. Everything is re-checked in
 * `vendor_record_client_refund` (SECURITY DEFINER, the shop's OWN booking only, never above what it confirmed
 * receiving less earlier refunds, a double tap is one row via `request_id`) — this action only shapes the form.
 *
 * ⚖ ONE ACTION, TWO MODES (the server-action budget, `scripts/lint-server-action-budget.mjs`): `remove_refund_id` is
 * the swipe-left's delayed commit (`deleteWithUndo`) — it THROWS on any refusal, which the row reads as "it's back".
 *
 * The proof photo rides the Booked QR's own uploader and prefix (`locked-qr-proof/`, public media — the supplier's
 * own payment proof, same class); the ref is pinned by `lockedQrProofPolicy` before it is stored.
 */
export async function recordClientRefund(formData: FormData): Promise<RefundAnswer> {
  const supabase = await createClient();
  const back = payConfirmReturnTo(formData.get('return_to'));

  const removeId = String(formData.get('remove_refund_id') ?? '').trim();
  if (removeId) {
    if (!UUID_RE.test(removeId)) throw new Error('remove: not a refund');
    const { data, error } = await supabase.rpc('vendor_remove_client_refund', { p_refund_id: removeId });
    if (error || (data !== 'removed' && data !== 'already_removed')) throw new Error(`remove: ${error ? 'refused' : String(data)}`);
    if (back) revalidatePath(back);
    return { ok: true };
  }

  const eventVendorId = String(formData.get('event_vendor_id') ?? '').trim();
  if (!UUID_RE.test(eventVendorId)) return { ok: false, message: refundRefusalWords('not_your_client') };
  const amount = Number(String(formData.get('amount_php') ?? '').replace(/,/g, '').trim());
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, message: refundRefusalWords('amount') };
  const on = String(formData.get('refunded_on') ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return { ok: false, message: refundRefusalWords('date') };
  const reason = String(formData.get('reason') ?? '').trim();
  if (!reason) return { ok: false, message: refundRefusalWords('reason') };
  const proofRaw = String(formData.get('proof_r2_ref') ?? '').trim() || null;
  const proof = proofRaw && parseClientRef(proofRaw, lockedQrProofPolicy()) ? proofRaw : null;
  if (proofRaw && !proof) return { ok: false, message: refundRefusalWords('proof') };
  const requestRaw = String(formData.get('request_id') ?? '').trim();

  const { data, error } = await supabase.rpc('vendor_record_client_refund', {
    p_event_vendor_id: eventVendorId,
    p_amount_php: Math.round(amount * 100) / 100,
    p_refunded_on: on,
    p_reason: reason.slice(0, 240),
    p_proof_r2_key: proof,
    p_request_id: UUID_RE.test(requestRaw) ? requestRaw : null,
  });
  if (error) {
    console.error('[refund] vendor_record_client_refund failed:', error.message);
    return { ok: false, message: refundRefusalWords(null) };
  }
  const env = (data ?? {}) as { status?: string; repeat?: boolean; event_id?: string | null };
  if (env.status !== 'ok') return { ok: false, message: refundRefusalWords(env.status) };
  // 🔔 The couple is TOLD, in the app (Build 2 leftover (b)): amount, day and why. Only for a NEW row — a double tap's
  // repeat answer carries no event id and tells nobody twice. In-app only (`client_refund_recorded` is app_only in
  // lib/couple-supplier-notices.ts, not on the email allowlist). Best-effort: the record already stands.
  if (!env.repeat && env.event_id) {
    await tellTheCoupleOfARefund(supabase, env.event_id, eventVendorId, Math.round(amount * 100) / 100, on, reason.slice(0, 240));
  }
  if (back) revalidatePath(back);
  return { ok: true };
}

/** "Ana's Studio recorded a ₱5,000 refund to you" — to every couple member of the event, in the app. Never throws. */
async function tellTheCoupleOfARefund(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  eventVendorId: string,
  amountPhp: number,
  refundedOn: string,
  reason: string,
): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const profile = user ? await fetchOwnVendorProfile(supabase, user.id) : null;
    const vendorName = profile?.business_name?.trim() || 'Your supplier';
    const admin = createAdminClient();
    const { data: members, error } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('member_type', 'couple');
    if (error) {
      console.error('[refund] couple lookup failed:', error.message);
      return;
    }
    for (const m of members ?? []) {
      if (!m.user_id) continue;
      await emitNotification({
        userId: m.user_id,
        type: 'client_refund_recorded',
        title: `${vendorName} recorded a refund to you`,
        body: `${formatPhp(amountPhp)} given back on ${refundDayWords(refundedOn)}: ${reason}`,
        relatedUrl: `${routes.dashboard.vendors.workspace(eventId, eventVendorId)}?tab=payments`,
      });
    }
  } catch (e) {
    console.error('[refund] couple notify failed:', e);
  }
}
