import 'server-only';

import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { readEventGroups, readGroupHead, type GroupListRow } from '@/lib/chat-groups';
import { logQueryError } from '@/lib/supabase/error-detect';

/** A person of a shop is in a few groups at most; more than this is not read for a door. */
const GROUPS_CAP = 24;

/**
 * 💬 THE GROUP CHATS A HOST PUT THIS PERSON IN AS A SUPPLIER. A role without clients (Event Crew, Marketing) opens no
 * client's chat, but a host who adds them to a group writes to them: these groups are what their Chats page lists, and
 * the envelope stands only when there is one. A group of an event they host or attend is not listed: it is not the
 * shop's. Who is in a group is the database's answer (`chat_group_head`). Null = a read failed, never "no groups".
 */
export const readMyShopGroups = cache(async (): Promise<GroupListRow[] | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('current_thread_ids');
  if (error || !Array.isArray(data)) {
    logQueryError('readMyShopGroups (current_thread_ids)', error ?? { message: 'no list' }, {}, 'graceful_degrade');
    return null;
  }
  const heads = await Promise.all((data as string[]).slice(0, GROUPS_CAP).map((id) => readGroupHead(supabase, id)));
  if (heads.includes('unread')) return null;
  const mine = heads.flatMap((h) => (h && h !== 'unread' && h.my_kind === 'supplier' && h.is_member ? [h] : []));
  if (mine.length === 0) return [];
  const lists = await Promise.all([...new Set(mine.map((h) => h.event_id))].map((id) => readEventGroups(supabase, id)));
  if (lists.includes(null)) return null;
  const ids = new Set(mine.map((h) => h.thread_id));
  return lists
    .flatMap((l) => l ?? [])
    .filter((g) => ids.has(g.thread_id))
    .sort((a, b) => (b.last_at ?? '').localeCompare(a.last_at ?? ''));
});
