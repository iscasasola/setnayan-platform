/**
 * Server-only companion to lib/vendor-service-payment-schedules.ts.
 *
 * Holds the couple-facing fetch for a vendor service's PAYMENT SCHEDULE. PR-B
 * renders the result on the couple's workspace; PR-A only persists + exposes the
 * read. Kept server-side (no client import) so the security model below stays on
 * the server boundary, matching vendor-payment-methods.server.ts.
 */
import 'server-only';
import { isStoredPaymentNote } from './payment-note-words';
import type { SupabaseClient } from '@supabase/supabase-js';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  installmentAPaymentFinishes,
  computeStepper,
  rowToCoupleFacing,
  type CoupleFacingScheduleItem,
  type PaymentScheduleItemRow,
  type PaymentSeqState,
  type PlanInstance,
  markEstimated,
  type PlanProgress,
  type PolicySnapshot,
} from '@/lib/vendor-service-payment-schedules';
import { bookingsToReadAsksOf, readAsks, withAsks } from '@/lib/asked-estimates';
import { readStayedDueDates } from '@/lib/plan-date-moved.server';
import { waitingDueWords } from '@/lib/payment-day-waits';
import { dayIsChosenAndADateWaits, fillPaymentDatesFromTheDay } from '@/lib/payment-day-waits.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLAN_PAYMENT_COLUMNS, planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { refundsTakenOff } from '@/lib/refunds-taken-off-read';
import { readLinePayments } from '@/lib/package-line-payments';
import { countedOnMainLine, mainLinesOf, PACKAGE_LINE_FACTS, type PackageLineFacts } from '@/lib/package-money';
import { displayUrlForPrivateStoredAsset } from '@/lib/uploads';
import { budgetPaymentProofPolicy } from '@/lib/r2-client-ref';
import { depositProofDisplayUrl } from '@/lib/deposit-proof.server';
import {
  DEPOSIT_DISPUTE_COLUMNS,
  LEDGER_DISPUTE_COLUMNS,
  readPaymentDispute,
  type DepositDisputeRow,
  type LedgerDisputeRow,
  type PaymentDispute,
} from '@/lib/payment-refusal';

/**
 * A booked vendor service's payment schedule, seq-ordered, for couple display.
 * Security model mirrors fetchPublishedMethodsForCouple:
 *   • `authedClient` (couple RLS) proves the couple owns this event_vendor row
 *     AND that the service genuinely belongs to that vendor;
 *   • `adminClient` then reads the schedule (owner-RLS'd on the vendor side),
 *     but only AFTER ownership is proven above.
 * Returns [] for off-platform/manual vendors (no marketplace profile), when the
 * couple doesn't own the event_vendor row, when the service doesn't belong to
 * that vendor, or when the service simply has no schedule defined.
 */
