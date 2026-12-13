-- the_fee_minimum_is_an_admin_setting
-- Created via `pnpm migration:new`. Idempotent: ADD COLUMN IF NOT EXISTS · CREATE OR REPLACE FUNCTION.
--
-- ── THE RULING (owner, 9 Dec 2026; specs DECISION_LOG cb0e43d2, booking fee question 2) ─────────────────────────────
--   "The minimum: keep the amount. Make it a setting beside the other four." Until now the booking fee's minimum was
--   the only fee number not in `platform_settings`: `BOOKING_FEE.minPhp` in apps/web/lib/booking-fee.ts and a typed
--   `5000::BIGINT` / `booking_fee_php_text(50)` in the SQL twins. This moves it to ONE column, read by both halves.
--
-- ── WHAT CHANGES ────────────────────────────────────────────────────────────────────────────────────────────────────
--   1 · platform_settings + booking_fee_min_php, NOT NULL DEFAULT 50 — the amount the code charged. No fee moves.
--   2 · booking_fee_centavos and booking_fee_flat_centavos floor at the setting, not a typed 5000.
--   3 · booking_fee_schedule_summary (the bill's sentence) names the setting, not a typed 50.
--   4 · booking_fee_basis_now freezes the minimum on each new primary charge ('min_php'), beside the rates and the lock,
--      and booking_fee_centavos_on_basis floors at it. A basis stamped BEFORE this file has no 'min_php' and keeps
--      the ₱50 it was locked on — so an amendment on an old booking is priced on its own schedule, as before.
--   Writer: `saveBookingFeeSchedule` (apps/web/app/admin/pricing/price-control-actions.ts), audited. Readers: the SQL
--   above and `getBookingFeeSchedule` (apps/web/lib/booking-fee-settings.server.ts).
--
-- No new table. No RLS change: platform_settings keeps its policies. Every function below keeps its ACL
-- (CREATE OR REPLACE preserves it); the grants are restated at the end so a reader need not go looking.

BEGIN;

-- ── 1 · The setting ─────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS booking_fee_min_php NUMERIC(12, 2) NOT NULL DEFAULT 50
    CHECK (booking_fee_min_php > 0);

COMMENT ON COLUMN public.platform_settings.booking_fee_min_php IS
  'Vendor BOOKING FEE: the smallest fee any positive booking pays (PHP). Owner 2026-12-09: "keep the amount, make it a '
  'setting beside the other four" — default 50, the amount the code charged. Read by public.booking_fee_centavos / '
  'booking_fee_flat_centavos / booking_fee_schedule_summary / booking_fee_basis_now and by apps/web/lib/booking-fee.ts '
  'via getBookingFeeSchedule(). Written only by saveBookingFeeSchedule (/admin/pricing), which refuses one above '
  'booking_fee_cap_php.';

-- ── 2 · The arithmetic ──────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_centavos(p_amount_centavos BIGINT)
RETURNS BIGINT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH s AS (
    SELECT
      COALESCE((SELECT booking_fee_rate_pct        FROM public.platform_settings WHERE id = 1),   5.00) AS head_pct,
      COALESCE((SELECT booking_fee_tail_rate_pct   FROM public.platform_settings WHERE id = 1),   3.00) AS tail_pct,
      COALESCE((SELECT booking_fee_tier1_limit_php FROM public.platform_settings WHERE id = 1), 100000) AS band_php,
      COALESCE((SELECT booking_fee_min_php         FROM public.platform_settings WHERE id = 1),     50) AS min_php,
      -- The lock (20 Nov) held to the payment ceiling (17 Nov, max_payment_php): a fee is one payment.
      LEAST(COALESCE((SELECT booking_fee_cap_php   FROM public.platform_settings WHERE id = 1), 100000),
            COALESCE((SELECT max_payment_php       FROM public.platform_settings WHERE id = 1), 100000)) AS cap_php
  )
  SELECT CASE
    WHEN p_amount_centavos IS NULL OR p_amount_centavos <= 0 THEN 0::BIGINT
    ELSE LEAST(
      GREATEST(
        round(
          LEAST(p_amount_centavos, (s.band_php * 100)::BIGINT) * (s.head_pct / 100.0)
          + GREATEST(p_amount_centavos - (s.band_php * 100)::BIGINT, 0::BIGINT) * (s.tail_pct / 100.0)
        )::BIGINT,
        round(s.min_php * 100)::BIGINT  -- ⟵ 9 DEC: the minimum is the admin setting.
      ),
      round(s.cap_php * 100)::BIGINT    -- the lock. The fee never goes above it.
    )
  END
  FROM s;
$$;
COMMENT ON FUNCTION public.booking_fee_centavos(BIGINT) IS
  'Vendor Booking Fee (centavos) for a VERIFIED shop: head rate on the first band, tail rate above it, floored at '
  'booking_fee_min_php (owner 2026-12-09: a setting, default PHP 50), locked at booking_fee_cap_php (owner 2026-11-20), '
  'and never above max_payment_php (owner 2026-11-17). All the numbers come from platform_settings. Mirror of '
  'bookingFeePhp() in apps/web/lib/booking-fee.ts. Non-positive -> 0.';

CREATE OR REPLACE FUNCTION public.booking_fee_flat_centavos(p_amount_centavos BIGINT)
RETURNS BIGINT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH s AS (
    SELECT
      COALESCE((SELECT booking_fee_rate_pct FROM public.platform_settings WHERE id = 1),   5.00) AS head_pct,
      COALESCE((SELECT booking_fee_min_php  FROM public.platform_settings WHERE id = 1),     50) AS min_php,
      LEAST(COALESCE((SELECT booking_fee_cap_php FROM public.platform_settings WHERE id = 1), 100000),
            COALESCE((SELECT max_payment_php     FROM public.platform_settings WHERE id = 1), 100000)) AS cap_php
  )
  SELECT CASE
    WHEN p_amount_centavos IS NULL OR p_amount_centavos <= 0 THEN 0::BIGINT
    ELSE LEAST(
      GREATEST(round(p_amount_centavos * (s.head_pct / 100.0))::BIGINT, round(s.min_php * 100)::BIGINT),
      round(s.cap_php * 100)::BIGINT
    )
  END
  FROM s;
$$;
COMMENT ON FUNCTION public.booking_fee_flat_centavos(BIGINT) IS
  'Vendor Booking Fee (centavos) for an UNVERIFIED shop: the head rate on the WHOLE booking (no taper), floored at '
  'booking_fee_min_php (owner 2026-12-09), locked at booking_fee_cap_php (owner 2026-11-20). Mirror of '
  'unverifiedBookingFeePhp() in apps/web/lib/booking-fee.ts.';

-- ── 3 · The bill's sentence names the setting ───────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_schedule_summary()
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT public.booking_fee_pct_text(
           COALESCE((SELECT booking_fee_rate_pct FROM public.platform_settings WHERE id = 1), 5.00))
      || ' of the first '
      || public.booking_fee_php_text(
           COALESCE((SELECT booking_fee_tier1_limit_php FROM public.platform_settings WHERE id = 1), 100000))
      || ', then '
      || public.booking_fee_pct_text(
           COALESCE((SELECT booking_fee_tail_rate_pct FROM public.platform_settings WHERE id = 1), 3.00))
      || ', minimum '
      || public.booking_fee_php_text(      -- ⟵ 9 DEC: the setting, not a typed 50
           COALESCE((SELECT booking_fee_min_php FROM public.platform_settings WHERE id = 1), 50))
      || ', never more than '
      || public.booking_fee_php_text(
           LEAST(COALESCE((SELECT booking_fee_cap_php FROM public.platform_settings WHERE id = 1), 100000),
                 COALESCE((SELECT max_payment_php     FROM public.platform_settings WHERE id = 1), 100000)));
$$;

-- ── 4 · A charge is locked on the minimum it was made under ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_basis_now(p_vendor_profile_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT jsonb_build_object(
      'flat',     public.booking_fee_shop_verified_since(p_vendor_profile_id) IS NULL,
      'head_pct', COALESCE(s.booking_fee_rate_pct, 5.00),
      'tail_pct', COALESCE(s.booking_fee_tail_rate_pct, 3.00),
      'band_php', COALESCE(s.booking_fee_tier1_limit_php, 100000),
      'min_php',  COALESCE(s.booking_fee_min_php, 50),
      'cap_php',  LEAST(COALESCE(s.booking_fee_cap_php, 100000), COALESCE(s.max_payment_php, 100000)))
    FROM (SELECT 1) one LEFT JOIN public.platform_settings s ON s.id = 1
  );
END;
$$;

-- The fee on an amount, on a stored basis: the same arithmetic as booking_fee_centavos / booking_fee_flat_centavos,
-- with the numbers taken from the basis. A basis with no 'min_php' (stamped before this file) floors at the ₱50 the
-- code charged when it was stamped.
CREATE OR REPLACE FUNCTION public.booking_fee_centavos_on_basis(p_amount_centavos BIGINT, p_basis JSONB)
RETURNS BIGINT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH b AS (
    SELECT COALESCE((p_basis->>'flat')::BOOLEAN, FALSE)          AS flat,
           COALESCE((p_basis->>'head_pct')::NUMERIC, 5.00)       AS head_pct,
           COALESCE((p_basis->>'tail_pct')::NUMERIC, 3.00)       AS tail_pct,
           COALESCE((p_basis->>'band_php')::NUMERIC, 100000)     AS band_php,
           COALESCE((p_basis->>'min_php')::NUMERIC, 50)          AS min_php,
           (p_basis->>'cap_php')::NUMERIC                        AS cap_php
  ), f AS (
    SELECT b.cap_php,
           GREATEST(
             CASE WHEN b.flat THEN round(p_amount_centavos * (b.head_pct / 100.0))::BIGINT
                  ELSE round(
                         LEAST(p_amount_centavos, (b.band_php * 100)::BIGINT) * (b.head_pct / 100.0)
                         + GREATEST(p_amount_centavos - (b.band_php * 100)::BIGINT, 0::BIGINT) * (b.tail_pct / 100.0)
                       )::BIGINT
             END,
             round(b.min_php * 100)::BIGINT) AS fee
      FROM b
  )
  SELECT CASE
    WHEN p_amount_centavos IS NULL OR p_amount_centavos <= 0 THEN 0::BIGINT
    WHEN f.cap_php IS NULL THEN f.fee
    ELSE LEAST(f.fee, round(f.cap_php * 100)::BIGINT)
  END
  FROM f;
$$;

COMMENT ON COLUMN public.booking_fee_charges.fee_basis IS
  'The schedule this PRIMARY charge was locked on: {flat, head_pct, tail_pct, band_php, min_php, cap_php} (cap_php '
  'null = no lock; min_php absent = stamped before 2026-12-09, floors at PHP 50). Stamped at insert by '
  'booking_fee_charges_stamp_basis; read by booking_fee_rederive_lock_fee so an amendment re-prices on the booking''s '
  'own schedule, never the shop''s verification today or today''s rates.';

-- ACLs, restated (CREATE OR REPLACE kept them): booking_fee_centavos → authenticated + service_role;
-- the rest → service_role only.
REVOKE ALL ON FUNCTION public.booking_fee_flat_centavos(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_flat_centavos(BIGINT) TO service_role;
REVOKE ALL ON FUNCTION public.booking_fee_basis_now(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_basis_now(UUID) TO service_role;
REVOKE ALL ON FUNCTION public.booking_fee_centavos_on_basis(BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_centavos_on_basis(BIGINT, JSONB) TO service_role;

COMMIT;
