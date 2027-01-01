import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';
import {
  computeStepper, markEstimated,
  type PaymentSeqState,
  type PlanInstance,
  type PlanProgress,
} from './vendor-service-payment-schedules';
import { bookingsToReadAsksOf, readAsks, withAsks } from './asked-estimates';
import { PLAN_PAYMENT_COLUMNS, planPaymentOf, type PlanPaymentRow } from './plan-payments';
import { refundsTakenOff } from './refunds-taken-off-read';
import { countedOnMainLine, mainLinesOf, PACKAGE_LINE_FACTS, type PackageLineFacts } from './package-money';

/**
 * EVERY BOOKED SUPPLIER'S PAYMENT PLAN, IN TWO READS — for the Booked body's
 * "Next: first payment · ₱528,000 · by Oct 5".
 *
 * The same fold `fetchPlanProgressForCouple`
 * (`lib/vendor-service-payment-schedules.server.ts`) makes for ONE booking on
 * the supplier's workspace — the plan frozen at booking
 * (`event_vendor_payment_plan`) with the couple's logged payments folded in by
 * `computeStepper` — made once for the whole event, so a page with twelve
 * booked suppliers asks twice, not twenty-four times.
 *
 * Couple-scoped by RLS: both tables are gated to the event's members.
 *
 * 🛑 `null` = A READ WAS REFUSED. Not "no plans": a caller that turned it into
 * an empty map would tell a couple with a payment due on Friday that nothing
 * is. A supplier simply absent from the map has no frozen plan.
 */
export async function readBookedPlans(
  supabase: SupabaseClient,
  eventId: string,
  vendorIds: readonly string[],
): Promise<Map<string, PlanProgress> | null> {
  const out = new Map<string, PlanProgress>();
  if (vendorIds.length === 0) return out;
  const ids = [...new Set(vendorIds)];
  const [plans, pays, bookings] = await Promise.all([
    supabase
      .from('event_vendor_payment_plan')
      .select('event_vendor_id, instances_json, cleared_at, is_default_seeded')
      .eq('event_id', eventId)
      .in('event_vendor_id', ids),
    supabase
      .from('event_vendor_payments')
      .select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}, created_at`)
      .eq('event_id', eventId)
      .in('vendor_id', ids),
    supabase.from('event_vendors').select(`vendor_id, deposit_declined_at, ${PACKAGE_LINE_FACTS}`).eq('event_id', eventId).in('vendor_id', ids),
  ]);
  if (plans.error || pays.error || bookings.error) {
    logQueryError('readBookedPlans', plans.error ?? pays.error ?? bookings.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const paid = await refundsTakenOff((pays.data ?? []) as unknown as Array<PlanPaymentRow & { vendor_id: string }>);
  if (paid === null) return null; // logged by its reader
  const paymentsByVendor = new Map<string, PaymentSeqState[]>();
  const guessed = ((plans.data ?? []) as Array<{ event_vendor_id: string; is_default_seeded: boolean | null }>).filter((p) => p.is_default_seeded).map((p) => p.event_vendor_id);
  const rows = (bookings.data ?? []) as unknown as Array<PackageLineFacts & { deposit_declined_at: string | null }>;
  const declinedBy = new Map(rows.map((b) => [b.vendor_id, b.deposit_declined_at]));
  const counted = countedOnMainLine(paid, mainLinesOf(rows), declinedBy);
  const asksBy = await readAsks(supabase, bookingsToReadAsksOf(guessed, counted));
  for (const p of counted) {
    const mine = paymentsByVendor.get(p.vendor_id) ?? [];
    mine.push(planPaymentOf(p, declinedBy.get(p.vendor_id)));
    paymentsByVendor.set(p.vendor_id, mine);
  }
  for (const row of (plans.data ?? []) as Array<{
    event_vendor_id: string;
    instances_json: unknown;
    cleared_at: string | null;
    is_default_seeded: boolean | null;
  }>) {
    const instances: PlanInstance[] = Array.isArray(row.instances_json) ? (row.instances_json as PlanInstance[]) : [];
    out.set(row.event_vendor_id, {
      steps: withAsks(markEstimated(computeStepper(instances, paymentsByVendor.get(row.event_vendor_id) ?? []), row.is_default_seeded), asksBy.get(row.event_vendor_id) ?? [], paymentsByVendor.get(row.event_vendor_id) ?? []),
      clearedAt: row.cleared_at ?? null,
      isDefaultSeeded: row.is_default_seeded ?? false,
    });
  }
  return out;
}
