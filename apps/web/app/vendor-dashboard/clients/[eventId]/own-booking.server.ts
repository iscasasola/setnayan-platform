import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { MAIN_LINE_FACTS, mainLineOf } from '@/lib/package-part';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Resolve THIS shop's `event_vendors` row on an event, scoped by the caller's
 * own vendor_profile_id.
 *
 * 🔴 IT USES THE ADMIN CLIENT AND THAT IS NOT AN OPTIMISATION — IT IS THE ONLY
 * THING THAT WORKS. Measured against production (2026-08-28, in a rolled-back
 * transaction, as the shop's own authenticated role): `event_vendors` carries
 * FOUR policies — `couple_read`, `couple_write`, `moderator_read`,
 * `moderator_write` — and **not one of them admits a vendor**. The shop that is
 * genuinely booked on the one marketplace booking in production reads
 * **0 rows** of it through its own session.
 *
 * ⚠ TWO SHIPPED ACTIONS IN THIS FILE ALREADY DO IT THE OTHER WAY, EACH UNDER A
 * COMMENT ASSERTING THIS WORKS ("RLS already scopes vendor reads to their own
 * bookings"). It does not, and both are repaired to call this helper in the
 * same commit: `vendorPostHandover` (a supplier delivering a gallery link,
 * proof or sign-off) and `vendorRaiseChangeOrder` (a supplier proposing an
 * add-on) could NEVER resolve a booking, so both bounced to their own error
 * flag on every attempt, for every shop, always. Nothing threw and nothing
 * logged — `maybeSingle()` on an RLS refusal returns `{ data: null }`, byte for
 * byte what "this shop is not booked here" looks like. *An RLS denial and an
 * empty read are the same value.*
 *
 * The scoping is what keeps this safe: the id it filters on is the caller's own
 * profile, resolved from their session one line earlier, and the only column it
 * returns is the booking's primary key.
 *
 * EXPORTED 2026-08-29 so `script-actions.ts` — the fourth site with this bug —
 * uses THIS one rather than a fifth copy. Every copy of a rule is a copy that
 * can be fixed alone and drift.
 *
 * 🔒 Its own server module, not an export of `actions.ts` (26 Dec 2026): both ids
 * come from code that has already read the session, so it is never an action.
 */
export async function resolveOwnBookingId(
  eventId: string,
  vendorProfileId: string,
): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('event_vendors')
    .select(`vendor_id, ${MAIN_LINE_FACTS}`)
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId)
    .order('package_role', { ascending: true, nullsFirst: true })
    .limit(50);
  if (error) logQueryError('resolveOwnBookingId', error, { event_id: eventId }, 'graceful_degrade');
  // A package is several rows: what the shop asks, changes or hands over is on its main line.
  return mainLineOf(data)?.vendor_id ?? null;
}
