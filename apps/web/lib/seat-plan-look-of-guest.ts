/**
 * 🪑👗 ONE GUEST'S SEAT LOOK — the role and dress code it is picked within, and the guest's saved pick (seat plan
 * step E, approved drawing v8; storage `guests.seat_look`, owner GO 2026-12-03).
 *
 * TWO PLACES ASK THE SAME QUESTION, SO IT IS ANSWERED ONCE HERE:
 *   · the seat plan's 3D room (`seating-room.tsx`) — what each guest wears in their chair;
 *   · the guest's own look sheet on Invitation › Me (`choose-your-look.tsx`), and the save behind it
 *     (`saveMySeatLook`, app/[slug]/actions.ts) — which outfits they may pick from.
 * If they asked it two ways, a guest could pick a look the room then drew as something else.
 *
 * The dress code is the ONE reading `guestOutfitOf` makes (the same call Me › What to wear and the room's figure
 * garment use). A saved pick is never trusted: `sanitizeSeatLook` narrows it to what that dress code allows, part by
 * part, every time it is read or written.
 */
import { guestOutfitOf, seatPlanOutfitOf, type GuestOutfit, type GuestOutfitPerson } from './guest-outfit';
import { readWhole } from '@/lib/read-whole';
import type { GuestAttire, GuestRole } from './guests';
import { logQueryError } from './supabase/error-detect';
import type { RolePalette } from './mood-board';
import type { RoleNames } from './role-names';
import { defaultSeatLook, sanitizeSeatLook, seatLookRoleOf, type SeatDressCode, type SeatLook, type SeatLookRole } from './seat-plan-look';

export type SeatLookPlace = {
  /** Which of the ten dressed people this guest sits as. */
  role: SeatLookRole;
  /** The Wear their dress code names (null: any style their role allows). */
  code: SeatDressCode | null;
  /** That Wear in words ("Long gown") for the sheet's Outfit heading; null when nothing single is said. */
  codeLabel: string | null;
};

/**
 * Where one guest's look is picked from, given the ONE dress-code reading of them: `guestOutfitOf` and the figure
 * garment `seatPlanOutfitOf` makes of it. Callers make that pinned pair of calls themselves (the room's
 * `the-seat-plan-wears-the-role-dress-code` guard holds it there); this turns it into the look's role and Wear. Pure.
 */
export function seatLookPlaceOf(outfit: GuestOutfit, seat: { attire: GuestAttire }): SeatLookPlace {
  const pick = outfit.picks.length === 1 ? outfit.picks[0]! : null;
  return {
    role: seatLookRoleOf(pick, seat.attire),
    code: pick ? { style: pick.style, colours: pick.colours, designs: pick.designs ?? null } : null,
    codeLabel: pick ? outfit.styleLabel : null,
  };
}

/** The same, for one guest row: reads their dress code (`seatPlanOutfitOf(guestOutfitOf(…))`) and places them. */
export function seatLookPlaceOfGuest(input: {
  role: GuestRole | null | undefined;
  dressCodeConfig: unknown;
  palette: RolePalette | null | undefined;
  roleNames?: RoleNames | null;
  person?: GuestOutfitPerson | null;
}): SeatLookPlace {
  const role: GuestRole = input.role ?? 'guest';
  const person = input.person ?? null;
  const outfit = guestOutfitOf({ role, dressCodeConfig: input.dressCodeConfig, palette: input.palette, roleNames: input.roleNames ?? null, person });
  return seatLookPlaceOf(outfit, seatPlanOutfitOf(outfit, role, person));
}

/** The guest's look: their saved pick narrowed to their dress code, or their role's default when they have none. */
export function seatLookOf(place: SeatLookPlace, stored: unknown): SeatLook {
  return stored == null ? defaultSeatLook(place.role, place.code) : sanitizeSeatLook(stored, place.role, place.code);
}

/** The few columns a seat-look read needs (a Supabase client: the caller's own, or the server's for a guest link). */
type SeatLookRow = { guest_id: string; seat_look: unknown };
type SeatLookList = {
  eq: (col: string, v: string) => SeatLookList;
  order: (col: string) => SeatLookList;
  range: (from: number, to: number) => PromiseLike<{ data: SeatLookRow[] | null; error: { message: string } | null; count: number | null }>;
};
type SeatLookReader = { from: (t: 'guests') => { select: (c: string, o: { count: 'exact' }) => SeatLookList } };

/**
 * The saved picks of one event's guests (or one guest), guest id → stored value.
 *
 * 🔌 ITS OWN QUERY ON PURPOSE, NEVER A COLUMN ON THE SHARED GUEST READ. `fetchGuestsByEventMeasured` feeds dozens of
 * pages; naming a column the database does not have yet makes it refuse that WHOLE read, and every guest list goes
 * empty. Here a refused read (`measured: false`) only means every guest wears their role's default look, which is
 * exactly what the room drew before anyone could pick.
 */
export async function fetchSeatLooks(
  client: unknown,
  eventId: string,
  guestId?: string,
): Promise<{ measured: boolean; byGuest: ReadonlyMap<string, unknown> }> {
  try {
    const { data, error } = await readWhole(() => {
      const q = (client as SeatLookReader).from('guests').select('guest_id, seat_look', { count: 'exact' }).eq('event_id', eventId);
      return (guestId ? q.eq('guest_id', guestId) : q).order('guest_id');
    });
    if (error || !Array.isArray(data)) {
      logQueryError('fetchSeatLooks', error, { event_id: eventId });
      return { measured: false, byGuest: new Map() };
    }
    const byGuest = new Map<string, unknown>();
    for (const r of data as Array<{ guest_id?: unknown; seat_look?: unknown }>) {
      if (typeof r.guest_id === 'string' && r.seat_look != null) byGuest.set(r.guest_id, r.seat_look);
    }
    return { measured: true, byGuest };
  } catch (err) {
    logQueryError('fetchSeatLooks', err, { event_id: eventId });
    return { measured: false, byGuest: new Map() };
  }
}
