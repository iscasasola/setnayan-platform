'use server';

import { revalidatePath } from 'next/cache';
import { parseClientRef, budgetPaymentProofPolicy } from '@/lib/r2-client-ref';
import { redirect } from 'next/navigation';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { coupleMoneyNotYet } from '@/lib/couple-booked-and-settled.server';
import { packageLinePaymentRefusal } from '@/lib/package-part.server';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { emitShopNotice } from '@/lib/shop-notice.server';
import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import { formatPhp } from '@/lib/php';
import { paymentTakenBackLine } from '@/lib/chat-gap-lines';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { decideLogPayment } from '@/lib/accepted-quote-terms';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { refuseLimitedHelper, limitedHelperRefusal } from '@/lib/host-gate';
import { readOneBookingMoney } from '@/lib/event-vendor-money';
import { fetchVendorBudgetSummary } from '@/lib/budget';
import { manilaTodayISO } from '@/lib/event-board';
import { isTheSameRow, repeatOf, sentRowId } from '@/lib/sent-once';
import { repeatWords } from '@/lib/sent-once-words';
import { installmentForPayment } from '@/lib/vendor-service-payment-schedules.server';

// Hard upper bound on the budget setter (₱100,000,000 = 10_000_000_000
// centavos). Captures real-world Filipino wedding budgets without
// allowing nonsense values that would trip the BIGINT column or skew
// projections downstream in BudgetCountdownHeader.
const MAX_BUDGET_PHP = 100_000_000;

export type SetEventBudgetResult =
  | { ok: true; budgetCentavos: number | null }
  | { ok: false; error: string };

/**
 * Parses the host's free-form PHP budget input and persists it onto
 * events.estimated_budget_centavos. Closes the BudgetCountdownHeader
 * loop landed in PR #329 (2026-05-22) — that header was already reading
 * the column defensively, this action is what populates it.
 *
 * Accepts:
 *   • Numeric strings: "680000", "1500000.50"
 *   • Display-formatted: "₱ 680,000", "680,000.00", "1,500,000.50"
 *   • Empty/blank: clears the target (sets column to NULL)
 *
 * Rejects:
 *   • Non-numeric strings after symbol/comma strip
 *   • Negative numbers
 *   • Values above ₱100M (caught before DB to keep error message kind)
 *
 * Revalidates both the budget page (so the form re-renders with the new
 * value) and the event home (so BudgetCountdownHeader picks up the new
 * target on the next visit without a hard refresh).
 */
export async function setEventBudget(formData: FormData): Promise<SetEventBudgetResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventIdRaw = formData.get('event_id');
  const budgetRaw = formData.get('budget_php');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { ok: false, error: 'Missing event reference. Please refresh and try again.' };
  }

  // Empty input = clear the target. Useful when a host wants to step
  // back to the unset state and re-think their number.
  const stripped =
    typeof budgetRaw === 'string'
      ? budgetRaw.replace(/[₱,\s]/g, '').trim()
      : '';

  let budgetCentavos: number | null = null;
  if (stripped.length > 0) {
    const php = Number(stripped);
    if (!Number.isFinite(php)) {
      return {
        ok: false,
        error: 'Please enter a number — for example, 680,000 or 1,500,000.',
      };
    }
    if (php < 0) {
      return { ok: false, error: 'Budget can’t be negative.' };
    }
    if (php > MAX_BUDGET_PHP) {
      return {
        ok: false,
        error: 'Please enter a budget between ₱0 and ₱100,000,000.',
      };
    }
    // PHP centavos = round to avoid floating-point drift on inputs
    // like "1500000.555". Round half-up to nearest centavo.
    budgetCentavos = Math.round(php * 100);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('events')
    .update({ estimated_budget_centavos: budgetCentavos })
    .eq('event_id', eventIdRaw);

  if (error) {
    // RLS denial surfaces as a generic Postgres error — translate to
    // brand voice so the host doesn't see a raw error string.
    return {
      ok: false,
      error:
        'Couldn’t save your budget. If this keeps happening, please reach out from /help.',
    };
  }

  // Both surfaces need fresh data: this page for the form value, the
  // event home so BudgetCountdownHeader picks up the new target.
  revalidatePath(`/dashboard/${eventIdRaw}/budget`);
  revalidatePath(`/dashboard/${eventIdRaw}`);

  return { ok: true, budgetCentavos };
}

