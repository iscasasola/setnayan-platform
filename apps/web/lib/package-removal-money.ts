import type { SupabaseClient } from '@supabase/supabase-js';
import { floorRefusalForHosts } from '@/lib/chat-cards';
import { tellIfThePlacesChange } from '@/lib/place-moved.server';

/**
 * A LINE TAKEN OUT OF A BOOKED PACKAGE IS A CHANGE — recorded beside the agreed total, never over it (owner 2026-09-09,
 * "Both, shown separately"). `take_package_line_out` writes the change, the booking and the line's own row together or
 * not at all; the booking fee and the unpaid payments follow the change in the database.
 *
 * Once a payment is confirmed, the paid quotation is the minimum (owner 2026-11-08): the removal is refused with the
 * words the chat's quote uses. A package booked without a quote has none, so its agreed total is the minimum.
 *
 * `admin` is the server's access: the new figures are priced on the server. The database checks the person again.
 */
export type RemovalAnswer =
  | { ok: true; /** null when an earlier press had already taken it out. */ takenOffCentavos: number | null; vendorProfileId: string | null }
  | { ok: false; error: string };

const NOTHING = 'We couldn’t remove this line, so nothing was changed. Try again.';
const WORDS: Record<string, string> = {
  moved: 'This booking changed at the same moment. Reload the page and check it.',
  not_booked: 'This package is not booked any more, so nothing was changed. Reload the page and check it.',
  not_found: 'This booking could not be found any more, so nothing was changed. Reload the page and check it.',
  no_agreed_total: 'This booking has no agreed total on record, so we can’t work out the new one. Ask support to check this booking.',
};

export async function takePackageLineOut(
  admin: SupabaseClient,
  args: {
    actorUserId: string;
    eventId: string;
    bookingId: string;
    itemId: string;
    itemName: string;
    /** The booking's `updated_at` the new figures were worked out from. */
    readAt: string;
    customizations: unknown;
    remainingCentavos: number;
    totalCentavos: number;
    category: string;
  },
): Promise<RemovalAnswer> {
  await tellIfThePlacesChange(args.eventId);
  const { data, error } = await admin.rpc('take_package_line_out', {
    p_actor: args.actorUserId,
    p_event_id: args.eventId,
    p_booking_id: args.bookingId,
    p_item_id: args.itemId,
    p_item_name: args.itemName,
    p_read_at: args.readAt,
    p_customizations: args.customizations,
    p_remaining_centavos: args.remainingCentavos,
    p_total_centavos: args.totalCentavos,
    p_category: args.category,
  });
  const said = (data ?? {}) as { status?: string; floor_centavos?: number; taken_off_centavos?: number; vendor_profile_id?: string | null };
  if (!error && said.status === 'removed') return { ok: true, takenOffCentavos: Number(said.taken_off_centavos ?? 0), vendorProfileId: said.vendor_profile_id ?? null };
  if (!error && said.status === 'already') return { ok: true, takenOffCentavos: null, vendorProfileId: null };
  if (!error && said.status === 'below_floor') return { ok: false, error: floorRefusalForHosts(0, Number(said.floor_centavos)) ?? NOTHING };
  if (!error && said.status && WORDS[said.status]) return { ok: false, error: WORDS[said.status]! };
  console.error('[supabase-error] lib/package-removal-money.ts · rpc:take_package_line_out', args.bookingId, error ?? said);
  return { ok: false, error: NOTHING };
}
