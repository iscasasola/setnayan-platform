import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { postThreadSystemLine } from '@/lib/chat-system-line.server';
import { changeOrderLine, changeOrderProposedNotice } from '@/lib/change-order-notice';
import { readChangeOrderJustRaised } from '@/lib/change-order-notice.server';
import { routes } from '@/lib/routes';

export type ShopChange = {
  eventId: string;
  eventVendorId: string;
  shop: { id: string; name: string | null };
  userId: string;
  title: string;
  description: string | null;
  /** Signed pesos: + adds to the agreed total, − takes off. */
  deltaPhp: number;
  dueDate?: string | null;
  /** The guest count this change was made for; absent for any other change. */
  guestCount?: number;
};

/**
 * 🧾 The shop asks the couple to change an agreed total: the ONE way in, for "Propose a change" and for a change in the
 * guest count. The row waits as `proposed`, the chat keeps one line and the couple is told. Nothing moves until they say
 * yes (`accept_change_order`). `supabase` is the SHOP'S session: the row policies decide who may ask.
 */
export async function raiseShopChangeOrder(supabase: SupabaseClient, c: ShopChange): Promise<{ error: { message: string; code?: string } | null }> {
  const { error } = await supabase.from('vendor_change_orders').insert({
    event_vendor_id: c.eventVendorId,
    event_id: c.eventId,
    vendor_profile_id: c.shop.id,
    raised_by: 'vendor',
    title: c.title.trim().slice(0, 120),
    description: c.description,
    delta_amount_php: c.deltaPhp,
    proposed_due_date: c.dueDate ?? null,
    status: 'proposed',
    proposed_by_user_id: c.userId,
    ...(c.guestCount === undefined ? {} : { guest_count: c.guestCount }),
  });
  if (error) return { error };

  // Tell the couple a change order awaits their okay (best-effort).
  try {
    const admin = createAdminClient();
    const { data: members } = await admin.from('event_members').select('user_id').eq('event_id', c.eventId).eq('member_type', 'couple');
    // Its OWN type since 2026-10-10 — it moves what the couple owes, so it has its own label and names its figure. In-app
    // only (owner 2026-10-11). The figure is read back off the row, never taken from the caller.
    const row = await readChangeOrderJustRaised(admin, { eventVendorId: c.eventVendorId, raisedByUserId: c.userId });
    await postThreadSystemLine(admin, { eventId: c.eventId, vendorProfileId: c.shop.id, body: changeOrderLine('asked', row, c.title) });
    const notice = changeOrderProposedNotice({ from: 'supplier', supplierName: c.shop.name?.trim() || 'A supplier', row, typedTitle: c.title });
    for (const m of members ?? []) {
      if (!m.user_id) continue;
      await emitNotification({
        userId: m.user_id,
        type: c.guestCount === undefined ? 'change_order_proposed' : 'pax_surcharge_changed',
        title: notice.title,
        body: notice.body,
        relatedUrl: `${routes.dashboard.vendors.workspace(c.eventId, c.eventVendorId)}?tab=payments`,
      });
    }
  } catch (e) {
    console.error('[raiseShopChangeOrder] couple notify failed:', e);
  }
  return { error: null };
}
