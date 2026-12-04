import type { SupabaseClient } from '@supabase/supabase-js';
import { readInChunks } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readAllPages } from '@/lib/read-all-pages';
import { bookedEventIdsOf } from '@/lib/new-inquiry';
import { clientsUnreadOf, type ClientsUnread, type UnreadMessageRow, type UnreadThreadRow } from './clients-unread';

/**
 * 💬 CLIENTS › UNREAD — which of the shop's chats hold a message this person has not read (five tabs, owner 1 Dec 2026:
 * "Clients opens on Unread … opening the row reads it and the client drops back to its date group").
 *
 * 🔑 THE NAV'S RULE, NOT A SECOND ONE. The nav badge counts `count_unread_message_threads()` (the RPC): a thread is
 * unread when a message from SOMEONE ELSE, sent to me or to everyone, is newer than my `chat_thread_reads.last_read_at`
 * (never opened = the epoch). This read asks exactly that of the shop's own threads, in two batched reads — the read
 * markers, and the newest messages from others — so the group's rows and the Clients cell's number answer one question.
 * Opening a chat writes the marker (`markThreadRead`), so a read client leaves the group on the next visit.
 *
 * ⚠ The `notifications`-based `readUnreadChatCountsByThread` is NOT used here: a notification is never marked read
 * when the chat is opened, so a client would never leave Unread.
 *
 * Honest: a refused read is `measured: false` — the page then draws no Unread group and says it could not read, never
 * "nothing unread".
 *
 * 🔒 customers/clients-opens-on-unread.test.ts
 */
export async function readClientsUnread(
  supabase: SupabaseClient,
  userId: string,
  shopThreads: readonly UnreadThreadRow[],
): Promise<ClientsUnread> {
  const ids = [...new Set(shopThreads.map((t) => t.thread_id))];
  if (ids.length === 0) return { measured: true, threads: new Map() };
  const [reads, messages, booked] = await Promise.all([
    readInChunks(ids, (part) =>
      supabase.from('chat_thread_reads').select('thread_id, last_read_at').eq('user_id', userId).in('thread_id', part),
    ),
    readInChunks(ids, (part) =>
      supabase
        .from('chat_messages')
        .select('thread_id, sender_user_id, body, created_at')
        .in('thread_id', part)
        .not('sender_user_id', 'is', null)
        .neq('sender_user_id', userId)
        .order('created_at', { ascending: false })
        // The newest few hundred per chunk: the reducer keeps each thread's FIRST (newest) row it may see.
        .limit(600),
    ),
    // "Booked" is the badge's own: `current_vendor_booked_event_ids()`. A refused read only widens the new inquiries
    // back to "pending and unanswered" — the badge's own fallback, never a missed inquiry.
    Promise.resolve(supabase.rpc('current_vendor_booked_event_ids'))
      .then(({ data, error }) => {
        if (error) logQueryError('readClientsUnread.booked', error, { userId }, 'graceful_degrade');
        return new Set(error ? [] : bookedEventIdsOf(data));
      })
      .catch(() => new Set<string>()),
  ]);
  if (reads.error) logQueryError('readClientsUnread.reads', reads.error, { userId }, 'graceful_degrade');
  if (messages.error) logQueryError('readClientsUnread.messages', messages.error, { userId }, 'graceful_degrade');
  if (reads.error || messages.error) return { measured: false, threads: new Map() };
  return clientsUnreadOf(
    userId,
    (reads.rows ?? []) as { thread_id: string; last_read_at: string | null }[],
    (messages.rows ?? []) as UnreadMessageRow[],
    { threads: shopThreads, bookedEventIds: booked },
  );
}

/**
 * The same reader for a caller that has not read the shop's threads (the nav's Clients cell): reads them, then asks
 * `readClientsUnread`. `clientsUnreadCount(await readClientsUnreadForShop(…))` IS the Unread group's row count.
 * A refused or short threads read is `measured: false` — the cell then shows no number, never a short one.
 */
export async function readClientsUnreadForShop(
  supabase: SupabaseClient,
  userId: string,
  vendorProfileId: string,
): Promise<ClientsUnread> {
  const read = await readAllPages(async (from, to) => {
    const { data, error } = await supabase
      .from('chat_threads')
      .select('thread_id, event_id, inquiry_status, vendor_first_reply_at, created_at')
      .eq('vendor_profile_id', vendorProfileId)
      .order('created_at', { ascending: false })
      .range(from, to);
    return { rows: data, error: error?.message ?? null };
  });
  if (read.error || !read.complete) {
    logQueryError('readClientsUnreadForShop.threads', { message: read.error ?? 'incomplete' }, { userId }, 'graceful_degrade');
    return { measured: false, threads: new Map() };
  }
  return readClientsUnread(supabase, userId, read.rows as UnreadThreadRow[]);
}
