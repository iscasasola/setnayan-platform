/**
 * WHO WRITES IN A SUPPLIER'S CHAT, on the hosts' side: the hosts, their coordinator, and a helper whose Suppliers the
 * hosts set to Edit. A view-only helper reads. The rule is the database's (`chat_may_write`, asked by every write in the
 * chat); the screens ask it here so they do not draw a box that would be refused.
 *
 * A question that did not get an answer draws the box as before: a host must never lose it to a dropped connection.
 */
export const CHAT_IS_READ_ONLY = 'You can read this chat, but not write in it. The hosts can let you, by setting Suppliers to Edit for you.';
/** The same, for a shop role that reads its clients' chats: the shop decides that, not the hosts. */
export const SHOP_SEAT_ONLY_READS = 'You can read this chat. Your role doesn’t write in it.';

type RightClient = {
  rpc: (fn: string, args: Record<string, string>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export async function mayWriteInChat(client: unknown, threadId: string): Promise<boolean> {
  const { data, error } = await (client as RightClient).rpc('chat_may_write', { p_thread_id: threadId });
  if (error) {
    console.error('[supabase-error] chat-write-right · rpc:chat_may_write', error.message ?? error);
    return true;
  }
  return data !== false;
}
