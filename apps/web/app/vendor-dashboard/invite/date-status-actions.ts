'use server';

import { blockClosesDay, NOT_AVAILABLE_COLUMNS, notAvailableShapeOf, notAvailableWindowFilter } from '@/lib/not-available';
import { readRefusedCards } from '@/lib/agreed-full-days.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShopDays } from '@/lib/shop-days-read';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';

/**
 * Advisory calendar status for a single date on the vendor's OWN book — powers
 * the Locked QR date field's availability read (owner 2026-07-02: "sight if the
 * event date is available / whitelist / waitlist / blocked already").
 *
 * Composes four cheap, RLS-scoped reads that mirror the /vendor-dashboard/calendar
 * model (the 6-state taxonomy in lib/vendor-schedule.ts):
 *   • vendor_calendar_blocks        → blocked (a manual block/closed date)
 *   • vendor_calendar_day_states    → locked / whitelist (the two stored states)
 *   • vendor_schedule_pool_bookings → booked count (live, released_at IS NULL)
 *   • vendor_date_waitlist          → waitlist count (pending couples)
 *
 * Org-wide (any pool) and purely ADVISORY — the caller never hard-blocks issuing
 * (the vendor is recording a deal they already closed). Fail-soft to a
 * clean/empty status so the form never breaks on a read error.
 *
 * Return type is inferred by callers via `Awaited<ReturnType<...>>` — no type is
 * exported (a 'use server' file may only export async functions).
 */
export async function resolveVendorDateStatus(dateIso: string): Promise<{
  blocked: boolean;
  blockLabels: string[];
  locked: boolean;
  whitelist: boolean;
  bookedCount: number;
  waitlistCount: number;
  /** Part of the calendar did not answer: the date is never called available on it. */
  unread: boolean;
}> {
  const empty = {
    blocked: false,
    blockLabels: [] as string[],
    locked: false,
    whitelist: false,
    bookedCount: 0,
    waitlistCount: 0,
    unread: false,
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return empty;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return empty;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return empty;
  const vendorProfileId = (profile as { vendor_profile_id: string }).vendor_profile_id;

  const [refused, blocksRes, dayStatesRes, bookingsRes, waitlistRes] = await Promise.all([
    // 🔢 Full from the yes on, before a first payment (`lib/agreed-full-days.ts`).
    readRefusedCards(createAdminClient(), { vendorProfileId, from: dateIso, to: dateIso }),
    // Manila day (+08 — the window was UTC before 2026-10-14), and every block that can touch it: a one-off
    // overlapping it or a REPEAT that began before it (`lib/not-available.ts`). The rule picks below.
    readShopDays(supabase, 'closed', vendorProfileId, `block_label, blocked_at, blocked_until, ${NOT_AVAILABLE_COLUMNS}`, (q) =>
      q
        .lte('blocked_at', `${dateIso}T23:59:59+08:00`)
        .or(notAvailableWindowFilter(`${dateIso}T00:00:00+08:00`))
        .limit(50),
    ),
    readShopDays(supabase, 'held', vendorProfileId, 'day_state', (q) => q.eq('state_date', dateIso)),
    readShopDays(supabase, 'booked', vendorProfileId, 'pool_booking_id', (q) => q.eq('booked_date', dateIso)),
    supabase
      .from('vendor_date_waitlist')
      .select('requested_date', { count: 'exact', head: true })
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'pending')
      .eq('requested_date', dateIso),
  ]);

  const blockLabels = ((blocksRes.data ?? []) as { block_label: string; blocked_at: string; blocked_until: string }[])
    // Only a block that CLOSES the day says it is blocked — a morning Mass leaves the day open.
    .filter((b) => blockClosesDay(notAvailableShapeOf(b), dateIso))
    .slice(0, 5)
    .map((b) => b.block_label)
    .filter(Boolean);
  const dayStates = ((dayStatesRes.data ?? []) as { day_state: string }[]).map(
    (d) => d.day_state,
  );

  const failed = [blocksRes, dayStatesRes, bookingsRes].filter((r) => r.error);
  for (const r of failed) logQueryError('resolveVendorDateStatus', r.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');

  return {
    blocked: blockLabels.length > 0,
    blockLabels,
    locked: dayStates.includes('locked'),
    whitelist: dayStates.includes('whitelist'),
    bookedCount: Math.max((bookingsRes.data ?? []).length, refused?.byDay.has(dateIso) ? 1 : 0),
    waitlistCount: waitlistRes.count ?? 0,
    unread: failed.length > 0 || refused === null,
  };
}
