import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { knownEventDay } from '@/lib/event-date-words';
import { waitingDueWords } from '@/lib/payment-day-waits';

/**
 * Fills the payment dates of an event whose day is chosen. The save of the day does this itself; the server asks again
 * after freezing a plan, and when a payment page finds a date still empty. The rule and the arithmetic are the
 * database's. True when it ran; a refused call is logged and the page says the rule instead of a date.
 */
export async function fillPaymentDatesFromTheDay(admin: SupabaseClient, eventId: string): Promise<boolean> {
  const { error } = await admin.rpc('fill_payment_dates_from_the_day', { p_event_id: eventId });
  if (error) console.error('[fillPaymentDatesFromTheDay]', error.message, { event_id: eventId });
  return !error;
}

/** Is a date of this plan empty though the event's day is chosen? */
export function dayIsChosenAndADateWaits(
  event: { event_date?: string | null; event_date_precision?: string | null } | null | undefined,
  steps: readonly object[] | null | undefined,
): boolean {
  return knownEventDay(event?.event_date, event?.event_date_precision) !== null && (steps ?? []).some((s) => waitingDueWords(s) !== null);
}