export async function fetchScheduleForCouple(opts: {
  authedClient: SupabaseClient;
  adminClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
  vendorServiceId: string;
}): Promise<CoupleFacingScheduleItem[]> {
  const { authedClient, adminClient, eventId, eventVendorId, vendorServiceId } = opts;

  // 1. Prove the couple owns this event_vendor (RLS-scoped read), and resolve
  //    the marketplace vendor the booking points at.
  const { data: ev } = await authedClient
    .from('event_vendors')
    .select('vendor_id, event_id, marketplace_vendor_id')
    .eq('vendor_id', eventVendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  const marketplaceVendorId =
    (ev as { marketplace_vendor_id: string | null } | null)?.marketplace_vendor_id ?? null;
  if (!marketplaceVendorId) return []; // off-platform/manual vendor → no schedule

  // 2. The service must belong to that same marketplace vendor — otherwise a
  //    couple could read any service's schedule by id. (admin client bypasses
  //    owner RLS; the ownership match is the guard.)
  const { data: svc } = await adminClient
    .from('vendor_services')
    .select('vendor_service_id, vendor_profile_id')
    .eq('vendor_service_id', vendorServiceId)
    .eq('vendor_profile_id', marketplaceVendorId)
    .maybeSingle();
  if (!svc) return [];

  // 3. Read the schedule (admin client bypasses owner RLS; ownership proven).
  const { data: rows } = await adminClient
    .from('vendor_service_payment_schedules')
    .select('*')
    .eq('vendor_service_id', vendorServiceId)
    .order('seq', { ascending: true });

  return ((rows ?? []) as PaymentScheduleItemRow[]).map(rowToCoupleFacing);
}

/**
 * The frozen per-booking PAYMENT PLAN (Phase 2 PR-B) for the couple's
 * workspace. finalizeVendor snapshots the booked service's schedule into
 * event_vendor_payment_plan at lock; this reads it back for display.
 *
 * Couple-scoped by RLS: the host-select policy on event_vendor_payment_plan
 * gates the row to event members (current_event_ids()), so the couple's own
 * `authedClient` is sufficient — no admin escalation needed (the plan is the
 * couple's own booking, unlike the schedule template which lives behind owner
 * RLS on the vendor side).
 *
 * Returns:
 *   • null  → no plan row yet (booking not locked, or pre-PR-B booking).
 *   • []    → a plan exists but the service had no schedule → render the
 *             direct-pay fallback.
 *   • [...] → the frozen installments, seq-ordered.
 */
export async function fetchPlanForCouple(opts: {
  authedClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
}): Promise<PlanInstance[] | null> {
  const { authedClient, eventId, eventVendorId } = opts;
  const { data } = await authedClient
    .from('event_vendor_payment_plan')
    .select('instances_json')
    .eq('event_id', eventId)
    .eq('event_vendor_id', eventVendorId)
    .maybeSingle();
  if (!data) return null;
  const raw = (data as { instances_json: unknown }).instances_json;
  if (!Array.isArray(raw)) return [];
  return (raw as PlanInstance[]).slice().sort((a, b) => a.seq - b.seq);
}

const planRowsOf = (raw: unknown): PlanInstance[] => (Array.isArray(raw) ? (raw as PlanInstance[]) : []);

/**
 * 📅 A plan whose dates still wait though the event's day is chosen: the database fills them (once) and the plan is read
 * again. The reader has already read this very plan under its own rights. Anything refused leaves the plan as it was,
 * and its payments say their rule.
 */
async function withChosenDates(client: SupabaseClient, eventId: string, eventVendorId: string, instances: PlanInstance[]): Promise<PlanInstance[]> {
  if (!instances.some((i) => waitingDueWords(i) !== null)) return instances;
  const { data: event, error } = await client.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle();
  if (error) logQueryError('withChosenDates.event', error, { eventId }, 'graceful_degrade');
  if (error || !dayIsChosenAndADateWaits(event, instances)) return instances;
  if (!(await fillPaymentDatesFromTheDay(createAdminClient(), eventId))) return instances;
  const again = await client.from('event_vendor_payment_plan').select('instances_json').eq('event_id', eventId).eq('event_vendor_id', eventVendorId).maybeSingle();
  if (again.error || !again.data) {
    if (again.error) logQueryError('withChosenDates.plan', again.error, { eventId }, 'graceful_degrade');
    return instances;
  }
  return planRowsOf((again.data as { instances_json: unknown }).instances_json);
}

/**
 * The full per-booking PLAN PROGRESS for the couple's stepper (Phase 2 PR-D):
 * the frozen installments folded with the couple's logged payments (matched by
 * schedule_instance_seq) into per-installment states (due / pending / paid),
 * plus the plan-level cleared_at.
 *
 * Couple-scoped by RLS: both event_vendor_payment_plan and event_vendor_payments
 * are gated to event members (current_event_ids()), so the couple's own
 * authedClient reads both directly — no admin escalation.
 *
 * Returns { steps: null, clearedAt: null } when there's no frozen plan (booking
 * not locked / pre-PR-B). steps = [] for a locked-but-no-schedule booking.
 */
export async function fetchPlanProgressForCouple(opts: {
  authedClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
}): Promise<PlanProgress> {
  const { authedClient, eventId, eventVendorId } = opts;

  const { data: planRow, error: planError } = await authedClient
    .from('event_vendor_payment_plan')
    .select('instances_json, cleared_at, is_default_seeded, created_at')
    .eq('event_id', eventId)
    .eq('event_vendor_id', eventVendorId)
    .maybeSingle();
  // 🔎 A refused read is not "no plan": `readComplete: false` lets a caller that NAMES a due amount stay silent.
  if (!planRow) return { steps: null, clearedAt: null, readComplete: !planError };

  const raw = (planRow as { instances_json: unknown }).instances_json;
  const instances: PlanInstance[] = await withChosenDates(authedClient, eventId, eventVendorId, planRowsOf(raw));
  const clearedAt = (planRow as { cleared_at: string | null }).cleared_at ?? null;
  const isDefaultSeeded =
    (planRow as { is_default_seeded: boolean | null }).is_default_seeded ?? false;

  // The couple's logged payments on this booking (couple-RLS) — only the seq +
  // confirmation flag matter for the stepper.
  const [{ data: payRows, error: payError }, { data: booking, error: bookingError }] = await Promise.all([
    authedClient
      .from('event_vendor_payments')
      .select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}, created_at`)
      .eq('event_id', eventId)
      .eq('vendor_id', eventVendorId),
    authedClient.from('event_vendors').select(`vendor_id, marketplace_vendor_id, deposit_declined_at, ${PACKAGE_LINE_FACTS}`).eq('event_id', eventId).eq('vendor_id', eventVendorId).maybeSingle(),
  ]);
  const row = booking as unknown as (PackageLineFacts & { marketplace_vendor_id: string | null; deposit_declined_at: string | null }) | null;
  const declinedAt = row?.deposit_declined_at ?? null;
  // 📦 What was logged on the lines its package covers pays the plan down too.
  const fromLines = row ? await readLinePayments<PlanPaymentRow & { vendor_id: string }>(authedClient, row, 'schedule_instance_seq, amount_php, created_at') : [];
  const paid = await refundsTakenOff((payRows ?? []) as unknown as (PlanPaymentRow & { vendor_id: string })[]);
  const payments: PaymentSeqState[] = [
    ...(paid ?? []).map((p) => planPaymentOf(p, declinedAt)),
    ...(fromLines ?? []).map((p) => planPaymentOf(p, null)),
    // ✍️ No shop to confirm it: what the hosts logged is what was paid (the paid rule, `lib/paid-to-vendor.ts`).
  ].map((p) => (row && !row.marketplace_vendor_id && !p.refused ? { ...p, vendor_confirmed: true } : p));

  // A refused payments read folds as "nothing paid" — every installment would read 'due'. Said, not hidden.
  const asks = isDefaultSeeded || payments.some((p) => p.before_refund) ? ((await readAsks(authedClient, [eventVendorId])).get(eventVendorId) ?? []) : [];
  const steps = withAsks(markEstimated(computeStepper(instances, payments), isDefaultSeeded), asks, payments);
  // Nobody agreed to an estimate's days, so none of them "stayed".
  const [stayedSeqs] = clearedAt || isDefaultSeeded
    ? [[]]
    : await readStayedDueDates(authedClient, eventId, [{ planMadeAt: (planRow as { created_at?: string | null }).created_at ?? null, steps }]);
  return { steps, clearedAt, isDefaultSeeded, stayedSeqs, readComplete: !payError && !bookingError && fromLines !== null && paid !== null };
}

/**
 * The plan instalment a payment about to be logged finishes, for its `schedule_instance_seq`: the shop's Money page and
 * the "Mark payment cleared" gate read a paid instalment by that name (`installmentAPaymentFinishes`). Null with no
 * plan, for part of an instalment, or when a read is refused: the payment is recorded either way, only unnamed.
 */
export async function installmentForPayment(client: SupabaseClient, eventId: string, eventVendorId: string, amountPhp: number): Promise<number | null> {
  const [plan, pays, booking] = await Promise.all([
    client.from('event_vendor_payment_plan').select('instances_json').eq('event_id', eventId).eq('event_vendor_id', eventVendorId).maybeSingle(),
    client.from('event_vendor_payments').select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}`).eq('event_id', eventId).eq('vendor_id', eventVendorId),
    client.from('event_vendors').select(`vendor_id, deposit_declined_at, ${PACKAGE_LINE_FACTS}`).eq('event_id', eventId).eq('vendor_id', eventVendorId).maybeSingle(),
  ]);
  const failed = plan.error ?? pays.error ?? booking.error;
  if (failed) {
    logQueryError('installmentForPayment', failed, { eventId, eventVendorId }, 'graceful_degrade');
    return null;
  }
  const raw = (plan.data as { instances_json: unknown } | null)?.instances_json;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const row = booking.data as unknown as (PackageLineFacts & { deposit_declined_at: string | null }) | null;
  const fromLines = row ? await readLinePayments<PlanPaymentRow & { vendor_id: string }>(client, row, 'schedule_instance_seq, amount_php') : [];
  const paid = await refundsTakenOff((pays.data ?? []) as unknown as (PlanPaymentRow & { vendor_id: string })[]);
  if (fromLines === null || paid === null) return null;
  const logged = [
    ...paid.map((p) => planPaymentOf(p, row?.deposit_declined_at)),
    ...fromLines.map((p) => planPaymentOf(p, null)),
  ];
  return installmentAPaymentFinishes(raw as PlanInstance[], logged, amountPhp);
}