export type SetShareBudgetBandResult =
  | { ok: true; shareBudgetBand: boolean }
  | { ok: false; error: string };

/**
 * Couple opt-IN (default OFF) to share their budget as a ROUNDED RANGE with
 * vendors they talk to — never an exact number, and only for each vendor's own
 * category. Writes events.share_budget_band under the host's own session; the
 * events host RLS already permits this update (same path setEventBudget uses to
 * write estimated_budget_centavos). Read only inside get_vendor_event_brief,
 * which derives the range and gates it on this flag + an existing allocation.
 *
 * Customer Card respine PR-5 (owner-approved 2026-07-03): "get more accurate
 * quotes, faster".
 */
export async function setShareBudgetBand(
  formData: FormData,
): Promise<SetShareBudgetBandResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventIdRaw = formData.get('event_id');
  const shareRaw = formData.get('share');

  if (typeof eventIdRaw !== 'string' || eventIdRaw.length === 0) {
    return { ok: false, error: 'Missing event reference. Please refresh and try again.' };
  }
  // Checkbox/hidden convention: 'on' | 'true' | '1' → share; anything else → off.
  const share = shareRaw === 'on' || shareRaw === 'true' || shareRaw === '1';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { error } = await supabase
    .from('events')
    .update({ share_budget_band: share })
    .eq('event_id', eventIdRaw);

  if (error) {
    return {
      ok: false,
      error:
        'Couldn’t update budget sharing. If this keeps happening, please reach out from /help.',
    };
  }

  revalidatePath(`/dashboard/${eventIdRaw}/budget`);
  return { ok: true, shareBudgetBand: share };
}

function parseMoney(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== 'string' || raw.trim().length === 0) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function parseRequiredMoney(raw: FormDataEntryValue | null): number {
  const v = parseMoney(raw);
  if (v === null || v <= 0) throw new Error('Amount must be a positive number');
  return v;
}

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export async function addLineItem(formData: FormData): Promise<void | { status: 'error'; message: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'budget');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const label = formData.get('label');
  const dueDateRaw = formData.get('due_date');

  if (typeof eventId !== 'string' || typeof vendorId !== 'string' || typeof label !== 'string') {
    throw new Error('Invalid input');
  }
  const trimmedLabel = label.trim();
  if (trimmedLabel.length === 0 || trimmedLabel.length > 64) {
    return { status: 'error', message: 'Give this line a name of 1 to 64 letters.' };
  }
  const amount = parseMoney(formData.get('amount_php'));
  if (amount === null || amount <= 0) return { status: 'error', message: 'Type an amount above ₱0.' };
  const dueDate =
    typeof dueDateRaw === 'string' && dueDateRaw.length > 0 && isIsoDate(dueDateRaw)
      ? dueDateRaw
      : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // With no agreed total a line counts nowhere, so none is added. Lines already saved can still be removed.
  const summary = await fetchVendorBudgetSummary(supabase, eventId, vendorId);
  if (!summary) return { status: 'error', message: 'We couldn’t check this supplier’s total. Try again.' };
  if (summary.noAgreedTotal) return { status: 'error', message: 'Agree on a total with this supplier first, then add to it here.' };

  const { error } = await supabase.from('event_vendor_line_items').insert({
    event_id: eventId,
    vendor_id: vendorId,
    label: trimmedLabel,
    amount_php: amount,
    due_date: dueDate,
  });
  if (error) {
    logQueryError('addLineItem', error, { eventId, vendorId });
    return { status: 'error', message: 'We couldn’t add this line. Nothing changed. Try again.' };
  }

  // Both surfaces share the same VendorItemizationCard component since the
  // 2026-05-22 extraction. Revalidating /budget alone left the workspace
  // page rendering stale data when the host added a milestone from the
  // embedded card. The workspace revalidation uses the path pattern; the
  // dynamic [eventVendorId] segment matches `vendor_id` 1:1 because
  // workspace pages are routed by event_vendor.vendor_id.
  revalidatePath(`/dashboard/${eventId}/budget`);
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}

export type SuggestMilestonesResult =
  | { ok: true; created: number }
  | { ok: false; error: string };

