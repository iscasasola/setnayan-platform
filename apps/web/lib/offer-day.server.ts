import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { knownEventDay } from '@/lib/event-date-words';
import { offerFromRow, VENDOR_OFFER_SELECT, type VendorOfferRow } from '@/lib/offers';
import { offerNeedsTheDay, theDayAllows } from '@/lib/quote-offer-door';
import type { ProposalLineItem } from '@/lib/vendor-proposals';

const COULD_NOT_CHECK = 'Couldn’t check the offer on this quote just now, so nothing was sent. Please try again.';

/** The offers a quote's lines name: applied as its own line, or already in the card discount. */
const offersNamed = (lines: unknown): string[] => [
  ...new Set((Array.isArray(lines) ? (lines as ProposalLineItem[]) : []).flatMap((l) => [l?.offer_id, l?.from_offer_id]).filter((x): x is string => typeof x === 'string' && x !== '')),
];

/**
 * 📅 AN OFFER THAT DEPENDS ON THE EVENT DAY IS ASKED AGAIN WHEN THE QUOTE IS SENT (owner 2 Jan 2027: it waits until the
 * hosts pick the exact day). The quote maker priced it from the day it read when it opened; the hosts may have moved or
 * opened the day since. An offer the latest sent quote already carries stays: a sent quote keeps its price.
 * Null = send. A read that fails sends nothing. 🔒 lib/a-date-offer-waits-for-the-day.test.ts
 */
export async function offerDayRefusal(
  supabase: SupabaseClient,
  input: { eventId: string | null; vendorProfileId: string; lineItems: readonly ProposalLineItem[]; now?: Date },
  admin: () => SupabaseClient = () => createAdminClient() as unknown as SupabaseClient,
): Promise<string | null> {
  const named = offersNamed(input.lineItems);
  if (named.length === 0) return null;
  const { data: rows, error } = await supabase.from('vendor_offers').select(VENDOR_OFFER_SELECT).eq('vendor_profile_id', input.vendorProfileId).in('public_id', named);
  if (error) {
    logQueryError('offerDayRefusal.offers', error, { event_id: input.eventId }, 'graceful_degrade');
    return COULD_NOT_CHECK;
  }
  const asked = ((rows ?? []) as unknown as VendorOfferRow[]).map(offerFromRow).filter(offerNeedsTheDay);
  if (asked.length === 0) return null;

  const [last, event] = await Promise.all([
    supabase
      .from('vendor_proposals')
      .select('line_items')
      .eq('event_id', input.eventId)
      .eq('vendor_profile_id', input.vendorProfileId)
      .neq('status', 'draft')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin().from('events').select('event_date, event_date_precision').eq('event_id', input.eventId).maybeSingle(),
  ]);
  const unread = last.error ?? event.error;
  if (unread) logQueryError('offerDayRefusal.day', unread, { event_id: input.eventId }, 'graceful_degrade');
  if (unread || !event.data) return COULD_NOT_CHECK;
  const kept = offersNamed((last.data as { line_items?: unknown } | null)?.line_items);
  const e = event.data as { event_date: string | null; event_date_precision: string | null };
  const day = knownEventDay(e.event_date, e.event_date_precision);
  const now = input.now ?? new Date();
  const out = asked.find((o) => !kept.includes(o.id) && !theDayAllows(o, day, now));
  if (!out) return null;
  const name = out.name.trim() || 'Your offer';
  return day
    ? `${name} does not fit the day they have now. Take it off, then send — nothing was sent.`
    : `${name} counts once they pick the exact day. Take it off, then send — nothing was sent.`;
}