/**
 * The vendor-side read of a booking's PLAN PROGRESS for the thread stepper +
 * "Mark payment cleared" gate (Phase 2 PR-D). event_vendor_payment_plan +
 * event_vendor_payments are both couple-RLS'd, so this mirrors
 * fetchPendingVendorPayments: prove the CALLING VENDOR owns the booking (its
 * marketplace_vendor_id === the caller's vendor_profile_id), THEN admin-read the
 * plan + payments. Returns one entry per booking of the vendor's on this event
 * that carries a frozen plan; bookings with no plan are omitted.
 */
export type VendorPlanProgressRow = PlanProgress & {
  eventVendorId: string;
  vendorLabel: string;
  // No-Show Downpayment Protection — when this booking locked under a
  // protected reservation policy the couple acknowledged, the ISO date they
  // acknowledged it. Drives the "Protected by your reservation policy" badge.
  reservationAcknowledgedAt: string | null;
};

export async function fetchPlanProgressForVendor(opts: {
  adminClient: SupabaseClient;
  eventId: string;
  vendorProfileId: string;
}): Promise<VendorPlanProgressRow[]> {
  return (await readPlanProgressForVendor(opts)).plans;
}

/**
 * ⚖ THE SAME READ, SAYING WHETHER IT WAS WHOLE (owner screenshot 17 Nov: Details read "Paid —" on a booked plan).
 * `complete: false` when the bookings, the plans or the payments were refused — then a "₱0 paid" drawn from it would
 * be a lie (every installment reads 'due' when the payments never arrived), so a money figure must say "couldn't load".
 * The acknowledgements carry no money and do not count.
 */
