import type { SupabaseClient } from '@supabase/supabase-js';

/** One chat's newest line, as the signed-in reader may read it. */
export type ChatLastLine = { thread_id: string; sender_role: string; sender_user_id: string | null; body: string; created_at: string };

/** The function is not in this database yet (PostgREST · Postgres). */
const NOT_THERE = new Set(['PGRST202', '42883']);

/**
 * 💬 THE LAST LINE OF EACH CHAT, for every list of chats: one row per chat, newest first (`chat_last_lines`). It runs as
 * the reader, so a line they may not read is never the one shown. The lists used to read the newest 600 lines of all
 * their chats together, so one busy chat could leave the quiet ones without their last line.
 *
 * Until the function is in the database, the old read answers. A failed read stays a failed read.
 */
export async function readChatLastLines(
  supabase: SupabaseClient,
  threadIds: readonly string[],
): Promise<{ data: ChatLastLine[]; error: { message: string; code?: string } | null }> {
  if (threadIds.length === 0) return { data: [], error: null };
  const { data, error } = await supabase.rpc('chat_last_lines', { p_thread_ids: [...threadIds] });
  if (!error) return { data: (data ?? []) as ChatLastLine[], error: null };
  if (!NOT_THERE.has(error.code ?? '')) return { data: [], error };
  const old = await supabase
    .from('chat_messages')
    .select('thread_id, sender_role, sender_user_id, body, created_at')
    .in('thread_id', [...threadIds])
    .order('created_at', { ascending: false })
    .limit(600);
  return { data: (old.data ?? []) as ChatLastLine[], error: old.error };
}
