import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { eventDateOptionWords } from '@/lib/event-chat-title';
import { knownEventDate } from '@/lib/event-date-words';
import { regionLabel } from '@/lib/region-source';
import { readInChunks } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * inquiry-customer.server.ts — the customer facts behind a vendor inquiry.
 *
 * ── WHY THIS FILE NO LONGER MASKS (owner ruling 2026-09-08) ─────────────────
 * This module was `inquiry-mask.server.ts`, the server half of
 * anonymization-until-accept (Glass PR-6b · `Vendor_Inquiry_Anonymization_Spec
 * _2026-07-15`). Pre-accept a vendor saw WHAT the job was but never WHO was
 * asking; accepting revealed it. The retired module's own docblock named the
 * consideration outright: "Accepting (the flat 1-token burn, ₱200) reveals
 * everything — identity is what the token buys."
 *
 * 🔑 THE TOKEN BALANCE IS RETIRED (2026-05-11), so nobody buys it any more.
 * Owner, verbatim, 2026-09-08: "we do not need to hide anything, since no more
 * tokens." A supplier now sees the customer on any thread their org owns.
 *
 * The privacy rationale went with it rather than merely being overruled: a
 * `chat_threads` row exists ONLY because the couple chose to contact this
 * supplier. There is no cold-outreach surface here to protect them from — the
 * placeholder was withholding a name from the one supplier they had already
 * written to.
 *
 * ── WHAT STILL GATES THIS ───────────────────────────────────────────────────
 * ⚠ THE READ IS ADMIN-SCOPED AND THEREFORE BYPASSES RLS. A vendor is not an
 * `event_members` row (measured in prod 2026-09-08: an ACCEPTED thread's vendor
 * still had `vendor_is_event_member = 0`), so `public.events` is unreadable to
 * them and no policy will resolve this embed. The gate is the CALLER's, and it
 * is the only gate: every call site must already have proven the calling vendor
 * owns the thread whose `event_id` it passes. Do not widen `events` RLS to
 * vendors instead — that would hand every supplier every couple's event row,
 * which is a far larger grant than the one the owner made.
 */

/** City/area-level label from a region slug — never a venue name or address. */
export function inquiryCityLabel(region: string | null | undefined): string | null {
  return regionLabel(region);
}

/** The customer facts shown on a vendor's inquiry, roster and thread surfaces. */
export type InquiryCustomerFacts = {
  /** The event title, which carries the couple's names ("Cale & Ice"). */
  displayName: string | null;
  /** As far as it is known (`knownEventDate`): "2027-02-14", or "2027-02" while the hosts picked only the month. */
  eventDate: string | null;
  eventType: string | null;
  /** City/area label — resolved here so callers never re-derive it. */
  city: string | null;
  /** No day set yet → the couple's candidate date(s) / window as `eventDateOptionWords` says them. Null otherwise. */
  dateOptions?: string | null;
};

/**
 * What a caller renders when the batched read had nothing for this event — a
 * genuinely missing row, not a withheld one. Exported so every surface says "we
 * know nothing" the same obvious way instead of `?? {}`, which silently
 * satisfied an optional shape.
 */
export const INQUIRY_CUSTOMER_UNKNOWN: InquiryCustomerFacts = {
  displayName: null,
  eventDate: null,
  eventType: null,
  city: null,
};

/**
 * Batched, admin-scoped read of the customer facts for a set of inquiries'
 * events. The caller passes the event ids of its OWN vendor threads — see the
 * gating note in this file's header; the admin client is what makes the read
 * possible at all, and the caller's ownership proof is what makes it legitimate.
 *
 * Best-effort: any error → empty map, and the surface falls back to
 * {@link INQUIRY_CUSTOMER_UNKNOWN} rather than breaking the inbox.
 */
export async function fetchInquiryCustomerFacts(
  admin: SupabaseClient,
  eventIds: string[],
): Promise<Map<string, InquiryCustomerFacts>> {
  const out = new Map<string, InquiryCustomerFacts>();
  const ids = Array.from(new Set(eventIds.filter(Boolean)));
  if (ids.length === 0) return out;
  try {
    // Chunked (`IN_LIST_CHUNK`): one `in.()` of every event id is a URL, and
    // past ~600 UUIDs the gateway refuses it 400 — every name on the supplier's
    // inbox went back to "Event" at once. A failed chunk is logged, not hidden.
    const { rows: data, error } = await readInChunks(ids, (part) =>
      admin
        .from('events')
        .select('event_id, display_name, event_date, event_date_precision, event_type, region, date_candidates, date_window_start, date_window_end, date_mode, date_months')
        .in('event_id', part),
    );
    if (error) logQueryError('fetchInquiryCustomerFacts', error, { ids: ids.length }, 'graceful_degrade');
    const rows = (data ?? []) as Array<{
      event_id: string;
      display_name: string | null;
      event_date: string | null;
      event_date_precision: string | null;
      event_type: string | null;
      region: string | null;
      date_candidates?: unknown;
      date_window_start?: string | null;
      date_window_end?: string | null;
      date_mode?: string | null;
      date_months?: string[] | null;
    }>;
    for (const row of rows) {
      out.set(row.event_id, {
        displayName: row.display_name,
        eventDate: knownEventDate(row.event_date, row.event_date_precision),
        eventType: row.event_type,
        city: regionLabel(row.region),
        dateOptions: row.event_date
          ? null
          : eventDateOptionWords({
              eventDate: null,
              precision: null,
              candidates: row.date_candidates,
              windowStart: row.date_window_start ?? null,
              windowEnd: row.date_window_end ?? null,
              months: row.date_mode === 'months' ? row.date_months : null, // 🗓 "Some months"
            }),
      });
    }
  } catch {
    // Best-effort — never let customer enrichment break the inbox.
  }
  return out;
}
