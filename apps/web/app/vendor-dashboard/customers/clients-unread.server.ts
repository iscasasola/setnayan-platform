import type { SupabaseClient } from '@supabase/supabase-js';
import { readInChunks } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readNewestLineFromOthers } from '@/lib/newest-line-from-others';
import { bookedEventIdsOf } from '@/lib/new-inquiry';
import { clientsUnreadOf, type ClientsUnread, type UnreadMessageRow, type UnreadThreadRow } from './clients-unread';

/**
 * 💬 CLIENTS › UNREAD — which of the shop's chats hold a message this person has not read (five tabs, owner 1 Dec 2026:
 * "Clients opens on Unread … opening the row reads it and the client drops back to its date group").
 *
 * 🔑 THE NAV'S RULE, NOT A SECOND ONE. The nav badge counts `count_unread_message_threads()` (the RPC): a thread is
 * unread when a message from SOMEONE ELSE, sent to me or to everyone, is newer than my `chat_thread_reads.last_read_at`
 * (never opened = the epoch). This read asks exactly that of the shop's own threads, in two batched reads — the read
 * markers, and each thread's newest message from others — so the group's rows and the Clients cell's number answer one question.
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
    // One line per chat, so a busy chat never hides a quiet one.
    readNewestLineFromOthers(supabase, userId, ids),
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
    messages.rows satisfies UnreadMessageRow[],
    { threads: shopThreads, bookedEventIds: booked },
  );
}
