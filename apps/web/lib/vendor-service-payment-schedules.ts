/**
 * Vendor service PAYMENT SCHEDULES — shared types + helpers.
 *
 * Vendor Transaction Lifecycle · Phase 2 · PR-A. A vendor defines, at
 * service-create (stage 0), HOW a couple pays: a downpayment (seq 0) plus
 * payment 1…X (seq 1..N). Each installment carries an amount (a % of the total
 * via `percent_bps` OR a fixed PHP figure via `amount_centavos`) and an optional
 * anchored due date (`due_anchor` + `due_offset_days`).
 *
 * The schedule is a reusable TEMPLATE on the vendor_services row. It is OPTIONAL
 * — a service may carry zero installments. The vendor editor persists rows as a
 * replace-all set per service; couples read them for display (the workspace
 * render lands in PR-B).
 *
 * Pure types + helpers live here so every surface shares one implementation and
 * client components can import them without dragging server-only code into the
 * client bundle. The couple-facing fetch lives in the server-only companion
 * ./vendor-service-payment-schedules.server.ts.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type AmountKind = 'percent' | 'fixed';
export type DueAnchor = 'on_lock' | 'before_event';

export type PaymentScheduleItemRow = {
  schedule_item_id: string;
  vendor_service_id: string;
  vendor_profile_id: string;
  seq: number;
  label: string;
  amount_kind: AmountKind;
  percent_bps: number | null;
  amount_centavos: number | null;
  due_anchor: DueAnchor | null;
  due_offset_days: number | null;
  created_at: string;
  updated_at: string;
  // No-Show Downpayment Protection — reservation policy on the downpayment
  // (seq 0) row only. Null/false on every non-downpayment installment.
  cancellation_terms: string | null;
  downpayment_non_refundable: boolean;
  refund_window_days: number | null;
  no_show_forfeit: boolean;
};

// ===========================================================================
// No-Show Downpayment Protection — reservation policy on the downpayment row.
//
// The vendor's no-show / cancellation terms attach to the seq-0 downpayment
// installment. The couple must ACKNOWLEDGE them before a lock commits (when
// the downpayment is non-refundable OR carries a no-show forfeit); the policy
// text is then FROZEN into event_vendor_policy_acknowledgements at lock so a
// later template edit can't rewrite forfeit-dispute history. No money moves.
// ===========================================================================

/** The reservation policy fields as carried on the seq-0 downpayment row. */
export type DownpaymentPolicy = {
  cancellation_terms: string | null;
  downpayment_non_refundable: boolean;
  refund_window_days: number | null;
  no_show_forfeit: boolean;
};

/**
 * The immutable policy snapshot stored in
 * event_vendor_policy_acknowledgements.policy_snapshot_json at lock. Captures
 * the downpayment's policy fields + its human label + the resolved amount, so
 * an admin can adjudicate a forfeit from this row alone.
 */
export type PolicySnapshot = DownpaymentPolicy & {
  /** The downpayment installment's label at lock-time (e.g. "Downpayment"). */
  downpayment_label: string | null;
  /** The resolved downpayment amount (PHP) at lock, when computable. */
  downpayment_amount_php: number | null;
};

/**
 * Whether a reservation policy is "protected" — i.e. it carries terms a couple
 * must explicitly acknowledge before locking (non-refundable downpayment OR a
 * no-show forfeit). A plain refund-window-only disclosure is NOT a gate.
 */
export function isProtectedPolicy(p: DownpaymentPolicy | null | undefined): boolean {
  if (!p) return false;
  return Boolean(p.downpayment_non_refundable) || Boolean(p.no_show_forfeit);
}

/**
 * Pull the reservation policy off a service's schedule rows. The policy lives
 * on the seq-0 (downpayment) row only; returns null when there's no downpayment
 * row or it carries no terms at all. A refund-window-only policy is still
 * returned so the disclosure can render, but isProtectedPolicy gates the
 * acknowledgement.
 */
export function downpaymentPolicyFromRows(
  rows: Pick<
    PaymentScheduleItemRow,
    'seq' | 'cancellation_terms' | 'downpayment_non_refundable' | 'refund_window_days' | 'no_show_forfeit'
  >[],
): DownpaymentPolicy | null {
  const dp = rows.find((r) => r.seq === 0);
  if (!dp) return null;
  const policy: DownpaymentPolicy = {
    cancellation_terms: dp.cancellation_terms ?? null,
    downpayment_non_refundable: Boolean(dp.downpayment_non_refundable),
    refund_window_days: dp.refund_window_days ?? null,
    no_show_forfeit: Boolean(dp.no_show_forfeit),
  };
  const hasAny =
    policy.cancellation_terms != null ||
    policy.downpayment_non_refundable ||
    policy.refund_window_days != null ||
    policy.no_show_forfeit;
  return hasAny ? policy : null;
}

