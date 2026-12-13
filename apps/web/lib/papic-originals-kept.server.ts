import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { FULL_RES_POST_EVENT_GRACE_DAYS } from '@/lib/papic-fullres-drop-core';
import { originalsKeptMonths } from '@/lib/papic-originals-kept';

/**
 * 📸 HOW LONG THIS EVENT'S FULL-SIZE ORIGINALS ARE KEPT — THE ONE READER (Phase 8 · Host 2, owner question 30, 8 Dec
 * 2026: "Memories says “3 months after the event we keep the 720p copy”. The rule is 3, 6 or 12 months by plan. Read the
 * months from the plan?" — "Yes, read it from the event's plan.")
 *
 * It asks the SQL term the sweep's clock itself uses (`papic_event_fullres_extra_keep_days`, migration
 * `_papic_event_fullres_extra_keep_days`), so the words can never promise a longer hold than the sweep keeps — not the
 * app's plan reader, which counts an admin comp as the plan while the clock keeps comps at the plain hold.
 *
 * Returns the whole months after the event's last day (3 · 6 · 12 with today's catalogue), or null when the read
 * failed — then the screen says it could not read it, never a guessed "3 months".
 * 🔒 lib/papic-originals-kept.test.ts · tests/db/memories-says-how-long-originals-are-kept.db.test.ts
 */
export async function readOriginalsKeptMonths(eventId: string): Promise<number | null> {
  try {
    const { data, error } = await createAdminClient().rpc('papic_event_fullres_extra_keep_days', { p_event_id: eventId });
    if (error || typeof data !== 'number') {
      if (error) logQueryError('readOriginalsKeptMonths', error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    return originalsKeptMonths(FULL_RES_POST_EVENT_GRACE_DAYS + data);
  } catch {
    return null;
  }
}
