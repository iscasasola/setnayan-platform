/**
 * 💬 THE NEWEST LINE SOMEBODY ELSE WROTE, one per chat: the row every unread rule here asks for
 * (`count_unread_message_threads()` — a message from someone else, newer than my marker).
 *
 * Asked chat by chat inside one request (`limit 1` on the embedded lines), so a busy chat never takes a quiet one's
 * place. A list of the newest few hundred lines of all chats together did: past that number a quiet chat's waiting
 * line was not in it, and nothing said so.
 *
 * It runs as the reader: a line they may not read is never the one returned. A NULL sender (a Setnayan line) is nobody
 * else's, as in the SQL. A chat with no such line is simply absent; a refused read is `error`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readInChunks } from '@/lib/read-all-pages';

export type LineFromOthers = { thread_id: string; sender_user_id: string; body: string | null; created_at: string };

export async function readNewestLineFromOthers(
  supabase: SupabaseClient,
  userId: string,
  threadIds: readonly string[],
): Promise<{ rows: LineFromOthers[]; error: { message: string } | null }> {
  const read = await readInChunks<{ thread_id: string; lines: Omit<LineFromOthers, 'thread_id'>[] | null }>(threadIds, (part) =>
    supabase
      .from('chat_threads')
      .select('thread_id, lines:chat_messages!chat_messages_thread_id_fkey(sender_user_id, body, created_at)')
      .in('thread_id', part)
      .not('lines.sender_user_id', 'is', null)
      .neq('lines.sender_user_id', userId)
      .order('created_at', { referencedTable: 'lines', ascending: false })
      .limit(1, { referencedTable: 'lines' }),
  );
  if (read.error) return { rows: [], error: read.error };
  return { rows: read.rows.flatMap((t) => (t.lines ?? []).map((line) => ({ thread_id: t.thread_id, ...line }))), error: null };
}