/** Hard ceiling on installments per service — keeps the card/editor tidy. */
export const MAX_SCHEDULE_ITEMS = 12;

export const DUE_ANCHOR_LABELS: Record<DueAnchor, string> = {
  on_lock: 'after booking is locked',
  before_event: 'before the event',
};

/**
 * One installment as the editor/action work with it before it becomes a DB row
 * (no ids, percent as a whole number, fixed as whole pesos — the human units).
 */
export type ScheduleItemDraft = {
  seq: number;
  label: string;
  amount_kind: AmountKind;
  /** Whole-number percent (0–100) when amount_kind = 'percent', else null. */
  percent: number | null;
  /** Whole pesos when amount_kind = 'fixed', else null. */
  amount_php: number | null;
  due_anchor: DueAnchor | null;
  /** Days relative to the anchor; null when no anchor. */
  due_offset_days: number | null;
  // No-Show Downpayment Protection — only meaningful on the downpayment (seq 0)
  // row; the editor renders these fields on that row alone.
  cancellation_terms: string | null;
  downpayment_non_refundable: boolean;
  refund_window_days: number | null;
  no_show_forfeit: boolean;
};

/** Display-shaped installment for couple-facing surfaces (PR-B renders it). */
export type CoupleFacingScheduleItem = {
  schedule_item_id: string;
  seq: number;
  label: string;
  amount_kind: AmountKind;
  /** Whole-number percent (0–100) for percent installments, else null. */
  percent: number | null;
  /** Whole pesos for fixed installments, else null. */
  amount_php: number | null;
  due_anchor: DueAnchor | null;
  due_offset_days: number | null;
};

/** percent (whole 0–100) → basis points (0–10000). */
export function pctToBps(pct: number): number {
  return Math.round(pct * 100);
}

/** basis points (0–10000) → percent (whole 0–100). */
export function bpsToPct(bps: number): number {
  return Math.round(bps / 100);
}

/** pesos → centavos. Centavos in, centavos out — `13400.50` → `1340050`. */
export function phpToCentavos(php: number): number {
  return Math.round(php * 100);
}

/**
 * centavos → pesos, KEEPING THE CENTAVOS — `1340050` → `13400.5`.
 *
 * 🔴 THIS USED TO BE `Math.round(centavos / 100)`, AND TWO OF ITS CALLERS ARE
 * NOT DISPLAYS — SO IT ROUNDED BEFORE STORING:
 *
 *  • `rowToDraft` fills the supplier's schedule EDITOR from the stored row, and
 *    saving sends the draft back through `phpToCentavos`. So opening a schedule
 *    whose `amount_centavos` was `1340050` and pressing Save WITHOUT TOUCHING
 *    IT wrote `1340100` back — the round trip silently moved the installment by
 *    50 centavos, with nothing on screen to show it had happened.
 *  • `computePlanInstances` freezes the couple's plan into
 *    `event_vendor_payment_plan.instances_json` at lock. A rounded figure there
 *    is the amount the couple is later ASKED TO PAY, stored wrong for the life
 *    of the booking.
 *
 * ⚖ CENTAVOS ARE REACHABLE BY CONSTRUCTION, not by accident. `amount_centavos`
 * is `BIGINT` (migration `20270202160004_vendor_service_payment_schedules.sql`),
 * and accepting a proposal writes `event_vendors.total_cost_php =
 * v_total_centavos::numeric / 100.0`
 * (`20270201674389_proposal_accept_writes_priced_pick.sql`), so a percent
 * installment off that total lands on a centavo routinely: 30% of ₱187,501 is
 * ₱56,250.30.
 *
 * 🔑 ITS IDENTICALLY-NAMED SIBLING IN `lib/payouts.ts` ALREADY DID THIS
 * CORRECTLY (`Math.round(centavos) / 100`). Two exported functions, one name,
 * one of them wrong — which is why this one is now spelled exactly like that
 * one rather than merely fixed.
 */
export function centavosToPhp(centavos: number): number {
  return Math.round(centavos) / 100;
}

/**
 * A PERCENT INSTALLMENT'S PESO AMOUNT — `percent_bps` of a peso total, rounded
 * to the CENTAVO.
 *
 * 🔴 BOTH CALL SITES USED TO WRITE `Math.round((totalCostPhp * percent_bps) /
 * 10000)` INLINE, rounding to the whole peso. 30% of ₱187,501 became ₱56,250
 * instead of ₱56,250.30 — and both sites then persist the result: one into
 * `event_vendor_payment_plan.instances_json` (the couple's plan), one into the
 * reservation-terms evidence snapshot the couple acknowledges at lock.
 *
 * ⚖ THE ORDER OF OPERATIONS IS LOAD-BEARING. Dividing first
 * (`total * bps / 10000` then rounding to 2dp) loses precision in the double
 * before the rounding can see it; multiplying to centavos FIRST and rounding
 * there keeps the arithmetic integral where it matters. 3,000 bps of ₱187,501:
 * `187501 * 3000 / 100` = `5,625,030` centavos exactly → `56250.3`.
 *
 * 🔑 ONE FUNCTION, NOT TWO COPIES, deliberately: a guard on one inline
 * expression cannot see the other, and this app has already shipped a fix to
 * one of two identical spellings while the second kept the defect.
 */
