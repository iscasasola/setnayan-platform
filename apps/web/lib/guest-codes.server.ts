import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { readAllPages } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * lib/guest-codes.server.ts — every guest's own code (`guests.qr_token`), in ONE read.
 *
 * A guest's code opens the event as that guest, so it does not travel with the guest list (`GUEST_FIELDS`, lib/guests.ts):
 * a screen that only shows names, tables and replies never holds one. Whoever needs codes asks here, after its own gate:
 *   · the check-in desk and the souvenir table, for somebody who may work them (they match a scan, also with no signal);
 *   · the pages that hand out links, for somebody who may send invitations (`maySendInvitations`, lib/host-gate.ts);
 *   · a file that prints codes: it draws the picture on the server, and the code goes no further than that.
 *
 * WHOSE codes is still the reader's own access: `supabase` is their session, and only guests it shows them get a code. The
 * codes themselves are read by the server, always of this one event.
 *
 * `null` = the read did not answer. A caller says so; it never prints or sends a guest without theirs in silence.
 */
export async function readGuestCodes(
  supabase: SupabaseClient,
  eventId: string,
  only?: readonly string[],
): Promise<ReadonlyMap<string, string> | null> {
  const admin = createAdminClient();
  // Both lists to their end, not only the first 1,000: a guest past it would be left without a code in silence.
  const [seen, codes] = await Promise.all([
    readAllPages(async (from, to) => {
      let q = supabase.from('guests').select('guest_id', { count: 'exact' }).eq('event_id', eventId).is('deleted_at', null);
      if (only) q = q.in('guest_id', [...only]);
      const { data, error, count } = await q.order('guest_id').range(from, to);
      return { rows: data, error: error?.message ?? null, total: count };
    }),
    readAllPages(async (from, to) => {
      let q = admin.from('guests').select('guest_id, qr_token', { count: 'exact' }).eq('event_id', eventId).is('deleted_at', null);
      if (only) q = q.in('guest_id', [...only]);
      const { data, error, count } = await q.order('guest_id').range(from, to);
      return { rows: data, error: error?.message ?? null, total: count };
    }),
  ]);
  if (!seen.complete || !codes.complete) {
    logQueryError('readGuestCodes', { message: seen.error ?? codes.error ?? 'the list was not read to its end' }, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const may = new Set((seen.rows as { guest_id: string }[]).map((r) => r.guest_id));
  const rows = codes.rows as { guest_id: string; qr_token: string }[];
  return new Map(rows.filter((r) => may.has(r.guest_id)).map((r) => [r.guest_id, r.qr_token]));
}
