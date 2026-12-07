import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchEntrance, type EntrancePos } from '@/lib/indoor-blueprint';
import { readGuestBooths } from '@/lib/booth-card-from-row';
import { parseGuestSeatView, type GuestSeatView } from '@/lib/guest-seat-view';
import type { Lab3DBooth } from '@/lib/seating-3d';
import { fetchPublicTables, type EventTableRow } from '@/lib/seating';
import { guestTablesWithShownNames } from '@/lib/table-auto-name.server';
import { roomShapeOf, type YourSeatRoomShape } from '@/lib/your-seat-room';

/**
 * 🧭 THE GUEST'S SEAT PICTURE, READ ONCE — for "Your seat" (`/find-seat`) and the event hub's "Your table" block (owner,
 * 5 Dec 2026: "Yes, use it" — the hub shows the same map, its walk from the entrance and the 3D room, not a second
 * picture). The published room only: call it once the seat gate (`guestsMaySeeSeatsFor`) has opened.
 *
 *  - tables — the guest-safe reader (no QR tokens), under the names the tables SHOW;
 *  - the entrance, the room's real shape and stage, how the couple chose guests see their seat;
 *  - the booked suppliers' booths. An unread choice is Both; an unread booth list draws no booths. A failed TABLE read
 *    throws (never an empty room).
 */
export type YourSeatPicture = {
  tables: EventTableRow[];
  entrance: EntrancePos;
  roomShape: YourSeatRoomShape | null;
  seatView: GuestSeatView;
  booths: Lab3DBooth[];
};

const SEAT_VIEW_AND_ROOM = 'guest_seat_view, venue_width_m, venue_length_m, stage_x, stage_y, stage_w, stage_h, hall_sections, trusses';

export async function loadYourSeatPicture(admin: SupabaseClient, eventId: string): Promise<YourSeatPicture> {
  const [entrance, tables, viewRow, booths] = await Promise.all([
    fetchEntrance(admin, eventId),
    (async () => guestTablesWithShownNames(admin, eventId, await fetchPublicTables(admin, eventId)))(),
    admin.from('event_floor_plan').select(SEAT_VIEW_AND_ROOM).eq('event_id', eventId).maybeSingle(),
    readGuestBooths(admin, eventId).catch(() => [] as Lab3DBooth[]),
  ]);
  if (viewRow.error) console.error('[supabase-error] your-seat-picture: event_floor_plan.guest_seat_view (showing Both)', viewRow.error);
  const row = viewRow.data as Record<string, unknown> | null;
  return {
    tables,
    entrance,
    roomShape: roomShapeOf(row),
    seatView: parseGuestSeatView((row as { guest_seat_view?: unknown } | null)?.guest_seat_view),
    booths,
  };
}