export function pctOfTotalPhp(totalCostPhp: number, percentBps: number): number {
  return Math.round((totalCostPhp * percentBps) / 100) / 100;
}

// ===========================================================================
// Per-booking PLAN SNAPSHOT (Phase 2 PR-B).
//
// At lock, finalizeVendor freezes the booked service's SCHEDULE TEMPLATE into a
// CONCRETE plan against the booking's real total + dates. These pure helpers do
// the resolution (no I/O) so the action stays thin + the math is testable.
// ===========================================================================

/** One frozen installment stored in event_vendor_payment_plan.instances_json. */
export type PlanInstance = {
  seq: number;
  label: string;
  /**
   * Resolved peso amount, or null when it can't be computed yet (a percent
   * installment with no booking total). When null we retain percent_bps +
   * amount_kind below so a later read can resolve it once the total exists.
   */
  amount_php: number | null;
  /**
   * Resolved ISO date (YYYY-MM-DD), or null when the anchor can't resolve yet
   * (e.g. before_event with no/tentative event_date, or no anchor at all).
   */
  due_date: string | null;
  /** Retained from the template so a null amount can resolve later. */
  amount_kind: AmountKind;
  percent_bps: number | null;
  /** The rule of a payment whose day waits for the event's day, beside its empty `due_date` (lib/payment-day-waits.ts). */
  due_anchor?: 'before_event';
  due_offset_days?: number;
};

