import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAssignments, fetchTables } from '@/lib/seating';
import { readShownTableNames } from '@/lib/table-auto-name.server';
import type { SeatPerson, SeatWorld } from '@/lib/guest-import-seats';

/**
 * 🪑 The reads the Table column of an uploaded guest list is planned against (`lib/guest-import-seats.ts`): the tables
 * under the names they SHOW (`readShownTableNames`, the one table-name reader the export writes with), and every seat
 * row — in one `Promise.all`.
 *
 * 🔒 HONEST: a refused read is `null`, never an empty plan. An unread seat list read as "nobody is seated" would turn
 * every filled Table cell into a "Seat at", and an unread table list would call every table unknown.
 */
export async function readSeatWorld(
  supabase: SupabaseClient,
  eventId: string,
  people: readonly SeatPerson[],
): Promise<SeatWorld | null> {
  try {
    const [tables, seats, shown] = await Promise.all([
      fetchTables(supabase, eventId),
      fetchAssignments(supabase, eventId),
      readShownTableNames(supabase, eventId),
    ]);
    return {
      tables: tables.map((t) => ({
        table_id: t.table_id,
        shown: shown.get(t.table_id) ?? t.table_label,
        label: t.table_label,
        capacity: t.capacity,
        removed_seats: t.removed_seats ?? [],
        locked: t.locked === true,
        link_group_id: t.link_group_id ?? null,
      })),
      seats: seats.map((s) => ({ guest_id: s.guest_id, table_id: s.table_id, seat_number: s.seat_number, locked: s.locked === true })),
      people,
    };
  } catch {
    return null;
  }
}

/** The seat plan's edit lock lives 90 s past its last heartbeat (server clock — `seating_editor_locks`). */
const LOCK_LIVE_MS = 90_000;

/**
 * Who has the seat plan open for editing right now — read for the PREVIEW only, so the host is told before pressing
 * Add. The decision itself is the lock RPC's, at Add (`acquire_seating_editor_lock`). A refused read is `unknown`,
 * never "free".
 */
export async function seatPlanEditorNow(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<{ who: 'free' } | { who: 'me' } | { who: 'other'; label: string } | { who: 'unknown' }> {
  const { data, error } = await supabase
    .from('seating_editor_locks')
    .select('holder_user_id,holder_label,last_heartbeat_at')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) return { who: 'unknown' };
  const row = data as { holder_user_id: string; holder_label: string | null; last_heartbeat_at: string } | null;
  if (!row || Date.now() - Date.parse(row.last_heartbeat_at) > LOCK_LIVE_MS) return { who: 'free' };
  if (row.holder_user_id === userId) return { who: 'me' };
  return { who: 'other', label: (row.holder_label ?? '').trim() || 'Someone' };
}

/** The words a refused seat part says — one place, read by the preview and by the result. */
export function seatWaitWords(who: { who: 'me' } | { who: 'other'; label: string }): string {
  return who.who === 'me'
    ? 'Your seat plan is open for editing in another window. Press Done there, then upload the file again — the seat changes wait until then. The rest of your list still saves.'
    : `${who.label} is editing the seat plan right now. When they press Done, upload the file again — the seat changes wait until then. The rest of your list still saves.`;
}
