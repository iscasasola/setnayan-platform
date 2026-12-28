import type { SupabaseClient } from '@supabase/supabase-js';
import { readTwice } from './read-twice';

/**
 * THE ASK A SHOP IS ANSWERING — its booking row, for the checks around the supplier's yes.
 *
 * `event_vendors` admits no shop: read with the shop's own session it answers nothing, with no error, and a check that
 * reads it there never refuses. So the row is read with the ADMIN client, and handed back only when the shop's own
 * session shows that the ask is theirs, by the yes's own rule (`vendor_agree_to_lock`): the shop that was asked, or a
 * team member assigned to the asked card, when that card is that shop's.
 *
 * Null = not theirs: nothing is refused here, and the database still judges the yes. `ASK_UNREAD` = it could not be read,
 * asked twice (logged): a check that guards the DAY refuses on it, the others go on.
 * 🔒 tests/db/a-shop-reads-the-ask-it-answers.db.test.ts
 */
export type OwnAsk = {
  event_id: string;
  marketplace_vendor_id: string;
  service_id: string | null;
  category: string | null;
  requested_service_ids: string[] | null;
  service_time_slot_id: string | null;
  booked_quantity: number | null;
};

/** The ask could not be read. */
export const ASK_UNREAD = 'unread' as const;

const ids = (data: unknown): string[] => (Array.isArray(data) ? data.filter((v): v is string => typeof v === 'string') : []);

export async function readOwnAsk(session: SupabaseClient, eventVendorId: string, admin: SupabaseClient): Promise<OwnAsk | null | typeof ASK_UNREAD> {
  const unread = (from: string, error: unknown): typeof ASK_UNREAD => {
    console.error(`[supabase-error] lib/own-ask.ts · ${from}`, eventVendorId, error);
    return ASK_UNREAD;
  };
  const askRow = async () =>
    await admin
      .from('event_vendors')
      .select('event_id, marketplace_vendor_id, service_id, category, requested_service_ids, service_time_slot_id, booked_quantity')
      .eq('vendor_id', eventVendorId)
      .maybeSingle();
  const read = await readTwice(askRow);
  if (read.error) return unread('from:event_vendors', read.error);
  const ask = read.data as (Omit<OwnAsk, 'marketplace_vendor_id'> & { marketplace_vendor_id: string | null }) | null;
  if (!ask?.marketplace_vendor_id) return null;
  const own = ask as OwnAsk;

  const shops = await readTwice(() => session.rpc('current_vendor_profile_ids'));
  if (shops.error) return unread('rpc:current_vendor_profile_ids', shops.error);
  if (ids(shops.data).includes(own.marketplace_vendor_id)) return own;

  if (!own.service_id) return null;
  const cards = await readTwice(() => session.rpc('agent_assigned_service_ids'));
  if (cards.error) return unread('rpc:agent_assigned_service_ids', cards.error);
  if (!ids(cards.data).includes(own.service_id)) return null;
  const cardId = own.service_id;
  const card = await readTwice(() =>
    admin.from('vendor_services').select('vendor_service_id').eq('vendor_service_id', cardId).eq('vendor_profile_id', own.marketplace_vendor_id).maybeSingle(),
  );
  if (card.error) return unread('from:vendor_services', card.error);
  return card.data ? own : null;
}
