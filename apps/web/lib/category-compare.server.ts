import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';

/**
 * The two facts S8 (Compare in a category) needs that the Suppliers page does
 * not already read, in ONE batched pair for every shop on My list:
 *   · the latest live quote's "good until" + its title (`vendor_proposals`, the couple's own session —
 *     the same row the chat's pinned quote reads, `readChatPinFacts`);
 *   · the reply-time inputs (`vendor_activity_stats`, the public aggregate the marketplace card reads).
 * A refused read is 'unread' for every shop it covered — the screen says "Couldn't read", never "—".
 */
export type CompareReads = {
  quotes: Map<string, { validUntil: string | null; title: string | null }> | 'unread';
  replies:
    | Map<string, { avgResponseMinutes: number | null; repliedThreadCount: number | null; lastActiveAt: string | null }>
    | 'unread';
};

export async function readCompareFacts(
  supabase: SupabaseClient,
  admin: SupabaseClient,
  eventId: string,
  profileIds: readonly string[],
): Promise<CompareReads> {
  if (profileIds.length === 0) return { quotes: new Map(), replies: new Map() };
  const ids = [...new Set(profileIds)];
  const [q, r] = await Promise.all([
    supabase
      .from('vendor_proposals')
      .select('vendor_profile_id, title, valid_until, created_at')
      .eq('event_id', eventId)
      .in('vendor_profile_id', ids)
      .in('status', ['sent', 'viewed', 'accepted'])
      .order('created_at', { ascending: false }),
    admin
      .from('vendor_activity_stats')
      .select('vendor_profile_id, avg_response_minutes, replied_thread_count, last_active_at')
      .in('vendor_profile_id', ids),
  ]);
  let quotes: CompareReads['quotes'];
  if (q.error) {
    logQueryError('categoryCompare.quotes', q.error, { event_id: eventId }, 'graceful_degrade');
    quotes = 'unread';
  } else {
    quotes = new Map();
    // Newest first: the first row per shop is their live quote.
    for (const row of (q.data ?? []) as Array<{ vendor_profile_id: string; title: string | null; valid_until: string | null }>) {
      if (!quotes.has(row.vendor_profile_id)) quotes.set(row.vendor_profile_id, { validUntil: row.valid_until, title: row.title });
    }
  }
  let replies: CompareReads['replies'];
  if (r.error) {
    logQueryError('categoryCompare.replies', r.error, { event_id: eventId }, 'graceful_degrade');
    replies = 'unread';
  } else {
    replies = new Map();
    for (const row of (r.data ?? []) as Array<{
      vendor_profile_id: string;
      avg_response_minutes: number | null;
      replied_thread_count: number | null;
      last_active_at: string | null;
    }>) {
      replies.set(row.vendor_profile_id, {
        avgResponseMinutes: row.avg_response_minutes,
        repliedThreadCount: row.replied_thread_count,
        lastActiveAt: row.last_active_at,
      });
    }
  }
  return { quotes, replies };
}
