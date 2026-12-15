import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchTables, groupTablesIntoUnits } from '@/lib/seating';
import { roomBoxM } from '@/lib/seat-plan-engine/geometry';
import { chairNumbering, storedPoseM, type ChairNumbering } from '@/lib/seat-plan-engine/chair-order';
import { logQueryError } from '@/lib/supabase/error-detect';
import { askedOnce } from '@/lib/request-once';

/**
 * 🪑 EVERY CHAIR'S NUMBER ON AN EVENT'S PLAN, READ ON THE SERVER (owner, 14 Dec 2026: on serpentine 1A *"That is seat
 * number 1 but it is located at the center"*). The pass, the ticket, the print pack, the guest's seat page and the guest
 * card used to print the raw `seat_number + 1`, the chair's index on its own PIECE, so a serpentine of four pieces had
 * four "Seat 1"s. This reads the tables as the plan saved them and numbers them with the ONE reader (`chairNumbering`,
 * lib/seat-plan-engine/chair-order.ts) the seat plan itself reads, in the plan's own table order (`fetchTables`, the
 * plan's own read). `numbering.of(table, seat)` counts from 0, like `seat_number`, so `seatWords` / `seatNumberWords` say it.
 *
 * A refused read is null: the caller shows no chair number (a seat without its number is true; a wrong one is not).
 */
export async function readChairNumbering(client: SupabaseClient, eventId: string): Promise<ChairNumbering | null> {
  const [tables, floor] = await Promise.all([
    // The plan's own table read (`fetchTables`: its order, its capacity and coordinate clean-up), so the server numbers
    // the chairs from the very rows, in the very order, the seat plan does.
    fetchTablesOnce(client, eventId).catch((err: unknown) => err as Error),
    client.from('event_floor_plan').select('venue_width_m,venue_length_m').eq('event_id', eventId).maybeSingle(),
  ]);
  if (tables instanceof Error || floor.error) {
    logQueryError('chair-numbers', tables instanceof Error ? tables : floor.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const f = floor.data as { venue_width_m?: number | string | null; venue_length_m?: number | string | null } | null;
  const room = roomBoxM({
    venue_width_m: f?.venue_width_m == null ? null : Number(f.venue_width_m),
    venue_length_m: f?.venue_length_m == null ? null : Number(f.venue_length_m),
  });
  return chairNumbering(groupTablesIntoUnits(tables), (m) => storedPoseM(m, room));
}

/**
 * The plan's tables (`fetchTables`), asked once per render (`askedOnce`): a page that already reads its tables (Guests)
 * and the chair numbers its guest card says share the one request.
 */
export function fetchTablesOnce(client: SupabaseClient, eventId: string): ReturnType<typeof fetchTables> {
  return askedOnce(client, 'event_tables.plan', [eventId], () => fetchTables(client, eventId));
}
