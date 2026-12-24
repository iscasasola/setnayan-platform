import type { SupabaseClient } from '@supabase/supabase-js';
import { orderTotalShown } from '@/lib/orders';
import { getEffectiveVatRatePct } from '@/lib/platform-settings';
import { awaitsReply, isToInvite } from '@/lib/guest-roster-view';

export type ActivityItem = {
  id: string;
  at: string;
  description: string;
  href: string;
};

type Row = Pick<ActivityItem, 'id' | 'at' | 'description' | 'href'>;

/** The feed plus WHICH of its four sources could not be read (A2-B9: a refused read is never "nothing happened"). */
export type ActivityRead = {
  items: ActivityItem[];
  /** The sources that were refused, in the couple's words. Empty = every source was read. */
  refused: string[];
};

export async function fetchEventActivity(
  supabase: SupabaseClient,
  eventId: string,
  limit: number,
): Promise<ActivityItem[]> {
  return (await fetchEventActivityMeasured(supabase, eventId, limit)).items;
}

export async function fetchEventActivityMeasured(
  supabase: SupabaseClient,
  eventId: string,
  limit: number,
): Promise<ActivityRead> {
  const perSource = Math.min(Math.max(limit, 20), 200);

  const [guestsRes, vendorsRes, ordersRes, blocksRes, vatRatePct] = await Promise.all([
    supabase
      .from('guests')
      .select('guest_id, first_name, last_name, rsvp_status, created_at, updated_at, role, entry_source, passed_away, invitation_sent_at, plus_one_of_guest_id, plus_one_name_confirmed_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(perSource),
    supabase
      .from('event_vendors')
      .select('vendor_id, vendor_name, category, status, created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(perSource),
    supabase
      .from('orders')
      .select('order_id, description, status, service_key, requested_total_php, created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(perSource),
    supabase
      .from('event_schedule_blocks')
      .select('block_id, label, start_at, created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(perSource),
    getEffectiveVatRatePct(supabase),
  ]);

  const rows: Row[] = [];

  for (const g of guestsRes.data ?? []) {
    const name = [g.first_name, g.last_name].filter(Boolean).join(' ').trim() || 'Guest';
    // 🔑 "Awaiting RSVP" is "No reply" — `awaitsReply`, invited guests who have not replied (owner 2026-12-02,
    // "invited guests only everywhere"); a guest still to invite says so (`isToInvite`), never "awaiting RSVP".
    const facts = g as unknown as Parameters<typeof awaitsReply>[0] & Parameters<typeof isToInvite>[0];
    const rsvp =
      g.rsvp_status === 'pending'
        ? awaitsReply(facts) ? 'awaiting RSVP' : isToInvite(facts) ? 'to invite' : ''
      : g.rsvp_status === 'attending' ? 'confirmed attending'
      : g.rsvp_status === 'declined' ? 'declined'
      : g.rsvp_status ?? '';
    rows.push({
      id: `guest-${g.guest_id}`,
      at: g.created_at,
      description: rsvp ? `${name} added · ${rsvp}` : `${name} added`,
      href: `/dashboard/${eventId}/guests/${g.guest_id}`,
    });
  }

  for (const v of vendorsRes.data ?? []) {
    rows.push({
      id: `vendor-${v.vendor_id}`,
      at: v.created_at,
      description: `Supplier added · ${v.vendor_name} (${v.category})`,
      href: `/dashboard/${eventId}/vendors`,
    });
  }

  for (const o of ordersRes.data ?? []) {
    const peso = formatPeso(orderTotalShown({ service_key: o.service_key, requested_total_php: o.requested_total_php }, vatRatePct));
    rows.push({
      id: `order-${o.order_id}`,
      at: o.created_at,
      description: `Order placed · ${o.description}${peso ? ` · ${peso}` : ''}`,
      href: `/dashboard/${eventId}/orders`,
    });
  }

  for (const b of blocksRes.data ?? []) {
    rows.push({
      id: `block-${b.block_id}`,
      at: b.created_at,
      description: `Schedule added · ${b.label}`,
      href: `/dashboard/${eventId}/schedule`,
    });
  }

  rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  const refused: string[] = [];
  if (guestsRes.error) refused.push('guests');
  if (vendorsRes.error) refused.push('suppliers');
  if (ordersRes.error) refused.push('orders');
  if (blocksRes.error) refused.push('schedule');
  return { items: rows.slice(0, limit), refused };
}

function formatPeso(value: number | null): string | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return `₱${n.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
}

export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const ms = now.getTime() - new Date(iso).getTime();
  if (ms < 60_000) return 'just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
  if (ms < 7 * 86_400_000) return `${Math.floor(ms / 86_400_000)}d ago`;
  return new Date(iso).toLocaleDateString();
}
