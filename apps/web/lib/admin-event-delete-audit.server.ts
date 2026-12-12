import 'server-only';

import type { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { EventDeleteSnapshot } from '@/lib/admin-event-delete-audit';

/**
 * The server half of `admin-event-delete-audit.ts`: read what a celebration
 * held while it still exists. Shared by BOTH admin removals: the direct delete
 * on /admin/events and the couple-requested one on /admin/event-deletions.
 */

/**
 * Read the few facts worth keeping about a celebration before it stops
 * existing. Never throws and never blocks the deletion: an unreadable count
 * comes back as null, which the audit row carries as "could not establish"
 * rather than as zero.
 */
export async function snapshotEventForAudit(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
): Promise<EventDeleteSnapshot | null> {
  try {
    const { data: row, error } = await admin
      .from('events')
      .select('public_id, display_name, event_date, event_type, slug, archived, created_at')
      .eq('event_id', eventId)
      .maybeSingle();
    if (error || !row) {
      if (error) logQueryError('snapshotEventForAudit', error);
      return null;
    }

    // Two explicit queries rather than one helper over a union of table names:
    // supabase-js resolves its row types from the literal passed to .from(),
    // and a union widens them into an error that only shows up in CI.
    const guests = await admin
      .from('guests')
      .select('*', { count: 'exact', head: true })
      .eq('event_id', eventId);
    if (guests.error) logQueryError('snapshotEventForAudit:guests', guests.error);

    const vendors = await admin
      .from('event_vendors')
      .select('*', { count: 'exact', head: true })
      .eq('event_id', eventId);
    if (vendors.error) logQueryError('snapshotEventForAudit:event_vendors', vendors.error);

    return {
      public_id: row.public_id ?? null,
      display_name: row.display_name ?? null,
      event_date: row.event_date ?? null,
      event_type: row.event_type ?? null,
      slug: row.slug ?? null,
      archived: row.archived ?? null,
      created_at: row.created_at ?? null,
      guest_count: guests.error ? null : (guests.count ?? null),
      vendor_count: vendors.error ? null : (vendors.count ?? null),
    };
  } catch (e) {
    console.error('[admin-delete-event] snapshot threw (non-fatal):', e);
    return null;
  }
}