/** Add `days` to an ISO date (YYYY-MM-DD) in UTC; returns ISO date. */
export function shiftIsoDate(isoDate: string, days: number): string | null {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Resolve a service's schedule template rows into a concrete per-booking plan.
 *
 *   amount: percent → totalCostPhp * percent_bps / 10000 (rounded to the
 *           CENTAVO, never to the peso — see `pctOfTotalPhp` below);
 *           fixed   → amount_centavos / 100.
 *           If totalCostPhp is null, percent rows snapshot amount_php:null and
 *           retain percent_bps/amount_kind so they resolve later. Fixed rows
 *           always resolve (the figure is absolute).
 *   due_date: on_lock      → lockDateIso + due_offset_days
 *             before_event  → eventDateIso - due_offset_days
 *             (no anchor / no eventDateIso when before_event) → null.
 *   A before_event row without a date keeps its rule, so the date can be written once the day is chosen.
 *
 * Pure + total — never throws on missing inputs (lock must not crash).
 */
export function computePlanInstances(opts: {
  scheduleRows: PaymentScheduleItemRow[];
  totalCostPhp: number | null;
  /** ISO date the booking locked (YYYY-MM-DD) — anchors on_lock installments. */
  lockDateIso: string;
  /** The day the hosts CHOSE (`knownEventDay`, YYYY-MM-DD) or null — anchors before_event installments. */
  eventDateIso: string | null;
}): PlanInstance[] {
  const { scheduleRows, totalCostPhp, lockDateIso, eventDateIso } = opts;
  return [...scheduleRows]
    .sort((a, b) => a.seq - b.seq)
    .map((row): PlanInstance => {
      // amount
      let amountPhp: number | null = null;
      if (row.amount_kind === 'fixed' && row.amount_centavos != null) {
        amountPhp = centavosToPhp(row.amount_centavos);
      } else if (row.amount_kind === 'percent' && row.percent_bps != null) {
        amountPhp = totalCostPhp != null ? pctOfTotalPhp(totalCostPhp, row.percent_bps) : null;
      }

      // due date
      let dueDate: string | null = null;
      const offset = row.due_offset_days ?? 0;
      if (row.due_anchor === 'on_lock') {
        dueDate = shiftIsoDate(lockDateIso, offset);
      } else if (row.due_anchor === 'before_event' && eventDateIso) {
        dueDate = shiftIsoDate(eventDateIso, -offset);
      }

      return {
        seq: row.seq,
        label: row.label,
        amount_php: amountPhp,
        due_date: dueDate,
        amount_kind: row.amount_kind,
        percent_bps: row.percent_bps,
        ...(dueDate === null && row.due_anchor === 'before_event' ? { due_anchor: 'before_event' as const, due_offset_days: offset } : {}),
      };
    });
}

/**
 * The fallback 50/50 payment schedule.
 *
 * Used when a marketplace vendor locks a booking that carries a total but has
 * NO vendor_service_payment_schedules rows — the couple would otherwise get an
 * empty plan / silent "pay the vendor directly". Instead they see an ESTIMATED
 * downpayment (50%, due on lock) + balance (50%, due 14 days before the event)
 * they can confirm with the vendor; the plan is flagged is_default_seeded so
 * the UI can label it as an estimate. A vendor who later sets a real schedule
 * overrides this on the next lock.
 *
 * Pure — returns in-memory template rows in the PaymentScheduleItemRow shape
 * (never persisted to the vendor's own table); only the fields computePlanInstances
 * reads are meaningful, the rest are inert placeholders.
 */
export function defaultPaymentScheduleRows(): PaymentScheduleItemRow[] {
  const base = {
    schedule_item_id: '',
    vendor_service_id: '',
    vendor_profile_id: '',
    amount_centavos: null,
    created_at: '',
    updated_at: '',
    cancellation_terms: null,
    downpayment_non_refundable: false,
    refund_window_days: null,
    no_show_forfeit: false,
  };
  return [
    {
      ...base,
      seq: 0,
      label: 'First payment (estimated)',
      amount_kind: 'percent',
      percent_bps: 5000,
      due_anchor: 'on_lock',
      due_offset_days: 0,
    },
    {
      ...base,
      seq: 1,
      label: 'Balance (estimated)',
      amount_kind: 'percent',
      percent_bps: 5000,
      due_anchor: 'before_event',
      due_offset_days: 14,
    },
  ];
}

// ===========================================================================
// Per-installment PROGRESS STEPPER (Phase 2 PR-D).
//
// The frozen plan (instances_json) describes WHAT is owed; the couple's logged
// payments (event_vendor_payments, joined by schedule_instance_seq) describe
// WHAT has moved. These pure helpers fold the two into a per-installment state
// the couple + vendor steppers render. No I/O — the server fetchers below shape
// the inputs.
//
//   • 'due'     — the payments logged do not cover this installment yet.
//   • 'pending' — a payment is logged but the vendor hasn't confirmed it.
//   • 'paid'    — a payment for this seq is vendor-confirmed.
// Plus the plan-level `cleared_at` = the whole booking is settled.
// ===========================================================================

/** One installment's settlement state for the stepper. */
export type InstallmentState = 'due' | 'pending' | 'paid';

/** A plan installment enriched with its current settlement state. */
export type StepperInstallment = PlanInstance & {
  state: InstallmentState;
  /** What of it the supplier has confirmed (PHP). Absent on hand-made steps: `stepReceivedPhp` reads the state. */
  received_php?: number;
  /** What of it is logged and waiting on the supplier (PHP). */
  pending_php?: number;
  /** The plan is Setnayan's own 50/50 split (`is_default_seeded`): nobody agreed to this amount or this day. */
  estimated?: boolean;
  /** Was an estimate until the shop asked for it (`lib/asked-estimates.ts`): a real payment, due on the day asked for. */
  asked?: true;
  /**
   * It was paid and is open again only because the shop gave the money back: when that was. Its old day is gone, it is
   * neither due nor late, and it reads "To agree" until the shop asks for it (`lib/asked-estimates.ts`).
   */
  to_agree_since?: string;
};

/** The words of a payment that is open again because the money went back: on both sides, in place of a day. */
export const TO_AGREE = 'To agree';

/** The steps of a plan nobody agreed to say so, each of them; any other plan's steps are handed back as they are. */
export function markEstimated(steps: StepperInstallment[], isDefaultSeeded: boolean | null | undefined): StepperInstallment[] {
  return isDefaultSeeded ? steps.map((s) => ({ ...s, estimated: true })) : steps;
}

/** What of this step is confirmed, in pesos. */
export function stepReceivedPhp(s: Pick<StepperInstallment, 'state' | 'amount_php' | 'received_php'>): number {
  return s.received_php ?? (s.state === 'paid' ? Number(s.amount_php) || 0 : 0);
}

/** "First payment (estimated)" → "First payment", where the word Estimated stands beside it already. */
export const plainStepLabel = (label: string): string => label.replace(/ \(estimated\)$/, '');

/** What the shop may ask for when nobody agreed to a plan: each payment still open, with what is left of it. */
export function estimatedAsks(steps: readonly StepperInstallment[]): { seq: number; label: string; amountPhp: number }[] {
  return steps
    .filter((s) => s.estimated && s.state === 'due')
    .map((s) => ({ seq: s.seq, label: plainStepLabel(s.label), amountPhp: stepOpenPhp(s) }))
    .filter((s) => s.amountPhp > 0);
}

/** What of this step nobody has paid or logged yet, in pesos. */
export function stepOpenPhp(s: Pick<StepperInstallment, 'state' | 'amount_php' | 'received_php' | 'pending_php'>): number {
  const open = (Number(s.amount_php) || 0) - stepReceivedPhp(s) - (s.pending_php ?? 0);
  // A step waiting on a confirm is fully logged: what waits is what is left of it.
  return open > 0 ? Math.round(open * 100) / 100 : s.pending_php || Number(s.amount_php) || 0;
}

/**
 * The payment shape the stepper needs: which installment it names (seq), how much it was, and whether the vendor has
 * confirmed it.
 */
export type PaymentSeqState = {
  schedule_instance_seq: number | null;
  vendor_confirmed: boolean;
  /**
   * H4 — the supplier said this payment never reached them. A refused payment
   * does not make its installment 'pending': the supplier is not "awaiting" it,
   * they have answered it. The installment reads 'due' until Setnayan rules —
   * `payment_stands` confirms the row, which makes it 'paid'. Absent = false.
   */
  refused?: boolean;
  /** How much it was. Absent (a hand-made row) = the whole of the instalment it names. */
  amount_php?: number | string | null;
  /** When it was logged: a payment answers the asks sent before it (`lib/asked-estimates.ts`). */
  logged_at?: string;
  /** What the shop gave back of it (`lib/refunds-taken-off.ts`): it pays down only the rest. */
  given_back_php?: number;
  /** What the shop held of it before a refund (`lib/refunds-taken-off.ts`). On a booking with a refund every payment has it. */
  before_refund?: { php: number; at: string };
};

const planCentavos = (php: number | string | null | undefined): number | null => {
  if (php === null || php === undefined || php === '') return null;
  const n = Number(php);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

/**
 * 💰 HOW FAR THE PAYMENTS REACH DOWN A PLAN — the one fold (walk, 24 Dec 2026).
 *
 * On a booking made from an accepted quote neither the first payment nor a later one is logged against an instalment
 * (`schedule_instance_seq` is null), and this fold used to skip such a row: the shop confirmed ₱7,000 and its own Book &
 * Budget went on reading Paid ₱0 · To collect ₱35,000 · Next ₱7,000, with "Ask for ₱7,000" beside it, while the couple's
 * budget read ₱7,000 paid. So a payment that names no instalment pays them down in the order they are paid, the way the
 * couple's own "Amount to pay" already counts (`moneyStep`); and an instalment part-paid is not paid, its form says "the
 * rest stays due".
 *
 *   · 'paid'    — confirmed payments cover it;
 *   · 'pending' — confirmed and logged payments together cover it;
 *   · 'due'     — anything less. A refused payment covers nothing.
 * An instalment with no amount yet is settled only by a payment that names it, and nothing unnamed reaches past it.
 *
 * 👯 `public.settle_plan_installments` is this fold in SQL (the payday timeline and the clear gate read it). Change both.
 * 🔒 tests/db/payday-pays-the-plan-down-by-the-money.db.test.ts holds them equal.
 */
export function settleInstallments<T extends Pick<PlanInstance, 'seq' | 'label' | 'due_date' | 'amount_php'>>(
  instances: readonly T[],
  payments: readonly PaymentSeqState[],
): Map<number, { state: InstallmentState; receivedPhp: number; pendingPhp: number; confirmedBySeq: boolean }> {
  type Named = { confirmed: number; pending: number; anyConfirmed: boolean; anyPending: boolean; whole: 'paid' | 'pending' | null };
  const named = new Map<number, Named>();
  const known = new Set(instances.map((i) => i.seq));
  let confirmedPool = 0;
  let pendingPool = 0;
  for (const p of payments) {
    if (p.refused && !p.vendor_confirmed) continue;
    const whole = planCentavos(p.amount_php);
    const c = whole === null ? null : whole - (planCentavos(p.given_back_php) ?? 0);
    const seq = p.schedule_instance_seq;
    if (seq === null || seq === undefined || !known.has(seq)) {
      if (p.vendor_confirmed) confirmedPool += c ?? 0;
      else pendingPool += c ?? 0;
      continue;
    }
    const n = named.get(seq) ?? { confirmed: 0, pending: 0, anyConfirmed: false, anyPending: false, whole: null };
    if (p.vendor_confirmed) {
      n.anyConfirmed = true;
      if (c === null) n.whole = 'paid';
      else n.confirmed += c;
    } else {
      n.anyPending = true;
      if (c === null) n.whole ??= 'pending';
      else n.pending += c;
    }
    named.set(seq, n);
  }

  const out = new Map<number, { state: InstallmentState; receivedPhp: number; pendingPhp: number; confirmedBySeq: boolean }>();
  for (const inst of orderPlanSteps([...instances])) {
    const n = named.get(inst.seq);
    const need = planCentavos(inst.amount_php);
    const confirmedBySeq = n?.anyConfirmed ?? false;
    if (need === null || need <= 0) {
      out.set(inst.seq, { state: n?.anyConfirmed ? 'paid' : n?.anyPending ? 'pending' : 'due', receivedPhp: 0, pendingPhp: 0, confirmedBySeq });
      if (need === null) confirmedPool = pendingPool = 0;
      continue;
    }
    // More than it needed carries on to the next one.
    confirmedPool += Math.max(0, (n?.confirmed ?? 0) - need);
    let got = n?.whole === 'paid' ? need : Math.min(need, n?.confirmed ?? 0);
    const more = Math.min(confirmedPool, need - got);
    got += more;
    confirmedPool -= more;
    const left = need - got;
    pendingPool += Math.max(0, (n?.pending ?? 0) - left);
    let waits = n?.whole === 'pending' ? left : Math.min(left, n?.pending ?? 0);
    const moreWaits = Math.min(pendingPool, left - waits);
    waits += moreWaits;
    pendingPool -= moreWaits;
    out.set(inst.seq, {
      state: got >= need ? 'paid' : got + waits >= need ? 'pending' : 'due',
      receivedPhp: got / 100,
      pendingPhp: waits / 100,
      confirmedBySeq,
    });
  }
  return out;
}

/**
 * The payments of the plan that are open again only because money went back, each with when it did: the fold covered them
 * just before the refund and does not today. One that was never paid is not among them and keeps its own day.
 */
export function reopenedInstallments<T extends Pick<PlanInstance, 'seq' | 'label' | 'due_date' | 'amount_php'>>(
  instances: readonly T[],
  payments: readonly PaymentSeqState[],
  settled = settleInstallments(instances, payments),
): Map<number, string> {
  const at = payments.find((p) => p.before_refund)?.before_refund?.at;
  if (!at) return new Map();
  const then = settleInstallments(
    instances,
    payments.filter((p) => p.vendor_confirmed).map((p) => (p.before_refund ? { ...p, amount_php: p.before_refund.php, given_back_php: 0 } : p)),
  );
  return new Map(instances.filter((i) => then.get(i.seq)!.state === 'paid' && settled.get(i.seq)!.state === 'due').map((i) => [i.seq, at]));
}

/** Fold a plan + its payments into per-installment states (`settleInstallments`), in seq order. Pure + total. */
export function computeStepper(
  instances: PlanInstance[],
  payments: PaymentSeqState[],
): StepperInstallment[] {
  const settled = settleInstallments(instances, payments);
  const reopened = reopenedInstallments(instances, payments, settled);
  return [...instances]
    .sort((a, b) => a.seq - b.seq)
    .map((inst): StepperInstallment => {
      const s = settled.get(inst.seq)!;
      const since = reopened.get(inst.seq);
      // Its day went with the money: no date, and no rule that would make one again.
      const noDay = since ? { due_date: null, due_anchor: undefined, authored: undefined, to_agree_since: since } : {};
      return { ...inst, state: s.state, received_php: s.receivedPhp, pending_php: s.pendingPhp, ...noDay } as StepperInstallment;
    });
}

/**
 * The confirmed payments that name no instalment yet and the paid instalment each can be given, in the order they are
 * paid. "Mark payment cleared" writes them first (`clearVendorPaymentPlan`): every first payment made on an accepted
 * quote before 24 Dec 2026 went unnamed. Neither the clear gate (migration 20271394938812) nor
 * the re-split after a price change (20271395100597) needs the name any more; it only says what the payment was for.
 */
export function paymentsToName(instances: readonly PlanInstance[], payments: readonly PaymentSeqState[]): Array<{ index: number; seq: number }> {
  const settled = settleInstallments(instances, payments);
  const known = new Set(instances.map((i) => i.seq));
  const free = payments.flatMap((p, index) => (p.vendor_confirmed && (p.schedule_instance_seq == null || !known.has(p.schedule_instance_seq)) ? [index] : []));
  return orderPlanSteps([...instances])
    .filter((i) => settled.get(i.seq)!.state === 'paid' && !settled.get(i.seq)!.confirmedBySeq)
    .flatMap((i, k) => (free[k] === undefined ? [] : [{ index: free[k]!, seq: i.seq }]));
}

/**
 * The instalment a payment being logged now would finish, so its row can name it (`schedule_instance_seq`): the
 * ledger then says which instalment it was for. The re-split after a price change no longer needs the name (migration
 * 20271395100597). Null when it finishes none (part of one), or when any amount is unknown. The first one it finishes is
 * named when it covers several.
 */
export function installmentAPaymentFinishes(
  instances: readonly PlanInstance[],
  logged: readonly PaymentSeqState[],
  amountPhp: number,
): number | null {
  const before = settleInstallments(instances, logged);
  const after = settleInstallments(instances, [...logged, { schedule_instance_seq: null, vendor_confirmed: false, amount_php: amountPhp }]);
  const finished = orderPlanSteps([...instances]).filter((i) => before.get(i.seq)!.state === 'due' && after.get(i.seq)!.state === 'pending');
  return finished[0]?.seq ?? null;
}

/**
 * A glance-level money roll-up for one booking's installment plan — the
 * vendor-side mirror of the couple's BudgetLiveSummary, but derived purely from
 * the stepper steps already loaded (no extra query, no couple-RLS access). Used
 * to crown the per-booking plan card on the vendor thread with "received of
 * total · %" + the next installment owed.
 */
export type PlanRollup = {
  /** Σ of every installment's resolved amount (PHP). Null amounts count as 0. */
  total: number;
  /** Σ of what the vendor has confirmed (a part-paid installment counts its part). */
  received: number;
  /** Σ of what is logged and not yet confirmed. */
  pending: number;
  /** Whole-number percent received (0–100); 0 when total is 0. */
  percentReceived: number;
  /** Earliest not-yet-paid installment (due or pending), or null if all paid. */
  next: { label: string; amountPhp: number; dueDate: string | null; estimated?: true; toAgree?: true } | null;
};

/**
 * Collapse a booking's stepper into its PlanRollup. Pure. `next` is the
 * earliest non-paid installment by due_date (dated first, then by seq), so the
 * vendor sees what's owed next at a glance. Amounts that haven't resolved yet
 * (percent installments before the total exists) count as 0 toward the totals.
 */
/**
 * 📅 ARE THIS PLAN'S DATES IN PAY ORDER? (CHAT-10, W1 walk 16 Nov 2026)
 *
 * Measured live: a plan whose Final balance (seq 1) was due Nov 2 and whose First payment (seq 0) was due Nov 15 — the
 * balance due before the deposit, and before the booking itself. Sorting that plan by date put the balance first and
 * named it "Next", which is how the screen came to read "Next: Final balance" with the first payment still unpaid.
 * The plan's ORDER (seq) is what the couple pays in (DECISION_LOG 2026-11-04: book on accept, a middle payment, the
 * balance last; 2026-11-09: the last row is the auto Final balance). So the dates are what is wrong, and the screen
 * must SAY so rather than re-order the plan to fit them. Returns the first pair out of order, or null when every
 * dated row falls on or after the dated rows before it.
 */
export function planDatesOutOfOrder(
  steps: Pick<StepperInstallment, 'seq' | 'label' | 'due_date'>[],
): { earlier: string; later: string; laterDue: string; earlierDue: string } | null {
  const dated = steps.filter((s) => s.due_date).sort((a, b) => a.seq - b.seq);
  for (let i = 0; i < dated.length; i += 1) {
    for (let j = i + 1; j < dated.length; j += 1) {
      if (dated[j]!.due_date! < dated[i]!.due_date!) {
        return { earlier: dated[i]!.label, earlierDue: dated[i]!.due_date!, later: dated[j]!.label, laterDue: dated[j]!.due_date! };
      }
    }
  }
  return null;
}

/**
 * The plan in the order it is paid: by due date — which, for a plan whose dates are in pay order, IS the seq order —
 * and by seq when the dates disagree with it (`planDatesOutOfOrder`), so a wrong date never re-orders the plan.
 */
export function orderPlanSteps<T extends Pick<StepperInstallment, 'seq' | 'label' | 'due_date'>>(steps: T[]): T[] {
  if (planDatesOutOfOrder(steps)) return [...steps].sort((a, b) => a.seq - b.seq);
  return [...steps].sort((a, b) => {
    if (a.due_date && b.due_date && a.due_date !== b.due_date) return a.due_date.localeCompare(b.due_date);
    return a.seq - b.seq;
  });
}

export function computePlanRollup(steps: StepperInstallment[]): PlanRollup {
  let total = 0;
  let received = 0;
  let pending = 0;
  for (const s of steps) {
    const amt = Number(s.amount_php) || 0;
    total += amt;
    received += stepReceivedPhp(s);
    pending += s.pending_php ?? (s.state === 'pending' ? amt : 0);
  }
  const percentReceived =
    total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;

  // The next payment is the first unpaid one IN PAY ORDER (`orderPlanSteps`) — never a later row whose date was
  // entered earlier than the row before it (CHAT-10).
  const open = orderPlanSteps(steps).filter((s) => s.state !== 'paid');
  const n = open[0];
  const next = n
    ? { label: n.label, amountPhp: stepOpenPhp(n), dueDate: n.due_date ?? null, ...(n.estimated ? { estimated: true as const } : {}), ...(n.to_agree_since ? { toAgree: true as const } : {}) }
    : null;

  return { total, received, pending, percentReceived, next };
}

/**
 * Whether the vendor may mark the whole plan cleared: every installment must be
 * 'paid' (vendor-confirmed). An empty plan (no formal schedule) is vacuously
 * clearable at the vendor's discretion — mirrors the DB guard's gate exactly.
 */
export function canClearPlan(steps: StepperInstallment[]): boolean {
  if (steps.length === 0) return true;
  return steps.every((s) => s.state === 'paid');
}

/** The full per-booking plan progress: installments + states + cleared flag. */
export type PlanProgress = {
  /** null = no frozen plan (not locked / pre-PR-B). */
  steps: StepperInstallment[] | null;
  /** Set when the whole plan has been marked cleared by the vendor. */
  clearedAt: string | null;
  /**
   * True when the plan is the 50/50 ESTIMATED fallback (the vendor set no
   * schedule) — the couple-facing UI labels it "estimated, confirm with your
   * vendor". Optional/undefined on reads that don't select it.
   */
  isDefaultSeeded?: boolean;
  /**
   * False when the plan or its payments could not be read (the couple-side fetch sets it). Absent on reads that do
   * not measure it. A caller that names an amount as DUE must not do so on `false`.
   */
  readComplete?: boolean;
  /** The payments (`seq`) whose due date stayed while the event's date moved (`lib/plan-date-moved.ts`). */
  stayedSeqs?: readonly number[];
};

/** Map a stored row to the human-unit draft shape the editor renders. */
export function rowToDraft(row: PaymentScheduleItemRow): ScheduleItemDraft {
  return {
    seq: row.seq,
    label: row.label,
    amount_kind: row.amount_kind,
    percent: row.percent_bps != null ? bpsToPct(row.percent_bps) : null,
    amount_php: row.amount_centavos != null ? centavosToPhp(row.amount_centavos) : null,
    due_anchor: row.due_anchor,
    due_offset_days: row.due_offset_days,
    cancellation_terms: row.cancellation_terms ?? null,
    downpayment_non_refundable: Boolean(row.downpayment_non_refundable),
    refund_window_days: row.refund_window_days ?? null,
    no_show_forfeit: Boolean(row.no_show_forfeit),
  };
}

/** Map a stored row to the couple-facing display shape. */
export function rowToCoupleFacing(row: PaymentScheduleItemRow): CoupleFacingScheduleItem {
  return {
    schedule_item_id: row.schedule_item_id,
    seq: row.seq,
    label: row.label,
    amount_kind: row.amount_kind,
    percent: row.percent_bps != null ? bpsToPct(row.percent_bps) : null,
    amount_php: row.amount_centavos != null ? centavosToPhp(row.amount_centavos) : null,
    due_anchor: row.due_anchor,
    due_offset_days: row.due_offset_days,
  };
}

/**
 * A vendor's own schedule for a service (all installments, seq-ordered). Call
 * with the vendor's RLS client — owner RLS scopes it to their own services.
 */
export async function fetchOwnSchedule(
  client: SupabaseClient,
  vendorServiceId: string,
): Promise<PaymentScheduleItemRow[]> {
  const { data, error } = await client
    .from('vendor_service_payment_schedules')
    .select('*')
    .eq('vendor_service_id', vendorServiceId)
    .order('seq', { ascending: true });
  if (error) {
    console.error('[supabase-error] vendor-service-payment-schedules: one service', error, { vendorServiceId });
    return [];
  }
  if (!data) return [];
  return data as PaymentScheduleItemRow[];
}

/**
 * Every schedule row for a set of the vendor's own services, grouped by
 * vendor_service_id (seq-ordered within each). One round-trip for the whole
 * service list on the vendor editor page.
 */
export async function fetchOwnSchedulesByService(
  client: SupabaseClient,
  vendorServiceIds: string[],
): Promise<Map<string, PaymentScheduleItemRow[]>> {
  const out = new Map<string, PaymentScheduleItemRow[]>();
  if (vendorServiceIds.length === 0) return out;
  const { data, error } = await client
    .from('vendor_service_payment_schedules')
    .select('*')
    .in('vendor_service_id', vendorServiceIds)
    .order('seq', { ascending: true });
  if (error) {
    console.error('[supabase-error] vendor-service-payment-schedules: by service', error);
    return out;
  }
  if (!data) return out;
  for (const row of data as PaymentScheduleItemRow[]) {
    const list = out.get(row.vendor_service_id) ?? [];
    list.push(row);
    out.set(row.vendor_service_id, list);
  }
  return out;
}
