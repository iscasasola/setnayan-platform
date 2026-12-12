import 'server-only';
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { BOOKING_FEE, type BookingFeeSchedule } from '@/lib/booking-fee';
import { GLOBAL_SETTINGS_TAGS, rememberedGlobalRead } from '@/lib/global-settings-cache';
import { maxPaymentPhpOrDefault } from '@/lib/max-payment';

type BookingFeeRow = {
  booking_fee_rate_pct?: number | string | null;
  booking_fee_tail_rate_pct?: number | string | null;
  booking_fee_tier1_limit_php?: number | string | null;
  booking_fee_cap_php?: number | string | null;
  booking_fee_min_php?: number | string | null;
  booking_fee_new_client_free_months?: number | string | null;
  max_payment_php?: number | string | null;
};

/**
 * The LIVE vendor booking-fee schedule — the owner's three numbers, read from
 * `platform_settings`.
 *
 * ⚖ OWNER RULING 2026-08-28: the 5%, the ₱100,000 threshold and the 1% are his
 * to set, from /admin/pricing → "Vendor booking fee".
 *
 * 🔑 THIS IS THE *DISPLAY* HALF. The AUTHORITATIVE arithmetic is
 * `public.booking_fee_centavos()` in SQL — every charge is computed there, by
 * the RPC, and nothing on this side decides what a vendor is billed. What this
 * function exists for is to stop the two halves from DISAGREEING out loud: the
 * vendor's money document quotes the schedule in words, and a sentence composed
 * from stale code constants on a bill computed from live settings is exactly
 * the defect 20271013349208 was written to close, one level up.
 *
 * ⚠ FAILS TOWARD THE LOCKED DEFAULT, NEVER TOWARD FREE. An unreadable settings
 * row returns `BOOKING_FEE` — the owner-locked 2026-07-25 taper — so a
 * transient read error degrades to today's schedule rather than to a zero fee
 * or a thrown page. `platform_settings` is a singleton at id = 1.
 *
 * ⚖ The minimum is read too (owner 2026-12-09: "make it a setting beside the
 * other four") — `booking_fee_min_php`, the column the SQL twins floor at.
 */
export async function getBookingFeeSchedule(
  admin: SupabaseClient,
): Promise<BookingFeeSchedule> {
  try {
    // 🧊 Remembered across requests (`lib/global-settings-cache.ts`, 2026-10-20): the three
    // numbers are the same for every reader, and this read was the single busiest request
    // prod's gateway logged against `platform_settings` (~1,900 a day). The owner's only
    // writer (`saveBookingFeeSchedule`, app/admin/pricing/price-control-actions.ts) clears
    // the tag in the same action, so a new rate is quoted on the next page.
    // ⛔ A refused read THROWS inside, so it is never remembered, and lands on the locked
    // default below for this page only — as before.
    const data = await rememberedGlobalRead('platform_settings-booking-fee-v4', GLOBAL_SETTINGS_TAGS.platformSettings, async () => {
      const res = await admin
        .from('platform_settings')
        .select(
          'booking_fee_rate_pct, booking_fee_tail_rate_pct, booking_fee_tier1_limit_php, booking_fee_cap_php, booking_fee_min_php, max_payment_php, booking_fee_new_client_free_months',
        )
        .eq('id', 1)
        .maybeSingle();
      // ⚠ Supabase RESOLVES with `{ error }`; it does not throw. A `catch` alone
      // would never see a refused read, so the error is checked explicitly.
      if (res.error) throw res.error;
      return (res.data ?? null) as BookingFeeRow | null;
    });

    if (!data) return BOOKING_FEE;

    const row = data;

    return {
      rate: pctToFraction(row.booking_fee_rate_pct, BOOKING_FEE.rate),
      tailRate: pctToFraction(row.booking_fee_tail_rate_pct, BOOKING_FEE.tailRate),
      tier1LimitPhp: positiveOr(
        row.booking_fee_tier1_limit_php,
        BOOKING_FEE.tier1LimitPhp,
      ),
      // THE MINIMUM (owner 2026-12-09) — `booking_fee_min_php`, the same column `booking_fee_centavos` floors at.
      minPhp: positiveOr(row.booking_fee_min_php, BOOKING_FEE.minPhp),
      // THE LOCK (owner 2026-11-20) — `booking_fee_cap_php`, the same column `booking_fee_centavos` reads.
      capPhp: positiveOr(row.booking_fee_cap_php, BOOKING_FEE.capPhp as number),
      // THE NEW-CLIENT FREE WINDOW (owner 2026-11-16) — the column `booking_fee_new_client_window_covers` reads. No
      // fallback number: unread or nonsense leaves it absent, and the words then name no months.
      ...wholeMonths(row.booking_fee_new_client_free_months),
      // ⚖ The ceiling (owner 2026-11-17) — the one admin setting every payment
      // to Setnayan is bounded by; the SQL mirror reads the same column.
      maxPhp: maxPaymentPhpOrDefault(row.max_payment_php),
    };
  } catch {
    return BOOKING_FEE;
  }
}

/**
 * A stored PERCENT (5.00) as the FRACTION the arithmetic uses (0.05).
 *
 * ⚠ The database stores a percent and the pure functions take a fraction. That
 * is a factor of 100 between two numbers that both look like "the rate", so the
 * conversion lives in exactly one place rather than at each call site.
 * A NULL / non-finite / out-of-range value falls back rather than producing a
 * nonsense rate; 0 is legal (a waived fee) and is preserved.
 */
function pctToFraction(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) return fallback;
  return n / 100;
}

/** A stored whole number of months, or nothing at all — never a default (see `BookingFeeSchedule.newClientFreeMonths`). */
function wholeMonths(raw: unknown): { newClientFreeMonths?: number } {
  if (raw == null || raw === '') return {};
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? { newClientFreeMonths: n } : {};
}

/** A stored peso threshold, or the fallback when it is missing / nonsense. */
function positiveOr(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return n;
}

/**
 * THE LIVE SCHEDULE FOR A PAGE THAT QUOTES IT — one read per render, or NULL.
 *
 * ⚖ Audit 2026-10-12, item 5: the public and supplier pages (`/for-suppliers`,
 * the front door, `llms.txt`, the claim page, the earnings blurb) printed the
 * CODE DEFAULT `BOOKING_FEE`, not the owner's live `platform_settings`
 * numbers. Right only while the two agree — the day the owner edits
 * /admin/pricing, those pages advertise a rate nobody is billed.
 *
 * 🔑 NULL MEANS "WE COULD NOT ASK", AND THE COPY THEN PRINTS NO RATE AT ALL —
 * never the code default dressed as today's figure. `getBookingFeeSchedule`
 * already degrades a refused READ to the locked default; this adds the case it
 * cannot catch — no service-role client to read with (a CI build with no key,
 * where `createAdminClient()` throws before the read).
 *
 * `cache()`d, so a page and its metadata resolve it once.
 */
export const getLiveBookingFeeSchedule = cache(
  async (): Promise<BookingFeeSchedule | null> => {
    try {
      return await getBookingFeeSchedule(createAdminClient());
    } catch {
      return null;
    }
  },
);
