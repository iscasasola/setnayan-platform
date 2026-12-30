import 'server-only';

import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { readEventGroups, readGroupHead, type GroupListRow } from '@/lib/chat-groups';
import { logQueryError } from '@/lib/supabase/error-detect';

/** Addresses asked in one read. */
const SLICE = 150;

/**
 * 💬 THE GROUP CHATS A HOST PUT THIS PERSON IN AS A SUPPLIER, for everybody of a shop: the owner, a manager, an Account
 * Manager, a Helper. They stand on top of the shop's Chats; a notice alone was the only way in, and it scrolls away. A
 * role without clients (Event Crew, Marketing) has these and no client's chat, and the envelope stands only when there
 * is one. A group of an event they host or attend is not listed: it is not the
 * shop's. Who is in a group is the database's answer (`chat_group_head`). Null = a read failed, never "no groups".
 */
export const readMyShopGroups = cache(async (): Promise<GroupListRow[] | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('current_thread_ids');
  if (error || !Array.isArray(data)) {
    logQueryError('readMyShopGroups (current_thread_ids)', error ?? { message: 'no list' }, {}, 'graceful_degrade');
    return null;
  }
  // The ids are every chat they are in; a coordinator's are mostly suppliers' chats. A session reads those rows and never
  // a group's (`chat_threads_groups_read_through_functions`), so what does not come back is a group.
  const ids = data as string[];
  const slices = Array.from({ length: Math.ceil(ids.length / SLICE) }, (_, i) => ids.slice(i * SLICE, (i + 1) * SLICE));
  const suppliers = await Promise.all(slices.map((s) => supabase.from('chat_threads').select('thread_id').in('thread_id', s)));
  const refused = suppliers.find((r) => r.error)?.error;
  if (refused) {
    logQueryError('readMyShopGroups (chat_threads)', refused, {}, 'graceful_degrade');
    return null;
  }
  const notGroups = new Set(suppliers.flatMap((r) => (r.data ?? []) as { thread_id: string }[]).map((r) => r.thread_id));
  const heads = await Promise.all(ids.filter((id) => !notGroups.has(id)).map((id) => readGroupHead(supabase, id)));
  if (heads.includes('unread')) return null;
  const mine = heads.flatMap((h) => (h && h !== 'unread' && h.my_kind === 'supplier' && h.is_member ? [h] : []));
  if (mine.length === 0) return [];
  const lists = await Promise.all([...new Set(mine.map((h) => h.event_id))].map((id) => readEventGroups(supabase, id)));
  if (lists.includes(null)) return null;
  const inside = new Set(mine.map((h) => h.thread_id));
  return lists
    .flatMap((l) => l ?? [])
    .filter((g) => inside.has(g.thread_id))
    .sort((a, b) => (b.last_at ?? '').localeCompare(a.last_at ?? ''));
});