export async function readPlanProgressForVendor(opts: {
  adminClient: SupabaseClient;
  eventId: string;
  vendorProfileId: string;
}): Promise<{ plans: VendorPlanProgressRow[]; complete: boolean }> {
  const { adminClient, eventId, vendorProfileId } = opts;

  // 1. The vendor's bookings on this event (ownership-scoped).
  const { data: bookings, error: bookingsError } = await adminClient
    .from('event_vendors')
    .select(`vendor_id, vendor_name, deposit_declined_at, lock_request_state, lock_requested_at, lock_agreed_at, ${PACKAGE_LINE_FACTS}`)
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId);
  const allRows = (bookings ?? []) as unknown as Array<PackageLineFacts & Parameters<typeof lockRequestStateOf>[0] & { vendor_name: string | null; deposit_declined_at: string | null }>;
  // Nothing is due on a booking that ended: its plan stays on record and is no longer drawn.
  const evRows = allRows.filter((b) => lockRequestStateOf(b, true) !== 'ended');
  if (bookingsError) {
    logQueryError('readPlanProgressForVendor.bookings', bookingsError, { eventId, vendorProfileId }, 'graceful_degrade');
    return { plans: [], complete: false };
  }
  if (evRows.length === 0) return { plans: [], complete: true };
  const eventVendorIds = evRows.map((b) => b.vendor_id).filter(Boolean);

  // 2. Frozen plans on those bookings.
  const { data: plans, error: plansError } = await adminClient
    .from('event_vendor_payment_plan')
    .select('event_vendor_id, instances_json, cleared_at, created_at, is_default_seeded')
    .eq('event_id', eventId)
    .in('event_vendor_id', eventVendorIds);
  const planRows = (plans ?? []) as Array<{
    event_vendor_id: string;
    instances_json: unknown;
    cleared_at: string | null;
    created_at: string | null;
    is_default_seeded: boolean | null;
  }>;
  if (plansError) {
    logQueryError('readPlanProgressForVendor.plans', plansError, { eventId, vendorProfileId }, 'graceful_degrade');
    return { plans: [], complete: false };
  }
  if (planRows.length === 0) return { plans: [], complete: true };

  // 3. All logged payments on those bookings (seq + confirm flag).
  const { data: payRows, error: payError } = await adminClient
    .from('event_vendor_payments')
    .select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}, created_at`)
    .in('vendor_id', eventVendorIds);
  const paid = await refundsTakenOff((payRows ?? []) as unknown as Array<PlanPaymentRow & { vendor_id: string }>, adminClient);
  const paymentsByVendor = new Map<string, PaymentSeqState[]>();
  const declinedBy = new Map(evRows.map((b) => [b.vendor_id, b.deposit_declined_at]));
  const counted = countedOnMainLine(paid ?? [], mainLinesOf(evRows), declinedBy);
  for (const p of counted) {
    const list = paymentsByVendor.get(p.vendor_id) ?? [];
    list.push(planPaymentOf(p, declinedBy.get(p.vendor_id)));
    paymentsByVendor.set(p.vendor_id, list);
  }

  const nameByVendor = new Map(evRows.map((b) => [b.vendor_id, b.vendor_name]));

  // No-Show Downpayment Protection — frozen reservation acknowledgements on these
  // bookings (admin-read; ownership already proven via the bookings query above).
  const ackByVendor = new Map<string, string>();
  const { data: ackRows } = await adminClient
    .from('event_vendor_policy_acknowledgements')
    .select('event_vendor_id, acknowledged_at')
    .eq('event_id', eventId)
    .in('event_vendor_id', eventVendorIds);
  for (const a of (ackRows ?? []) as Array<{
    event_vendor_id: string;
    acknowledged_at: string;
  }>) {
    ackByVendor.set(a.event_vendor_id, a.acknowledged_at);
  }

  const asksBy = await readAsks(adminClient, bookingsToReadAsksOf(planRows.filter((p) => p.is_default_seeded).map((p) => p.event_vendor_id), counted));
  const dated: PlanInstance[][] = [];
  for (const plan of planRows) dated.push(await withChosenDates(adminClient, eventId, plan.event_vendor_id, planRowsOf(plan.instances_json)));
  const rows = planRows.map((plan, i) => {
    const instances = dated[i]!;
    return {
      eventVendorId: plan.event_vendor_id,
      vendorLabel: nameByVendor.get(plan.event_vendor_id)?.trim() || 'this booking',
      steps: withAsks(markEstimated(computeStepper(instances, paymentsByVendor.get(plan.event_vendor_id) ?? []), plan.is_default_seeded), asksBy.get(plan.event_vendor_id) ?? [], paymentsByVendor.get(plan.event_vendor_id) ?? []),
      isDefaultSeeded: plan.is_default_seeded === true,
      clearedAt: plan.cleared_at,
      reservationAcknowledgedAt: ackByVendor.get(plan.event_vendor_id) ?? null,
    };
  });
  if (payError) logQueryError('readPlanProgressForVendor.payments', payError, { eventId, vendorProfileId }, 'graceful_degrade');
  const stayed = await readStayedDueDates(
    adminClient,
    eventId,
    rows.map((r, i) => ({ planMadeAt: planRows[i]!.created_at, steps: r.clearedAt || r.isDefaultSeeded ? [] : r.steps })),
  );
  return { plans: rows.map((r, i) => ({ ...r, stayedSeqs: stayed[i] })), complete: !payError && paid !== null };
}

/** One couple-logged payment awaiting the vendor's confirmation. */
export type PendingVendorPayment = {
  paymentId: string;
  eventVendorId: string;
  amountPhp: number;
  paidAt: string;
  method: string | null;
  reference: string | null;
  notes: string | null;
  /** The installment label this payment was attributed to, if any. */
  installmentLabel: string | null;
  /** Presigned GET URL for the couple's attached receipt, if any. */
  proofUrl: string | null;
  /** The row the couple's DEPOSIT wrote — its refusal is the booking's (H4). */
  isDepositRecord: boolean;
  /** The supplier's "it never reached me" and Setnayan's ruling, if any (H4). */
  dispute: PaymentDispute | null;
};

/**
 * Vendor-side read of the couple's PENDING (unconfirmed) payments on a booking,
 * for the Accept card in the vendor chat thread (Phase 2 PR-C).
 *
 * event_vendor_payments is the COUPLE's table (couple-RLS) — the vendor's own
 * client can't read it. So this mirrors the pax-actions / fetchScheduleForCouple
 * security model in reverse: prove the CALLING VENDOR owns the booking (the
 * event_vendor's marketplace_vendor_id === the caller's vendor_profile_id, both
 * read via the admin client), THEN admin-read the unconfirmed payments. Returns
 * [] when the booking isn't the vendor's, or there's nothing pending.
 *
 * The installment label is resolved from the booking's frozen plan
 * (event_vendor_payment_plan.instances_json) by schedule_instance_seq; the proof
 * is presigned for a short-lived GET. Best-effort enrichment — a missing plan /
 * proof just yields nulls, never an empty list.
 */
export async function fetchPendingVendorPayments(opts: {
  adminClient: SupabaseClient;
  eventId: string;
  vendorProfileId: string;
}): Promise<PendingVendorPayment[]> {
  return (await readPendingVendorPayments(opts)).payments;
}

/**
 * 🧾 THE SAME READ, WITH WHETHER IT ANSWERED (A6-02 · A6-45, final check 25 Nov). The bookings and the unconfirmed
 * payments reads used to drop their errors, so a refused read came back `[]` and the supplier read "No payments to
 * confirm yet" over a payment the couple really logged. `complete: false` = one of them was refused — a surface says
 * the payments couldn't load. (The plan-label read stays best-effort: a missing label never hides a payment.)
 */
export async function readPendingVendorPayments(opts: {
  adminClient: SupabaseClient;
  eventId: string;
  vendorProfileId: string;
}): Promise<{ payments: PendingVendorPayment[]; complete: boolean }> {
  const { adminClient, eventId, vendorProfileId } = opts;

  // 1. The vendor's bookings on this event (ownership-scoped) — with the
  //    deposit's refusal, which lives on the booking (lib/payment-refusal).
  const { data: bookings, error: bookingsError } = await adminClient
    .from('event_vendors')
    .select(`vendor_id, deposit_proof_url, ${DEPOSIT_DISPUTE_COLUMNS}`)
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId);
  if (bookingsError) {
    logQueryError('readPendingVendorPayments.bookings', bookingsError, { eventId }, 'graceful_degrade');
    return { payments: [], complete: false };
  }
  const bookingById = new Map(
    ((bookings ?? []) as Array<DepositDisputeRow & { vendor_id: string; deposit_proof_url: string | null }>).map((b) => [b.vendor_id, b]),
  );
  const eventVendorIds = Array.from(bookingById.keys()).filter(Boolean);
  if (eventVendorIds.length === 0) return { payments: [], complete: true };

  // 2. Unconfirmed payments on those bookings.
  const { data: rows, error: rowsError } = await adminClient
    .from('event_vendor_payments')
    .select(
      `payment_id, vendor_id, amount_php, paid_at, method, reference, notes, proof_r2_key, schedule_instance_seq, vendor_confirmed_at, ${LEDGER_DISPUTE_COLUMNS}`,
    )
    .in('vendor_id', eventVendorIds)
    .is('vendor_confirmed_at', null)
    .order('paid_at', { ascending: false });
  if (rowsError) {
    logQueryError('readPendingVendorPayments.payments', rowsError, { eventId }, 'graceful_degrade');
    return { payments: [], complete: false };
  }
  const payments = (rows ?? []) as Array<LedgerDisputeRow & {
    payment_id: string;
    vendor_id: string;
    amount_php: number;
    paid_at: string;
    method: string | null;
    reference: string | null;
    notes: string | null;
    proof_r2_key: string | null;
    schedule_instance_seq: number | null;
  }>;
  if (payments.length === 0) return { payments: [], complete: true };

  // 3. Resolve installment labels from each booking's frozen plan (seq → label).
  //    ONE batched read keyed by event_vendor_id — not N per-vendor round-trips
  //    (this runs on the vendor message-thread page, once per pending vendor).
  const planByVendor = new Map<string, Map<number, string>>();
  const uniqueVendorIds = Array.from(new Set(payments.map((p) => p.vendor_id)));
  const { data: plans } = await adminClient
    .from('event_vendor_payment_plan')
    .select('event_vendor_id, instances_json')
    .eq('event_id', eventId)
    .in('event_vendor_id', uniqueVendorIds);
  for (const plan of (plans ?? []) as Array<{ event_vendor_id: string; instances_json?: unknown }>) {
    const raw = plan.instances_json;
    const map = new Map<number, string>();
    if (Array.isArray(raw)) {
      for (const inst of raw as PlanInstance[]) {
        if (typeof inst?.seq === 'number') map.set(inst.seq, inst.label);
      }
    }
    planByVendor.set(plan.event_vendor_id, map);
  }

  // 4. Presign proof receipts in parallel + assemble.
  const assembled = await Promise.all(
    payments.map(async (p): Promise<PendingVendorPayment> => {
      const label =
        p.schedule_instance_seq != null
          ? (planByVendor.get(p.vendor_id)?.get(p.schedule_instance_seq) ?? null)
          : null;
      let proofUrl: string | null = null;
      if (p.proof_r2_key) {
        try {
          // 🔒 The host's receipt lives in the PRIVATE thread-files bucket under
          // this event's own `payment-proof/events/<id>/` folder — the ONLY folder
          // its writer (budget/actions.ts) accepts. Signed only from there.
          proofUrl = await displayUrlForPrivateStoredAsset(p.proof_r2_key, budgetPaymentProofPolicy(eventId));
        } catch {
          proofUrl = null;
        }
      } else if (p.is_deposit_record === true) {
        // The first payment's receipt is kept on the BOOKING (`deposit_proof_url`), never on its ledger row: without
        // this the supplier was asked to confirm money with no receipt beside it (found by the walk, 2026-12-30).
        proofUrl = await depositProofDisplayUrl(bookingById.get(p.vendor_id)?.deposit_proof_url, eventId).catch(() => null);
      }
      return {
        paymentId: p.payment_id,
        eventVendorId: p.vendor_id,
        amountPhp: Number(p.amount_php ?? 0),
        paidAt: p.paid_at,
        method: p.method,
        reference: p.reference,
        notes: isStoredPaymentNote(p.notes) ? null : p.notes,
        installmentLabel: label,
        proofUrl,
        isDepositRecord: p.is_deposit_record === true,
        dispute: readPaymentDispute(p, bookingById.get(p.vendor_id)),
      };
    }),
  );
  return { payments: assembled, complete: true };
}

// ===========================================================================
// No-Show Downpayment Protection — frozen-evidence snapshot + reads.
//
// At lock, finalizeVendor freezes the booked service's seq-0 downpayment
// reservation policy into event_vendor_policy_acknowledgements as write-once
// evidence (Setnayan holds no money — this is the defensible paper trail). The
// couple's workspace renders the acknowledgement read-only; the admin dispute
// surface reads the frozen snapshot to adjudicate a forfeit.
// ===========================================================================

/** A frozen policy acknowledgement row for couple / admin display. */
export type PolicyAcknowledgement = {
  ackId: string;
  eventId: string;
  eventVendorId: string;
  vendorProfileId: string | null;
  snapshot: PolicySnapshot;
  acknowledgedBy: string | null;
  acknowledgedAt: string;
};

/**
 * Snapshot the downpayment reservation policy into the write-once ack row at
 * lock. Best-effort + idempotent: inserts only when no acknowledgement exists
 * for the booking yet (evidence is immutable — a re-lock must NOT overwrite the
 * original acknowledgement). Uses the service-role `adminClient` (the same
 * client finalizeVendor's plan upsert rides), so it never depends on the
 * couple's RLS at the lock boundary. Returns true when a row was written.
 *
 * Only call when the policy is "protected" (isProtectedPolicy) — i.e. the
 * couple was shown + ticked the acknowledgement gate before the lock committed.
 */
export async function snapshotPolicyAcknowledgement(opts: {
  adminClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
  vendorProfileId: string | null;
  snapshot: PolicySnapshot;
  acknowledgedBy: string | null;
}): Promise<boolean> {
  const { adminClient, eventId, eventVendorId, vendorProfileId, snapshot, acknowledgedBy } = opts;

  // Write-once: if an acknowledgement already exists for this booking, leave the
  // original frozen evidence untouched.
  const { data: existing } = await adminClient
    .from('event_vendor_policy_acknowledgements')
    .select('ack_id')
    .eq('event_id', eventId)
    .eq('event_vendor_id', eventVendorId)
    .maybeSingle();
  if (existing) return false;

  const { error } = await adminClient
    .from('event_vendor_policy_acknowledgements')
    .insert({
      event_id: eventId,
      event_vendor_id: eventVendorId,
      vendor_profile_id: vendorProfileId,
      policy_snapshot_json: snapshot,
      acknowledged_by: acknowledgedBy,
    });
  return !error;
}

/**
 * The frozen reservation-policy acknowledgement for the couple's workspace
 * (read-only render beside the PaymentPlanStepper). Couple-scoped by RLS via
 * the host-select policy (current_event_ids()), so the couple's own
 * authedClient reads it directly. Returns null when no acknowledgement exists.
 */
export async function fetchPolicyAcknowledgementForCouple(opts: {
  authedClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
}): Promise<PolicyAcknowledgement | null> {
  const { authedClient, eventId, eventVendorId } = opts;
  const { data } = await authedClient
    .from('event_vendor_policy_acknowledgements')
    .select('ack_id, event_id, event_vendor_id, vendor_profile_id, policy_snapshot_json, acknowledged_by, acknowledged_at')
    .eq('event_id', eventId)
    .eq('event_vendor_id', eventVendorId)
    .maybeSingle();
  if (!data) return null;
  const row = data as {
    ack_id: string;
    event_id: string;
    event_vendor_id: string;
    vendor_profile_id: string | null;
    policy_snapshot_json: PolicySnapshot;
    acknowledged_by: string | null;
    acknowledged_at: string;
  };
  return {
    ackId: row.ack_id,
    eventId: row.event_id,
    eventVendorId: row.event_vendor_id,
    vendorProfileId: row.vendor_profile_id,
    snapshot: row.policy_snapshot_json,
    acknowledgedBy: row.acknowledged_by,
    acknowledgedAt: row.acknowledged_at,
  };
}

/**
 * Every frozen policy acknowledgement for a set of vendor profiles, keyed by
 * vendor_profile_id, for the admin dispute surface. Admin-only (the caller is
 * the /admin layer which already gates on is_admin); uses the service-role
 * adminClient. Used to attach immutable forfeit evidence to a dispute row.
 */
export async function fetchPolicyAcknowledgementsByVendor(opts: {
  adminClient: SupabaseClient;
  vendorProfileIds: string[];
}): Promise<Map<string, PolicyAcknowledgement[]>> {
  const { adminClient, vendorProfileIds } = opts;
  const out = new Map<string, PolicyAcknowledgement[]>();
  if (vendorProfileIds.length === 0) return out;
  const { data, error } = await adminClient
    .from('event_vendor_policy_acknowledgements')
    .select('ack_id, event_id, event_vendor_id, vendor_profile_id, policy_snapshot_json, acknowledged_by, acknowledged_at')
    .in('vendor_profile_id', vendorProfileIds)
    .order('acknowledged_at', { ascending: false });
  // A8·E-4: a refused read throws, so the dispute screen says "Couldn't read" instead of showing no evidence.
  if (error) throw error;
  for (const row of (data ?? []) as Array<{
    ack_id: string;
    event_id: string;
    event_vendor_id: string;
    vendor_profile_id: string | null;
    policy_snapshot_json: PolicySnapshot;
    acknowledged_by: string | null;
    acknowledged_at: string;
  }>) {
    if (!row.vendor_profile_id) continue;
    const list = out.get(row.vendor_profile_id) ?? [];
    list.push({
      ackId: row.ack_id,
      eventId: row.event_id,
      eventVendorId: row.event_vendor_id,
      vendorProfileId: row.vendor_profile_id,
      snapshot: row.policy_snapshot_json,
      acknowledgedBy: row.acknowledged_by,
      acknowledgedAt: row.acknowledged_at,
    });
    out.set(row.vendor_profile_id, list);
  }
  return out;
}
