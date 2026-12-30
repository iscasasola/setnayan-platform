import 'server-only';
import { readShopsMainLine } from '@/lib/shops-main-line';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { safeMonogramSvg } from '@/lib/monogram-svg-safe';
import { centreLogoOnItsInk } from '@/lib/logo-layers';
import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import type { AreaLevel, DelegateArea } from '@/lib/delegate-areas';
import { theirEventRows, type TheirEventRow } from '@/lib/their-event';
import { isBookedStatus } from '@/lib/booked-status';

/** One guest of the booking group, as `supplier_booking_group` hands it. */
export type GroupGuest = { name: string; rsvp: string | null; diet: string | null };

/**
 * The booking's one group (`supplier_booking_group`, migration 20271357741892): `null` = the read was REFUSED or
 * failed — said as "couldn't load", never as an empty group (reads-are-honest). Its readers are the shop's owner, a
 * live Shop Manager and the live seat that handles this client; anybody else on the team gets `not_your_client`.
 */
export type BookingGroupRead =
  /** `counted` = the group's number by the one guest rule, without the declined (A6-57); null = an older answer without it. */
  | { status: 'ok'; label: string; booked: number | null; counted: number | null; guests: GroupGuest[] }
  | { status: 'no_group' | 'not_booked' | 'not_your_client' | 'is_host' | 'not_signed_in' }
  | null;

export async function readBookingGroup(supabase: SupabaseClient, eventId: string): Promise<BookingGroupRead> {
  const { data, error } = await supabase.rpc('supplier_booking_group', { p_event_id: eventId });
  if (error) {
    logQueryError('readBookingGroup', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const r = (data ?? null) as { status?: string; label?: string; booked?: number | null; counted?: number | null; guests?: GroupGuest[] } | null;
  if (!r?.status) return null;
  if (r.status === 'ok') {
    return {
      status: 'ok',
      label: r.label ?? 'Your group',
      booked: typeof r.booked === 'number' ? r.booked : null,
      counted: typeof r.counted === 'number' ? r.counted : null,
      guests: Array.isArray(r.guests) ? r.guests : [],
    };
  }
  // 'not_your_client' (ship review, 22 Nov 2026): on the booked shop's team, but not its owner, a live Shop Manager or
  // the live seat that handles this client — said as itself, never as "the hosts have not filled it yet".
  if (r.status === 'no_group' || r.status === 'not_booked' || r.status === 'not_your_client' || r.status === 'is_host' || r.status === 'not_signed_in') {
    return { status: r.status };
  }
  return null;
}

/** The Logo as a plain download (a data: URI of the event's own monogram, framed on its ink), or null. */
export function logoDownloadHref(customSvg: string | null | undefined): string | null {
  const svg = centreLogoOnItsInk(safeMonogramSvg(customSvg ?? null));
  return svg ? bespokeSvgToDataUri(svg) : null;
}

/**
 * Everything the "Their event" list needs, for a BOOKED supplier who is not the coordinator: the booked row's
 * category, the shop's leaf services, the seat's grants (handed in — the page already read them), the Logo, the seat
 * plan's size and the booking group. Fails soft per part: a refused category read draws everybody's three only.
 */
export async function readTheirEvent(
  supabase: SupabaseClient,
  i: {
    eventId: string;
    vendorProfileId: string;
    services: readonly string[] | null;
    grants: Partial<Record<DelegateArea, AreaLevel>>;
    monogramSvg: string | null;
    tables: number | null;
    /** The mood board opens for whoever may change this client (`get_vendor_mood_board`); others get no row for it. */
    board: boolean;
  },
): Promise<{ rows: TheirEventRow[]; group: BookingGroupRead }> {
  const admin = createAdminClient();
  const [rowRes, group] = await Promise.all([
    readShopsMainLine<{ category: string | null }>(admin, { eventId: i.eventId, vendorProfileId: i.vendorProfileId }, 'category'),
    readBookingGroup(supabase, i.eventId),
  ]);
  if (rowRes.error) logQueryError('readTheirEvent.category', rowRes.error, { event_id: i.eventId }, 'graceful_degrade');
  // Only a booking has a category here; `readShopsMainLine` takes a booked row before one that is only listed.
  const category = isBookedStatus(rowRes.row?.status ?? '') ? (rowRes.row?.category ?? null) : null;
  const rows = theirEventRows({
    eventId: i.eventId,
    category,
    services: i.services,
    grants: i.grants,
    logoHref: logoDownloadHref(i.monogramSvg),
    tables: i.tables,
    group: group?.status === 'ok' ? { label: group.label, count: group.guests.length } : null,
    groupNotYours: group?.status === 'not_your_client',
  });
  return { rows: i.board ? rows : rows.filter((r) => r.part !== 'mood_board'), group };
}
