import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchEntrance, type EntrancePos } from '@/lib/indoor-blueprint';
import { readGuestBooths } from '@/lib/booth-card-from-row';
import { parseGuestSeatView, type GuestSeatView } from '@/lib/guest-seat-view';
import type { Lab3DBooth } from '@/lib/seating-3d';
import { fetchPublicTables, type EventTableRow } from '@/lib/seating';
import { guestTablesWithShownNames } from '@/lib/table-auto-name.server';
import { relaidGuestMapTables, roomShapeOf, type GuestMapJoin, type YourSeatRoomShape } from '@/lib/your-seat-room';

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

export const SEAT_VIEW_AND_ROOM = 'guest_seat_view, venue_width_m, venue_length_m, stage_x, stage_y, stage_w, stage_h, hall_sections, trusses';

/**
 * 🧊 THE ROOM'S REAL SHAPE ALONE — for the seat pass (`/[slug]/seat`), whose maps draw the same room as "Your seat"
 * (owner, 8 Dec 2026: on the 4:3 box a long hall's tables piled up). The same row and columns as the seat picture; an
 * unread row is the plain 4:3 map, as for an event with no stage placed — never a wrong room.
 */
export async function readRoomShape(client: SupabaseClient, eventId: string): Promise<YourSeatRoomShape | null> {
  const { data, error } = await client.from('event_floor_plan').select(SEAT_VIEW_AND_ROOM).eq('event_id', eventId).maybeSingle();
  if (error) console.error('[supabase-error] your-seat-picture: event_floor_plan room (showing the plain map)', error);
  return roomShapeOf((data as Record<string, unknown> | null) ?? null);
}

/**
 * 🐍 Each piece's set and turn, for laying a joined set where the host's plan does (`relaidGuestMapTables`) — read here,
 * beside the guest-safe reader, and never handed on. Fail-soft: a refused read leaves every table where it was saved.
 */
async function readGuestMapJoins(admin: SupabaseClient, eventId: string): Promise<GuestMapJoin[]> {
  const { data, error } = await admin.from('event_tables').select('table_id,link_group_id,rotation_deg').eq('event_id', eventId);
  if (error) {
    console.error('[supabase-error] your-seat-picture: event_tables joins (joined sets drawn as saved)', error);
    return [];
  }
  return (data ?? []) as GuestMapJoin[];
}

/**
 * 🐍 THE SEAT PASS LAYS A JOINED SET WHERE THE HOST'S PLAN DOES TOO (`/[slug]/seat`, 15 Dec 2026). Its map drew the
 * tables where they were SAVED, so a serpentine saved apart stood in pieces on the pass while "Your seat", the 3D room
 * and the host's plan drew it welded. The same call (`relaidGuestMapTables`), in the same room (the floor row's own
 * size). Display only: x_pos / y_pos of the pieces that move; the set's id and turn are read here and never handed on.
 * Fail-soft, and it never throws — a refused read leaves every table where it was saved, never "your seat didn't
 * load". The room is asked only when some piece is in a set, so an event with none pays one small read.
 */
export async function rejoinedGuestMapTables<T extends { table_id: string; table_type: string; capacity: number; x_pos: number | null; y_pos: number | null }>(
  admin: SupabaseClient,
  eventId: string,
  tables: T[],
): Promise<T[]> {
  if (tables.length === 0) return tables;
  try {
    const joins = await readGuestMapJoins(admin, eventId);
    if (!joins.some((j) => j.link_group_id)) return tables;
    const floor = await admin.from('event_floor_plan').select('venue_width_m, venue_length_m').eq('event_id', eventId).maybeSingle();
    if (floor.error) {
      console.error('[supabase-error] your-seat-picture: event_floor_plan size (joined sets drawn as saved)', floor.error);
      return tables;
    }
    return relaidGuestMapTables(tables, joins, floor.data as Record<string, unknown> | null);
  } catch (err) {
    console.error('[supabase-error] your-seat-picture: joined sets drawn as saved', err);
    return tables;
  }
}

export async function loadYourSeatPicture(admin: SupabaseClient, eventId: string): Promise<YourSeatPicture> {
  const [entrance, savedTables, viewRow, booths, joins] = await Promise.all([
    fetchEntrance(admin, eventId),
    (async () => guestTablesWithShownNames(admin, eventId, await fetchPublicTables(admin, eventId)))(),
    admin.from('event_floor_plan').select(SEAT_VIEW_AND_ROOM).eq('event_id', eventId).maybeSingle(),
    readGuestBooths(admin, eventId).catch(() => [] as Lab3DBooth[]),
    readGuestMapJoins(admin, eventId),
  ]);
  if (viewRow.error) console.error('[supabase-error] your-seat-picture: event_floor_plan.guest_seat_view (showing Both)', viewRow.error);
  const row = viewRow.data as Record<string, unknown> | null;
  // 🐍 A serpentine saved apart stands welded, as the host's plan draws it (display only).
  const tables = viewRow.error ? savedTables : relaidGuestMapTables(savedTables, joins, row);
  return {
    tables,
    entrance,
    roomShape: roomShapeOf(row),
    seatView: parseGuestSeatView((row as { guest_seat_view?: unknown } | null)?.guest_seat_view),
    booths,
  };
}