/**
 * One-click "suggest a deposit + balance split" for an off-platform (manual)
 * vendor that has a lump-sum total but no dated milestones yet. Seeds two
 * editable, deletable line items — Deposit (50%, due now) + Balance (50%, due
 * ~2 weeks before the event) — so the couple's live "next payments" list and
 * the .ics export populate without hand-typing each milestone.
 *
 * Deliberately NOT silent auto-creation: it fires only from an explicit button,
 * only when the vendor is manual-priced (no vendor catalog items — adding manual
 * rows on top of those would double-count the total), has a total > 0, and has
 * ZERO existing line items (so it never duplicates or fights host edits). The
 * 50/50 split is the common PH vendor term; every field stays editable after.
 */
export async function addSuggestedMilestones(
  formData: FormData,
): Promise<SuggestMilestonesResult> {
  const helperRefusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (helperRefusal) return { ok: false, error: helperRefusal };
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    return { ok: false, error: 'Invalid input.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Resolve the vendor's headline total + the event date (for the balance due
  // date) under the couple's RLS — proves ownership implicitly.
  // 🔒 total_cost_php comes from event_vendor_money_read (#5936), not the row select.
  const [vendorRes, eventRes, existingRes, vendorMoney] = await Promise.all([
    supabase
      .from('event_vendors')
      .select('vendor_id, marketplace_vendor_id')
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .maybeSingle(),
    supabase.from('events').select('event_date').eq('event_id', eventId).maybeSingle(),
    supabase
      .from('event_vendor_line_items')
      .select('line_item_id')
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .limit(1),
    readOneBookingMoney(supabase, eventId, vendorId),
  ]);

  const vendor = (vendorRes.data ? { ...vendorRes.data, ...vendorMoney } : null) as
    | { total_cost_php: number | null; marketplace_vendor_id: string | null }
    | null;
  if (!vendor) return { ok: false, error: 'Supplier not found.' };

  // Marketplace vendors set their own payment plan / catalog pricing — manual
  // milestones there would double-count. Suggestion is for off-platform vendors.
  if (vendor.marketplace_vendor_id !== null) {
    return {
      ok: false,
      error: 'This supplier sets their own payment plan, so a suggested split isn’t needed.',
    };
  }

  const total = Number(vendor.total_cost_php ?? 0);
  if (!Number.isFinite(total) || total <= 0) {
    return {
      ok: false,
      error: 'Add a total cost for this supplier first, then we can suggest a split.',
    };
  }

  // Guard against duplicates / fighting host edits — only seed when empty.
  if ((existingRes.data ?? []).length > 0) {
    return {
      ok: false,
      error: 'This supplier already has line items. Add or edit them individually.',
    };
  }

  // 50/50 split; balance absorbs the rounding remainder so the two always sum
  // to the exact total (no centavo drift).
  const deposit = Math.round(total * 0.5 * 100) / 100;
  const balance = Math.round((total - deposit) * 100) / 100;

  // Deposit due today (deposits are paid at contracting); balance due ~14 days
  // before the event when a date exists and that date is still in the future,
  // else left undated for the host to set.
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  // 🕗 "Today" is Manila's day — before 8 AM the server's UTC day is still yesterday.
  const depositDue = manilaTodayISO();
  const today = new Date(`${depositDue}T00:00:00`);
  let balanceDue: string | null = null;
  const eventDateRaw = (eventRes.data as { event_date: string | null } | null)?.event_date;
  if (eventDateRaw && isIsoDate(eventDateRaw)) {
    const bal = new Date(`${eventDateRaw}T00:00:00`);
    bal.setDate(bal.getDate() - 14);
    if (bal > today) balanceDue = iso(bal);
  }

  const { error } = await supabase.from('event_vendor_line_items').insert([
    {
      event_id: eventId,
      vendor_id: vendorId,
      label: 'First payment (50%)',
      amount_php: deposit,
      due_date: depositDue,
      sort_order: 0,
    },
    {
      event_id: eventId,
      vendor_id: vendorId,
      label: 'Balance (50%)',
      amount_php: balance,
      due_date: balanceDue,
      sort_order: 1,
    },
  ]);
  if (error) {
    return {
      ok: false,
      error: 'Couldn’t add the suggested payments. Please try again.',
    };
  }

  revalidatePath(`/dashboard/${eventId}/budget`);
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
  return { ok: true, created: 2 };
}

export async function deleteLineItem(formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'budget');
  const eventId = formData.get('event_id');
  const lineItemId = formData.get('line_item_id');
  if (typeof eventId !== 'string' || typeof lineItemId !== 'string') {
    return { ok: false, error: 'Something was missing. Refresh and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Look up the vendor_id before the delete so we can revalidate the
  // matching workspace path after. RLS scopes the SELECT to the host's own
  // events; missing row → just skip the workspace revalidation.
  const { data: lineRow } = await supabase
    .from('event_vendor_line_items')
    .select('vendor_id')
    .eq('line_item_id', lineItemId)
    .eq('event_id', eventId)
    .maybeSingle();

  const { error } = await supabase
    .from('event_vendor_line_items')
    .delete()
    .eq('line_item_id', lineItemId)
    .eq('event_id', eventId);
  if (error) {
    logQueryError('deleteLineItem', error, { eventId, lineItemId });
    return { ok: false, error: 'We couldn’t delete that line. Nothing changed. Try again.' };
  }

  revalidatePath(`/dashboard/${eventId}/budget`);
  if (lineRow?.vendor_id) {
    revalidatePath(`/dashboard/${eventId}/vendors/${lineRow.vendor_id}/workspace`);
  }
  return { ok: true };
}

export async function logPayment(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'budget');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  const lineItemRaw = formData.get('line_item_id');
  const paidAtRaw = formData.get('paid_at');

  if (typeof eventId !== 'string' || typeof vendorId !== 'string') {
    throw new Error('Invalid input');
  }
  const amount = parseRequiredMoney(formData.get('amount_php'));
  const paidAt =
    typeof paidAtRaw === 'string' && paidAtRaw.length > 0 && isIsoDate(paidAtRaw)
      ? paidAtRaw
      : manilaTodayISO(); // 🗓 Manila's day, not the server's UTC one — a payment logged at 7am is not "yesterday"

  // Vendor-controlled-line-item selection convention — the budget page
  // surfaces vendor_package_items + vendor_services entries in the same
  // payment-attribution dropdown as event_vendor_line_items rows, but
  // those vendor-controlled rows don't have a corresponding row in the
  // local event_vendor_line_items table to FK to.
  //
  // To preserve the FK constraint, the budget page tags vendor-
  // controlled options with a synthetic value of the form `vc:<label>`
  // (see budget/page.tsx PaymentSection optgroup). When the action sees
  // this prefix, it writes line_item_id=NULL and stores the label in
  // notes so the payment record still shows what the host attributed
  // the payment to.
  let lineItemId: string | null = null;
  let vendorControlledLabel: string | null = null;
  if (typeof lineItemRaw === 'string' && lineItemRaw.length > 0) {
    if (lineItemRaw.startsWith('vc:')) {
      vendorControlledLabel = lineItemRaw.slice(3);
    } else {
      lineItemId = lineItemRaw;
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Resolve notes — prefer the explicit notes field if the host typed
  // one, otherwise fall back to the vendor-controlled label so the
  // payment list renders something meaningful next to the amount.
  const explicitNotes = nullIfBlank(formData.get('notes'));
  const notes = explicitNotes ?? vendorControlledLabel;

  // Optional receipt screenshot the host attaches to their own payment
  // record. Couples pay vendors off-platform, so this is the host's
  // evidence of the transfer — NOT a Setnayan-verified proof. The
  // FileUpload widget submits an `r2://setnayan-thread-files/payment-proof/…`
  // ref; absent an upload the field is blank → stored NULL. Column added by
  // migration 20260820000000_vendor_payment_methods.sql (nullable TEXT).
  // ⚠ This comment said "lands in the PUBLIC media bucket" — it does not, and
  // never did. It lands in the PRIVATE thread-files bucket, which is correct: a
  // bank-transfer screenshot is a private document. The reader signs a
  // short-lived GET via displayUrlForStoredAsset. A ref that fails the policy is dropped to NULL rather than throwing,
  // because the receipt is OPTIONAL evidence and losing the attachment must never
  // cost the host the payment record itself.
  // ⚠ STORE THE FULL `r2://bucket/key` REF, NOT `.key`. The reader calls
  // displayUrlForStoredAsset → parseStoredAsset, which returns any value NOT
  // starting with `r2://` VERBATIM as a legacy URL — so a bare key became a
  // relative path and a 404. Validate with parseClientRef, then persist the ref
  // the widget submitted.
  const proofRefRaw = nullIfBlank(formData.get('proof_r2_key'));
  const proofR2Key =
    proofRefRaw && parseClientRef(proofRefRaw, budgetPaymentProofPolicy(eventId))
      ? proofRefRaw.trim()
      : null;

  // Optional installment attribution (Phase 2 PR-C) — when the booking has a
  // frozen payment plan (event_vendor_payment_plan.instances_json), the host can
  // tie this payment to a specific installment by its `seq`. NULL = a generic
  // payment not attributed to any installment. Column added by migration
  // 20270202160006_event_vendor_payment_confirm.sql (nullable INT).
  const seqRaw = formData.get('schedule_instance_seq');
  let scheduleInstanceSeq: number | null = null;
  if (typeof seqRaw === 'string' && seqRaw.length > 0) {
    const parsed = Number.parseInt(seqRaw, 10);
    if (Number.isInteger(parsed) && parsed >= 0) scheduleInstanceSeq = parsed;
  }

  // ONE FIRST PAYMENT, ONE DOOR (2026-09-20). While a Setnayan supplier's
  // deposit is unrecorded and nothing is on the ledger, the first payment IS
  // the deposit and goes through `recordDeposit` (date held, supplier asked to
  // confirm, the row marked as THE deposit). The card routes there; this is the
  // same rule (`decideLogPayment`, lib/accepted-quote-terms.ts) for a stale tab
  // or a hand-built POST. Both reads are the couple's own RLS; a refused read
  // refuses the log rather than guessing.
  const [{ data: doorRow, error: doorErr }, { count: ledgerCount, error: ledgerErr }] =
    await Promise.all([
      supabase
        .from('event_vendors')
        .select('vendor_name, marketplace_vendor_id, deposit_recorded_at')
        .eq('vendor_id', vendorId)
        .eq('event_id', eventId)
        .maybeSingle(),
      supabase
        .from('event_vendor_payments')
        .select('payment_id', { count: 'exact', head: true })
        .eq('vendor_id', vendorId)
        .eq('event_id', eventId)
        // As in `recordDeposit`: a payment that was "Not received" is not the first one.
        .is('payment_refused_at', null),
    ]);
  if (!doorErr && !doorRow) throw new Error('Supplier not found on this event.');
  const door = doorRow as {
    vendor_name: string | null;
    marketplace_vendor_id: string | null;
    deposit_recorded_at: string | null;
  } | null;
  const logDecision = decideLogPayment({
    // A refused booking read cannot tell a Setnayan supplier from an
    // off-platform one — treat it as one, so the refusal below says so.
    isMarketplaceVendor: doorErr ? true : Boolean(door?.marketplace_vendor_id),
    depositRecordedAt: doorErr ? undefined : (door?.deposit_recorded_at ?? null),
    paymentsOnLedger: ledgerErr ? null : (ledgerCount ?? 0),
    vendorName: door?.vendor_name ?? null,
  });
  if (!logDecision.ok) throw new Error(logDecision.message);

  // ⚖ NO HANDSHAKE, NO RECORD (owner 2026-10-07; audit F2, build item 13). A
  // payment against an on-platform supplier is recorded only once the booking
  // is booked and settled as the couple sees it. Never a word about a fee (R12).
  const notYet = await coupleMoneyNotYet(createAdminClient(), vendorId, isLockHandshakeEnabled());
  if (notYet) throw new Error(notYet);

  // 📦 A line of a booked package is paid on the package's main line (`lib/package-part.ts`).
  const placesRead = tellIfThisBookingIsAPlace(vendorId);
  const onMainLine = await packageLinePaymentRefusal(createAdminClient(), vendorId);
  if (onMainLine) throw new Error(onMainLine);

  // The form names an instalment only where it asks; else the one this payment finishes.
  scheduleInstanceSeq ??= await installmentForPayment(supabase, eventId, vendorId, amount);

  const main = { amount_php: amount, paid_at: paidAt, method: nullIfBlank(formData.get('method')) };
  const rest = { line_item_id: lineItemId, reference: nullIfBlank(formData.get('reference')), notes, proof_r2_key: proofR2Key };
  const paymentId = sentRowId({ kind: 'payment', userId: user.id, place: vendorId, form: formData });
  await placesRead;
  const { error } = await supabase.from('event_vendor_payments').insert({
    ...(paymentId ? { payment_id: paymentId } : {}),
    event_id: eventId,
    vendor_id: vendorId,
    ...main,
    ...rest,
    schedule_instance_seq: scheduleInstanceSeq,
  });
  // 🧾 The same sheet a second time (`lib/sent-once.ts`): nothing was written, so nobody is told again.
  if (paymentId && isTheSameRow(error, 'event_vendor_payments')) {
    const { data: first } = await supabase
      .from('event_vendor_payments')
      .select('event_id, vendor_id, amount_php, paid_at, method, line_item_id, reference, notes, proof_r2_key')
      .eq('payment_id', paymentId)
      .maybeSingle();
    const words = repeatWords(
      repeatOf(first, (r) => r.vendor_id === vendorId && r.event_id === eventId, main, rest, (r) => ({ amountPhp: Number(r.amount_php), day: r.paid_at, how: r.method })),
    );
    if (words) throw new Error(words);
    revalidatePath(`/dashboard/${eventId}/budget`);
    revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
    return;
  }
  if (error) {
    // Said to the couple, so in plain words; the database's own go to the log.
    console.error('[supabase-error] budget/actions.ts · from:event_vendor_payments.insert', error);
    throw new Error('That payment could not be recorded. Please try again.');
  }

  // Phase 2 PR-C — notify the VENDOR a payment was logged against their
  // booking so they can confirm receipt in the thread. Best-effort: a failed
  // notify must never roll back the recorded payment. Resolve the booking's
  // marketplace vendor owner via the admin client (the couple can't read
  // vendor_profiles); off-platform/manual vendors (no marketplace_vendor_id)
  // have no vendor account to notify, so this quietly no-ops.
  try {
    const admin = createAdminClient();
    const { data: ev } = await admin
      .from('event_vendors')
      .select('marketplace_vendor_id, vendor_name')
      .eq('vendor_id', vendorId)
      .maybeSingle();
    if (ev?.marketplace_vendor_id) {
      const { data: vp } = await admin
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .maybeSingle();
      const { data: thread } = await admin
        .from('chat_threads')
        .select('thread_id')
        .eq('event_id', eventId)
        .eq('vendor_profile_id', ev.marketplace_vendor_id)
        .maybeSingle();
      if (vp?.user_id) {
        const proofLine = proofR2Key ? ' A receipt is attached.' : '';
        await emitShopNotice({
          vendorProfileId: ev.marketplace_vendor_id,
          userId: vp.user_id,
          type: 'payment_logged',
          title: 'A couple logged a payment',
          body: `The couple recorded a ${formatPhp(amount)} payment.${proofLine} Confirm it was received.`,
          relatedUrl: thread?.thread_id
            ? supplierChatHref(eventId, thread.thread_id)
            : '/vendor-dashboard/messages',
          eventId,
        });
      }
    }
  } catch (e) {
    console.error('[budget] payment_logged notify failed:', e);
  }

  // Revalidate both /budget AND the workspace page — the embedded
  // VendorItemizationCard on the workspace surface needs the new payment
  // row + recomputed totals on the next visit.
  revalidatePath(`/dashboard/${eventId}/budget`);
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
}

/**
 * "Amount to pay" — a LATER installment, posted from the couple's Amount to pay
 * card (Payments tab and the chat quote card). NOT a second writer: it runs
 * `logPayment` itself, with every rule `logPayment` enforces (including
 * `decideLogPayment`, which sends a first payment back to `recordDeposit`), and
 * only turns its thrown refusal into a result the card can show in place.
 */
export async function logScheduledPayment(
  formData: FormData,
): Promise<{ status: 'ok' } | { status: 'error'; message: string }> {
  const refusal = await limitedHelperRefusal(formData.get('event_id'), 'budget');
  if (refusal) return { status: 'error', message: refusal };
  try {
    await logPayment(formData);
    return { status: 'ok' };
  } catch (err) {
    if (isRedirectError(err)) throw err;
    return {
      status: 'error',
      message: err instanceof Error && err.message ? err.message : 'Could not record that payment — please try again.',
    };
  }
}

/** One line in the conversation with a shop on Setnayan, and no notice. The payment is gone already, so nothing here refuses. */
async function sayPaymentTakenBack(supabase: Awaited<ReturnType<typeof createClient>>, gone: { eventId: string; vendorId: string; amountPhp: number }) {
  const { data, error } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('vendor_id', gone.vendorId)
    .eq('event_id', gone.eventId)
    .maybeSingle();
  if (error) logQueryError('deletePayment (chat line)', error, { eventId: gone.eventId, vendorId: gone.vendorId }, 'graceful_degrade');
  const shop = (data as { marketplace_vendor_id: string | null } | null)?.marketplace_vendor_id;
  if (shop) await postThreadSystemLine(createAdminClient(), { eventId: gone.eventId, vendorProfileId: shop, body: paymentTakenBackLine(gone.amountPhp) });
}

/**
 * Remove a logged payment. 👈 The hosts may remove one they recorded by mistake, by swipe with Undo, ONLY until the
 * supplier confirms it (owner 3 Dec 2026, SIMPLEST BUDGET answer 8). The server re-checks: a confirmed payment is the
 * supplier's word as much as the hosts', so it is refused here whatever the screen offered. Returns a result (never
 * throws for a refusal) so the Undo toast can put the row back and say why.
 * 💳 A first payment takes its mark on the booking with it, in the same step (`first_payment_row_takes_its_mark`).
 */
export async function deletePayment(formData: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'budget');
  const eventId = formData.get('event_id');
  const paymentId = formData.get('payment_id');
  if (typeof eventId !== 'string' || typeof paymentId !== 'string') {
    return { ok: false, error: 'Something was missing. Refresh and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: paymentRow, error: readErr } = await supabase
    .from('event_vendor_payments')
    .select('vendor_id, vendor_confirmed_at, payment_refused_at, payment_dispute_settled_at')
    .eq('payment_id', paymentId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (readErr) {
    logQueryError('deletePayment (read)', readErr, { eventId, paymentId });
    return { ok: false, error: 'We couldn’t check that payment. Try again.' };
  }
  if (!paymentRow) return { ok: false, error: 'That payment is already gone. Refresh to see the latest.' };
  const answer = paymentRow as { vendor_confirmed_at: string | null; payment_refused_at: string | null; payment_dispute_settled_at: string | null };
  if (answer.vendor_confirmed_at) {
    return { ok: false, error: 'The supplier has confirmed this payment, so it stays.' };
  }
  // The database keeps these too (guard_vendor_payment_confirmation): the row is what Setnayan settles the question from.
  if (answer.payment_refused_at || answer.payment_dispute_settled_at) {
    return { ok: false, error: 'The supplier said this payment did not arrive, so it stays on record.' };
  }

  await tellIfThisBookingIsAPlace((paymentRow as { vendor_id: string | null }).vendor_id);
  const { data: gone, error } = await supabase
    .from('event_vendor_payments')
    .delete()
    .eq('payment_id', paymentId)
    .eq('event_id', eventId)
    // Same re-check in the write itself, so a confirmation landing between the read and the delete still wins.
    .is('vendor_confirmed_at', null)
    .select('payment_id, amount_php');
  if (error) {
    // Never the database's own sentence on a couple's screen (walk, 24 Dec 2026). The detail is in the log.
    logQueryError('deletePayment', error, { eventId, paymentId });
    // The first payment's answer stands on its booking, and the database asks it in the same step.
    if (error.code === '42501') return { ok: false, error: 'The supplier has answered this payment, so it stays on record.' };
    return { ok: false, error: 'We couldn’t remove that payment. Nothing changed. Try again.' };
  }
  if (!gone || gone.length === 0) return { ok: false, error: 'That payment could not be removed. Refresh and try again.' };

  const vendorId = (paymentRow as { vendor_id: string | null }).vendor_id;
  // 💬 Only the press that removed the row gets here: "Payment logged" in the chat no longer stands alone.
  if (vendorId) await sayPaymentTakenBack(supabase, { eventId, vendorId, amountPhp: Number((gone[0] as { amount_php: number | string }).amount_php) });

  revalidatePath(`/dashboard/${eventId}/budget`);
  revalidatePath(`/dashboard/${eventId}`);
  if (vendorId) {
    revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
  }
  return { ok: true };
}
