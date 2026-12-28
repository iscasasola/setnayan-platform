import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 📅 THE SHOP'S DAYS, READ BY WHOEVER WORKS THERE — booked, closed and held (`shop_booked_days` · `shop_closed_days` ·
 * `shop_held_days`). The tables answer the owner alone (bookings) or the owner and managers (closures, holds), and a
 * filtered row comes back as "nothing", so the rest of the team read a taken day as free. The functions answer every
 * live seat, keep a client's name and event with the people that client opens for, and REFUSE anybody else.
 *
 * `refine` adds the filters, order and window; every column it names stands on both the function and the table.
 * On a database without the functions yet, the tables answer as before.
 */
const READS = {
  booked: { fn: 'shop_booked_days', table: 'vendor_schedule_pool_bookings' },
  closed: { fn: 'shop_closed_days', table: 'vendor_calendar_blocks' },
  held: { fn: 'shop_held_days', table: 'vendor_calendar_day_states' },
} as const;

// The two builders share their filters but not a type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;
export type ShopDaysAnswer = { data: unknown[] | null; error: { message: string; code?: string } | null; count: number | null };

export async function readShopDays(
  client: SupabaseClient,
  what: keyof typeof READS,
  vendorProfileId: string,
  columns: string,
  refine: (q: Query) => Query = (q) => q,
): Promise<ShopDaysAnswer> {
  const { fn, table } = READS[what];
  const res = (await refine(
    client.rpc(fn, { p_vendor_profile_id: vendorProfileId }, { count: 'exact', get: true }).select(what === 'booked' ? `${columns}, takes_seat` : columns),
  )) as ShopDaysAnswer;
  if (res.error?.code !== 'PGRST202') return res;
  const before = client.from(table).select(columns, { count: 'exact' }).eq('vendor_profile_id', vendorProfileId);
  return (await refine(what === 'booked' ? before.is('released_at', null) : before)) as ShopDaysAnswer;
}
