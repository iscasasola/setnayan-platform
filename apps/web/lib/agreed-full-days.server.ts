import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { namedCalendarsEnabled } from '@/lib/schedule-pools';
import { UNBOOKABLE_MAX_CARDS, inBatches } from '@/lib/bench-bookable-days';
import type { RefusedCards } from '@/lib/agreed-full-days';

/** `service_cards_unbookable_on` answers this many days a call. */
const DAYS_A_CALL = 31;

/** The yes's own refusal for these services on these days, as day → services. A refused read → null. */
async function refusedOn(admin: SupabaseClient, cards: string[], days: string[]): Promise<Map<string, Set<string>> | null> {
  const byDay = new Map<string, Set<string>>();
  for (const p_service_ids of inBatches(cards, UNBOOKABLE_MAX_CARDS)) {
    for (const p_dates of inBatches(days, DAYS_A_CALL)) {
      const { data, error } = await admin.rpc('service_cards_unbookable_on', { p_service_ids, p_dates, p_named_calendars: namedCalendarsEnabled() });
      if (error) {
        logQueryError('agreed-full-days: refusals', error, {}, 'graceful_degrade');
        return null;
      }
      for (const r of (data ?? []) as { service_id: string; refused_on: string }[]) byDay.set(r.refused_on, (byDay.get(r.refused_on) ?? new Set<string>()).add(r.service_id));
    }
  }
  return byDay;
}

/**
 * 🔢 The days this shop has agreed to a client on, with the services its yes refuses there (`lib/agreed-full-days.ts`).
 * One narrow read; for a shop with nothing agreed and unpaid ahead that is all it does. Days and services leave, never a
 * client. ADMIN client: the caller has proven the shop is its own, or passes on only a day (Check a date).
 * A refused read → null, and the caller says the day could not be read: never "Free".
 */
export async function readRefusedCards(admin: SupabaseClient, args: { vendorProfileId: string; from: string; to?: string }): Promise<RefusedCards | null> {
  let agreed = admin
    .from('event_vendors')
    .select('vendor_id, events!event_vendors_event_id_fkey!inner(event_date, event_date_precision)')
    .eq('marketplace_vendor_id', args.vendorProfileId)
    // Agreed, first payment not in: with it the booking takes its seat, and the calendars count that themselves.
    .eq('status', 'contracted')
    .is('archived_at', null)
    .eq('events.event_date_precision', 'day')
    .gte('events.event_date', args.from);
  if (args.to) agreed = agreed.lte('events.event_date', args.to);
  const booked = await agreed.order('vendor_id', { ascending: true }).limit(1000);
  if (booked.error) {
    logQueryError('agreed-full-days: agreed', booked.error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return null;
  }
  type Row = { events: { event_date: string } | { event_date: string }[] };
  const days = [...new Set(((booked.data ?? []) as unknown as Row[]).map((r) => (Array.isArray(r.events) ? r.events[0]?.event_date : r.events.event_date)).filter((d): d is string => !!d))];
  if (days.length === 0) return { cards: [], byDay: new Map() };

  const services = await admin
    .from('vendor_services')
    .select('vendor_service_id, category, availability_style')
    .eq('vendor_profile_id', args.vendorProfileId)
    .eq('is_active', true)
    .eq('is_linked_only', false);
  if (services.error) {
    logQueryError('agreed-full-days: services', services.error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return null;
  }
  const cards = ((services.data ?? []) as { vendor_service_id: string; category: string | null; availability_style: string | null }[])
    // An Always available service is never on the calendar, so it keeps no day open there.
    .filter((s) => s.availability_style !== 'none')
    .map((s) => ({ id: s.vendor_service_id, category: s.category }));
  const byDay = await refusedOn(admin, cards.map((c) => c.id), days);
  return byDay && { cards, byDay };
}

/**
 * The services THIS client asked for, on their day: true when the yes refuses every one of them. None asked → false.
 * Asked of the services, not of the whole shop: a full video team leaves the photo team free.
 */
export async function readAskedCardsAreFull(admin: SupabaseClient, args: { vendorProfileId: string; eventId: string; date: string }): Promise<boolean | null> {
  const lines = await admin
    .from('event_vendors')
    .select('service_id')
    .eq('event_id', args.eventId)
    .eq('marketplace_vendor_id', args.vendorProfileId)
    .is('archived_at', null)
    .not('service_id', 'is', null);
  if (lines.error) {
    logQueryError('agreed-full-days: asked', lines.error, { event_id: args.eventId }, 'graceful_degrade');
    return null;
  }
  const cards = [...new Set(((lines.data ?? []) as { service_id: string }[]).map((r) => r.service_id))];
  if (cards.length === 0) return false;
  const byDay = await refusedOn(admin, cards, [args.date]);
  if (!byDay) return null;
  return cards.every((c) => byDay.get(args.date)?.has(c));
}
