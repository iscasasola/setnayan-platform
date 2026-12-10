import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { computeConciergeExpiry, isLongEngagement, type ConciergeStatus } from '@/lib/concierge';
import { emitNotification } from '@/lib/notification-emit';
import { routes } from '@/lib/routes';

/**
 * Setnayan AI (TODAYS_FOCUS, `concierge_complete`): switch it on for an event — ONLY for a PAID order.
 *
 * 🔒 Server-only, and never a server action. The one caller is the paid-order activation map
 * (`lib/sku-activation.ts`, `concierge_complete`), which runs after a payment is approved (admin approval, Maya,
 * the App Store). It used to be an exported action in a `'use server'` file, which any couple member could call
 * directly. The `events.concierge_*` columns are also service-role-only at the database (migration
 * `*_events_concierge_columns_service_role_only.sql`).
 *
 * Wedding-anchored expiry (legacy formula, lib/concierge.ts `computeConciergeExpiry`):
 *   expires = LEAST(GREATEST(wedding_date + 30d, activated_at + 12mo), activated_at + 24mo)
 * The first activation stamps the anchor; a later purchase keeps it.
 */
export async function activateConciergeForPaidOrder(
  admin: SupabaseClient,
  input: { eventId: string; orderId: string },
): Promise<{ status: 'activated' | 'enforcement_blocked' | 'not_paid'; expiresAt?: string }> {
  // The order must exist, be paid, be for THIS event and be the Setnayan AI SKU.
  const { data: order, error: orderErr } = await admin
    .from('orders')
    .select('user_id, event_id, status, service_key')
    .eq('order_id', input.orderId)
    .maybeSingle();
  if (orderErr) throw new Error(orderErr.message);
  const o = order as { user_id: string | null; event_id: string | null; status: string; service_key: string } | null;
  if (!o || o.event_id !== input.eventId || !orderStatusEntitles(o.status) || o.service_key !== 'concierge_complete') {
    return { status: 'not_paid' };
  }
  const userId = o.user_id;

  // Enforcement gate — full_banned blocks activation.
  if (userId) {
    const { data: userRow, error: userErr } = await admin
      .from('users')
      .select('concierge_enforcement_level')
      .eq('user_id', userId)
      .maybeSingle();
    if (userErr) throw new Error(userErr.message);
    if ((userRow as { concierge_enforcement_level?: string } | null)?.concierge_enforcement_level === 'full_banned') {
      return { status: 'enforcement_blocked' };
    }
  }

  const { data: eventRow, error: eventErr } = await admin
    .from('events')
    .select('event_date, concierge_activated_at, concierge_long_engagement_advised_at')
    .eq('event_id', input.eventId)
    .maybeSingle();
  if (eventErr) throw new Error(eventErr.message);
  const ev = eventRow as {
    event_date: string | null;
    concierge_activated_at: string | null;
    concierge_long_engagement_advised_at: string | null;
  } | null;

  const now = new Date();
  const weddingDate = ev?.event_date ? new Date(ev.event_date) : null;
  const activatedAt = ev?.concierge_activated_at ? new Date(ev.concierge_activated_at) : now;
  const expiresAt = computeConciergeExpiry(activatedAt, weddingDate);

  const updatePayload: Record<string, unknown> = {
    concierge_status: 'active' satisfies ConciergeStatus,
    concierge_tier: 'complete',
    concierge_activated_at: ev?.concierge_activated_at ?? now.toISOString(),
    concierge_expires_at: expiresAt.toISOString(),
  };

  const longEngagement = isLongEngagement(activatedAt, weddingDate) && !ev?.concierge_long_engagement_advised_at;
  if (longEngagement) updatePayload['concierge_long_engagement_advised_at'] = now.toISOString();

  const { error } = await admin.from('events').update(updatePayload).eq('event_id', input.eventId);
  if (error) throw new Error(error.message);

  if (userId) {
    if (longEngagement && weddingDate) {
      void emitNotification({
        userId,
        type: 'chat_message',
        title: 'Setnayan AI — long-engagement advisory',
        body: `Your wedding is more than 24 months away. Setnayan AI runs for up to 24 months from your purchase date — you'll have ~${monthsBetween(expiresAt, weddingDate)} months between expiry and your wedding day. Re-purchase closer to the date to keep the daily planner running through to the wedding.`,
        relatedUrl: routes.dashboard.detail(input.eventId),
      });
    }
    void emitNotification({
      userId,
      type: 'order_paid',
      title: 'Setnayan AI active',
      body: "Setnayan AI is now active on your event. Open your dashboard to see today's recommended step.",
      relatedUrl: routes.dashboard.detail(input.eventId),
    });
  }

  try {
    revalidatePath(`/dashboard/${input.eventId}`, 'layout');
  } catch {
    // Outside a request (a webhook, a test) there is no cache to revalidate.
  }
  return { status: 'activated', expiresAt: expiresAt.toISOString() };
}

/** Paid, fulfilled, or waived by an admin (`waived_*`, set only by the console). Pending or refunded never entitles. */
export function orderStatusEntitles(status: string | null | undefined): boolean {
  return status === 'paid' || status === 'fulfilled' || (typeof status === 'string' && status.startsWith('waived_'));
}

function monthsBetween(later: Date, earlier: Date): number {
  return Math.max(0, Math.round((later.getTime() - earlier.getTime()) / (30 * 86_400_000)));
}
