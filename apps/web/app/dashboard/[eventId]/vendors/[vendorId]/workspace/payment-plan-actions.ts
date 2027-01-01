'use server';

// ============================================================================
// /dashboard/[eventId]/vendors/[vendorId]/workspace/payment-plan-actions.ts
//
// THE COUPLE'S OWN INSTALMENT PLAN for a supplier they added themselves — and
// the ONLY thing about a self-added supplier that touches the event's money.
//
// ── Why this is its own file ──────────────────────────────────────────────
// It lived in `actions.ts` for about an hour, beside
// `saveSelfAddedServiceCard`, and `the-payment-note-is-inert.test.ts` failed —
// correctly. That guard asserts no file which writes a real money table also
// reads a payment NOTE, and one file doing both is indistinguishable, to a
// file-level check, from a file that pipes one into the other.
//
// 🔑 THE GUARD WAS RIGHT AND THE STRUCTURE WAS WRONG. The two really are
// different things: the payment METHOD is a GCash number the couple wrote
// down (inert, no due date, moves nothing) and the payment PLAN is what they
// are tracked against. Splitting them restores the guard's meaning instead of
// widening it to tolerate the mixture — and the split is better structure on
// its own terms, because the two have different blast radii.
//
// Nothing in THIS file may ever read `payment_method_note`. That is the
// property the guard checks, and now it can.
// ============================================================================

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { agreedTotalNow, fetchChangeLinesByVendor } from '@/lib/agreed-total-and-its-changes';
import {
  PLAN_PRESENT_FIELD,
  buildCouplePaymentPlan,
  couplePlanUpsert,
  onLockAnchorIso,
  planSaveStep,
  type CouplePlanRowInput,
} from '@/lib/self-added-payment-plan';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { knownEventDay } from '@/lib/event-date-words';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { readOneBookingMoney } from '@/lib/event-vendor-money';
import { KEEPS_MOVING, PLAN_EDITED_FIELD, PLAN_HAS_NEW_MONEY, PLAN_START_FIELD, planLineAnOldSheetWouldChange, readPlanStart, type PlanLine } from '@/lib/record-save';
import { PLAN_PAYMENT_COLUMNS, planMoney, planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { sameValue } from '@/lib/merge-from-base';

// ============================================================================
// saveSelfAddedPaymentPlan (2026-09-20)
//
// Owner: "Payment Plan Must set date for until the payment is fully paid.
// just like on our quote maker."
//
// Writes the couple's own instalments for a supplier THEY added into
// `event_vendor_payment_plan` — the same table `finalizeVendor` freezes a
// marketplace booking's plan into, and the one the Payments surface already
// reads (`paymentScheduleSource` returns 'plan' as soon as it has steps). So
// the plan renders through machinery that already exists; nothing new draws it.
//
// ⚖ THIS IS THE ONE PIECE OF THE MANUAL SUPPLIER THAT IS *NOT* INERT, AND THAT
// IS DELIBERATE. The payment METHOD stays a note (a GCash number moves no
// money). A plan with due dates is the event's real money by construction —
// "until fully paid" is unobservable unless something counts it.
//
// ── The four things that could go wrong, and where each is stopped ───────
//  1. A plan that does not add up → `buildCouplePaymentPlan` refuses it and
//     names both figures. A short plan would let the couple pay the last
//     instalment and read the booking as settled while part of it was never
//     scheduled.
//  2. A stale price → the total comes from `agreedTotalNow`, never the raw
//     `total_cost_php`, for the same reason the supplier's seed does.
//  3. A marketplace supplier → refused outright. Their plan is theirs, frozen
//     from their own schedule at lock; a couple must not overwrite it.
//  4. An older sheet → the plan is written only over the plan the caller worked its save out from, and a payment with
//     money on it is never changed by a sheet that did not know of it (`lib/record-save.ts`, 31 Dec 2026).
//
// Answers `apart` when the plan was saved and its payments no longer add up to a price that moved on another screen.
// ============================================================================
export async function saveSelfAddedPaymentPlan(formData: FormData): Promise<{ apart: string | null }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const vendorId = formData.get('vendor_id');
  if (
    typeof eventId !== 'string' ||
    eventId.length === 0 ||
    typeof vendorId !== 'string' ||
    vendorId.length === 0
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // 🔒 the booking amounts come from event_vendor_money_read (#5936), not the row select.
  const { data: bookingRow, error: bookingErr } = await supabase
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  const booking = bookingRow
    ? { ...bookingRow, ...(await readOneBookingMoney(supabase, eventId, vendorId)) }
    : bookingRow;
  if (bookingErr) throw new Error(bookingErr.message);
  if (!booking) throw new Error('Booking not found');
  const bk = booking as {
    total_cost_php: number | string | null;
    marketplace_vendor_id: string | null;
  };
  if (bk.marketplace_vendor_id) {
    throw new Error(
      'This supplier sets their own payment terms on Setnayan, so this plan is theirs to change.',
    );
  }

  // The agreed total NOW — see reason 2 above.
  const { byVendor, error: linesError } = await fetchChangeLinesByVendor(supabase, eventId);
  if (linesError) {
    throw new Error('Could not read this booking’s price right now — try again.');
  }
  const totalPhp = agreedTotalNow(bk.total_cost_php, byVendor.get(vendorId) ?? []);

  const { data: ev, error: evErr } = await supabase
    .from('events')
    .select('event_date, event_date_precision')
    .eq('event_id', eventId)
    .maybeSingle();
  if (evErr) throw new Error(evErr.message);
  const evDay = ev as { event_date: string | null; event_date_precision: string | null } | null;
  const eventDateIso = knownEventDay(evDay?.event_date, evDay?.event_date_precision);

  // 🔑 WHAT "AFTER LOCK" COUNTS FROM (owner 2026-09-21: "on the date you
  // clicked on lock"). A self-added supplier never handshakes, so the day is
  // the one `finalizeVendor` stamped on this plan when the couple locked. Not
  // locked yet → dates shown as if locked today, and the lock re-dates them.
  // Never `new Date()` once a lock exists: re-saving months later would
  // silently slide every "after lock" date forward. Never the day they were
  // ADDED (the old anchor): a March add locked in June put "7 days after lock"
  // in the past.
  // ⚠ An unreadable anchor is a refusal, not "today" — guessing would re-date
  // a locked plan to the day of the edit.
  const { data: anchorRow, error: anchorErr } = await supabase
    .from('event_vendor_payment_plan')
    .select('plan_id, on_lock_anchor_date, instances_json, replot_history, updated_at')
    .eq('event_id', eventId)
    .eq('event_vendor_id', vendorId)
    .maybeSingle();
  if (anchorErr) {
    throw new Error('Could not read when this booking was confirmed — try again.');
  }
  const stood = anchorRow as { plan_id: string; on_lock_anchor_date: string | null; instances_json: unknown; replot_history: unknown; updated_at: string } | null;
  const lockDateIso = onLockAnchorIso(
    stood?.on_lock_anchor_date,
    manilaTodayIso(),
  );

  const rows: CouplePlanRowInput[] = [];
  const labels = formData.getAll('plan_label');
  for (let i = 0; i < labels.length; i += 1) {
    rows.push({
      label: String(labels[i] ?? ''),
      amount_kind: String(formData.getAll('plan_kind')[i] ?? 'percent') === 'fixed' ? 'fixed' : 'percent',
      value: String(formData.getAll('plan_value')[i] ?? ''),
      due_anchor: (() => {
        const a = String(formData.getAll('plan_anchor')[i] ?? '');
        return a === 'on_lock' || a === 'before_event' ? a : '';
      })(),
      due_offset_days: String(formData.getAll('plan_days')[i] ?? '0'),
      // The row's own instalment number, when the sheet posts one (the record card does) — so a payment logged
      // against an instalment stays on it however the rows around it change.
      seq: (() => {
        const raw = formData.getAll('plan_seq')[i];
        const n = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
        return Number.isInteger(n) ? n : null;
      })(),
    });
  }

  // Every payment removed (or left blank) on a sheet that carried the plan:
  // the couple's plan is NO payments, written as such — not a refusal, and not
  // the old plan silently kept (owner 2026-10-29: "properly update and save").
  // A caller without the editor (`plan_present`) still gets PLAN_EMPTY.
  const step = planSaveStep({
    editorPresent: formData.get(PLAN_PRESENT_FIELD) === '1',
    postedLabels: rows.map((r) => r.label),
    postedValues: rows.map((r) => r.value),
  });
  const over = (total: number | null) => buildCouplePaymentPlan({ rows, totalPhp: total, lockDateIso, eventDateIso, dayWillBeChosen: Boolean(evDay?.event_date) });
  let built = step === 'clear' ? ({ ok: true, instances: [] } as const) : over(totalPhp);
  // The price moved on another screen while this plan was typed against the old one: both stay, and the sheet says the
  // payments no longer add up. No amount is worked out anew here.
  let apart: string | null = null;
  const sheetTotal = Number(formData.get('plan_sheet_total'));
  if (!built.ok && sheetTotal > 0 && sheetTotal !== totalPhp) {
    const typed = over(sheetTotal);
    if (typed.ok) {
      apart = built.message;
      built = typed;
    }
  }
  if (!built.ok) throw new Error(built.message);

  // 🔀 Over what this save was worked out from, or that same plan re-split by the price just saved with it.
  const start = readPlanStart(formData.get(PLAN_START_FIELD));
  const from = readPlanStart(formData.get('plan_over'));
  if (stood) {
    if (!start || !from) throw new Error(KEEPS_MOVING);
    const last = Array.isArray(stood.replot_history) ? (stood.replot_history.at(-1) as { instances?: unknown } | undefined) : undefined;
    if (!sameValue(stood.instances_json, from.stored) && !(last && sameValue(last.instances, from.stored))) throw new Error(KEEPS_MOVING);

    // 🔒 A payment with money on it, over the plan as it stood before this save's own price re-split it.
    const { data: paid, error: paidErr } = await supabase.from('event_vendor_payments').select(PLAN_PAYMENT_COLUMNS).eq('event_id', eventId).eq('vendor_id', vendorId);
    if (paidErr) throw new Error('Could not read the payments right now — try again.');
    const lines = from.stored as Array<PlanLine & { amount_php: number | null }>;
    const money = planMoney(lines, ((paid ?? []) as unknown as PlanPaymentRow[]).map((p) => planPaymentOf(p, null)));
    if (planLineAnOldSheetWouldChange(built.instances, start, { stored: lines, settledSeqs: money.coveredSeqs, heldPhp: money.heldPhp })) {
      // Only the price re-split the rows on the sheet: the database has done that already, with the money it can see.
      if (formData.get(PLAN_EDITED_FIELD) !== '1') return { apart: null };
      throw new Error(PLAN_HAS_NEW_MONEY);
    }
  }

  // One plan per booking — the table's own UNIQUE (event_id, event_vendor_id).
  const plans = supabase.from('event_vendor_payment_plan');
    // `couplePlanUpsert` also writes `is_default_seeded: false` — a plan typed
    // over the lock's 50/50 estimate is the couple's now, and must not be
    // treated (or re-locked away) as an estimate.
  const row = couplePlanUpsert({ eventId, vendorId, instances: built.instances, nowIso: new Date().toISOString() });
  const { data: written, error } = await (stood ? plans.update(row).eq('plan_id', stood.plan_id).eq('updated_at', stood.updated_at) : plans.insert(row)).select('plan_id');
  if (error?.code === '23505') throw new Error(KEEPS_MOVING); // the other host made the first plan in this very moment
  if (error) throw new Error(error.message);
  // A zero-row upsert returns no error; without this an RLS refusal would look
  // exactly like a saved plan.
  if (!written || written.length === 0) {
    throw new Error(stood ? KEEPS_MOVING : 'Could not save the plan — refresh and try again.');
  }

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}/vendors/${vendorId}/workspace`);
  return { apart };
}
