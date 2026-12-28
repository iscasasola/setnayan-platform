import 'server-only';
import { SITE_URL } from '@/lib/feature-pages/seo';

import type { createAdminClient } from '@/lib/supabase/admin';
import { ENTOURAGE_COLUMNS } from '@/lib/entourage';
import { isPlaceholderSeat } from '@/lib/extra-seats';
import { buildInvitationUrl, renderInvitationQrSvg } from '@/lib/qr';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * THE PEOPLE A GUEST IS BRINGING — each plus-one is their OWN guest row with
 * their OWN key (owner 2026-09-26: *"so the make a name. and they get a qr for
 * that name."*). Minted by the reply's per-seat name boxes (`submitRsvp` →
 * `planSeatNames`), oldest first — the same order the reply's boxes fill.
 *
 * `qrToken` is carried ONLY for a named seat: it is what "Send their invite"
 * shares, and a TBA seat has nobody to send it to. It is read only for rows
 * whose `plus_one_of_guest_id` is the caller's OWN guest — the bringer holds
 * those keys by the owner's ruling ("the guest who brings plus-ones hands each
 * one their own key"), and never anybody else's.
 *
 * 🪑 A failed read returns NULL — never `[]`, which is "this guest has no seats" (2026-10-22: the reply page took the
 * `[]` as real and drew empty boxes over a guest's named +1s). Each caller says it its own way: the reply card falls
 * back to its single box (`plus_one_seats` undefined, as `loadGuestContext` does), the thank-you omits its count, and
 * Me omits "Coming with you".
 */
export type PlusOneSeat = {
  guest_id: string;
  /** Null while the seat is still TBA. */
  name: string | null;
  /** The seat's own key — only for a named seat. */
  qrToken: string | null;
  /** The name parts (null while TBA) and the seat's own answers, so the
   *  reply's per-seat boxes open on what is stored and a Send never overwrites
   *  a meal the plus-one gave on their own key (owner 2026-09-29). */
  first: string | null;
  last: string | null;
  /** The other three name parts (owner 2026-09-30: five parts, everywhere). */
  prefix: string | null;
  middle: string | null;
  suffix: string | null;
  meal: string | null;
  dietary: string | null;
  /** 🔒 The seat's person linked their own account — the name is read-only. */
  linked: boolean;
  /** The seat's own reply — `attending` once its bringer ticked "They're coming" (owner 2026-10-25), so the reply's
   *  tick reopens ticked; anything else opens it unticked. */
  rsvpStatus?: string | null;
};

/**
 * The seats whose person has linked their OWN account (an `event_members` row
 * holds the seat) — their name is theirs from then on (owner 2026-09-29, OWNER
 * ANSWERS (10)). A failed read returns an empty set: the boxes stay editable,
 * and `submitRsvp` re-asks before it writes a name, so nothing is overwritten.
 */
export async function linkedSeatIds(admin: AdminClient, eventId: string, seatIds: readonly string[]): Promise<Set<string>> {
  if (seatIds.length === 0) return new Set();
  const { data, error } = await admin.from('event_members').select('guest_id').eq('event_id', eventId).in('guest_id', [...seatIds]);
  if (error) {
    console.error('[supabase-error] app/[slug]/_lib/plus-one-seats.server.ts · from:event_members.select', error);
    return new Set();
  }
  return new Set(((data ?? []) as Array<{ guest_id: string | null }>).map((r) => r.guest_id).filter((x): x is string => Boolean(x)));
}

/**
 * The bringer's plus-ones as "Your guests" draws them: each named one's own
 * invitation link (the ONE url speller, `buildInvitationUrl`, on the event's
 * canonical slug) and — when `withPasses` — their pass, rendered by the same
 * renderer as every other guest QR. Only this bringer's own seats (see above).
 */
export async function yourGuestsFor(
  admin: AdminClient,
  event: { event_id: string; slug: string },
  bringerGuestId: string,
  /** `look` — the event's QR look (lib/qr-look.ts); the free look when absent. */
  opts: { withPasses: boolean; look?: Parameters<typeof renderInvitationQrSvg>[0]['look'] },
): Promise<{
  guests: { guestId: string; name: string | null; inviteUrl: string | null }[];
  passes: Record<string, string>;
}> {
  const seats = (await plusOneSeatsFor(admin, event.event_id, bringerGuestId)) ?? [];
  if (seats.length === 0) return { guests: [], passes: {} };
  const appUrl = SITE_URL;
  const ownerSlug = await resolveEventOwnerSlug(admin, event.event_id);
  const passes: Record<string, string> = {};
  const guests = await Promise.all(
    seats.map(async (s) => {
      if (!s.qrToken) return { guestId: s.guest_id, name: s.name, inviteUrl: null };
      const params = { appUrl, slug: event.slug, qrToken: s.qrToken, ownerSlug };
      if (opts.withPasses) {
        passes[s.guest_id] = await renderInvitationQrSvg({ ...params, look: opts.look });
      }
      return { guestId: s.guest_id, name: s.name, inviteUrl: buildInvitationUrl(params) };
    }),
  );
  return { guests, passes };
}

export async function plusOneSeatsFor(
  admin: AdminClient,
  eventId: string,
  bringerGuestId: string,
): Promise<PlusOneSeat[] | null> {
  const { data, error } = await admin
    .from('guests')
    .select(`${ENTOURAGE_COLUMNS}, plus_one_name_confirmed_at, created_at, qr_token, meal_preference, dietary_restrictions, rsvp_status`)
    .eq('event_id', eventId)
    .eq('plus_one_of_guest_id', bringerGuestId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .order('guest_id', { ascending: true });
  if (error) {
    console.error('[supabase-error] app/[slug]/_lib/plus-one-seats.server.ts · from:guests.select', error);
    return null;
  }
  const linked = await linkedSeatIds(admin, eventId, (data ?? []).map((r) => r.guest_id as string));
  return (data ?? []).map((r) => {
    const placeholder = isPlaceholderSeat({
      guest_id: r.guest_id as string,
      first_name: (r.first_name as string | null) ?? null,
      confirmed_at: (r.plus_one_name_confirmed_at as string | null) ?? null,
    });
    const name = placeholder ? null : `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || null;
    return {
      guest_id: r.guest_id as string,
      name,
      qrToken: name ? ((r.qr_token as string | null) ?? null) : null,
      first: placeholder ? null : ((r.first_name as string | null) ?? null),
      last: placeholder ? null : ((r.last_name as string | null) ?? null),
      prefix: placeholder ? null : ((r.name_prefix as string | null) ?? null),
      middle: placeholder ? null : ((r.middle_name as string | null) ?? null),
      suffix: placeholder ? null : ((r.name_suffix as string | null) ?? null),
      meal: (r.meal_preference as string | null) ?? null,
      dietary: (r.dietary_restrictions as string | null) ?? null,
      linked: linked.has(r.guest_id as string),
      rsvpStatus: (r.rsvp_status as string | null) ?? null,
    };
  });
}
