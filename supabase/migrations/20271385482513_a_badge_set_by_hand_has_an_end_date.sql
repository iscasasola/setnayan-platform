-- ============================================================================
-- A BADGE SET BY HAND HAS A REASON AND AN END DATE.
--
-- Owner, 11 Dec 2026 (specs DECISION_LOG "ADMIN FIND AND HELP ANYONE", ruling 17; drawing PR #8983, board 3
-- "Set a badge by hand"): *"A badge set by hand is allowed with a reason and an end date."*
--
-- Until now every seal was computed (`shop_seals`, written only by the seals engine, lib/shop-seals.server.ts).
-- This adds the one place an admin's hand-set seal lives. It is NOT a `shop_seals` row on purpose:
--   · a `shop_seals` row is kept for life (Verified Partner) or for its year — a hand-set seal ENDS;
--   · the engine's "once per shop + seal + year" keys must never be taken by a manual row, or the real award
--     would be refused the day the shop earns it.
--
-- THE ONE READER: `readShopSeals` (lib/shop-seals.server.ts) — the shop page, the services page and the print file
-- all read seals through it. It adds a row from here to what the shop wears while `ends_at` is in the future and it
-- was not ended early (`ended_at IS NULL`). Nothing else reads this table.
--
-- THE ONE WRITER: the admin record's "Set a badge by hand" (`adminFindAndHelp` op `supplier.badge_set` /
-- `supplier.badge_end`, lib/admin-help/supplier.server.ts), on the service role, with one `admin_audit_log` row.
--
-- Which seals may be set by hand: only the two that are not "one shop a year" and carry no rank — Verified Partner
-- and Most In-Demand. No. 1, Top 10 (its plaque prints a rank) and Clients' Choice (one shop a year) stay computed.
--
-- KEEP IDEMPOTENT. 🛑 NEVER APPLIED BY HAND. The pipeline pushes this file.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.shop_seal_overrides (
  seal_override_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_profile_id UUID NOT NULL
                    REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  seal              TEXT NOT NULL CHECK (seal IN ('verified_partner', 'most_in_demand')),
  reason            TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 300),
  set_by            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  starts_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at           TIMESTAMPTZ NOT NULL,
  -- Taken off before its end date (the record's "End now"). NULL = runs to ends_at.
  ended_at          TIMESTAMPTZ,
  ended_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ended_reason      TEXT CHECK (ended_reason IS NULL OR char_length(btrim(ended_reason)) BETWEEN 3 AND 300),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT shop_seal_overrides_ends_after_start CHECK (ends_at > starts_at),
  CONSTRAINT shop_seal_overrides_ended_is_whole CHECK ((ended_at IS NULL) = (ended_by IS NULL AND ended_reason IS NULL)
                                                       OR (ended_at IS NOT NULL AND ended_reason IS NOT NULL))
);

-- The reader's one question: this shop's overrides that are still running.
CREATE INDEX IF NOT EXISTS shop_seal_overrides_shop_idx
  ON public.shop_seal_overrides (vendor_profile_id, ends_at DESC)
  WHERE ended_at IS NULL;

ALTER TABLE public.shop_seal_overrides ENABLE ROW LEVEL SECURITY;

-- Least reach: a stranger and a supplier read nothing (the shop sees the seal it wears, through the page). An admin
-- may read. Every write is the service role's.
REVOKE ALL ON public.shop_seal_overrides FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.shop_seal_overrides FROM authenticated;

DROP POLICY IF EXISTS shop_seal_overrides_admin_read ON public.shop_seal_overrides;
CREATE POLICY shop_seal_overrides_admin_read ON public.shop_seal_overrides
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

COMMENT ON TABLE public.shop_seal_overrides IS
  'A seal set by hand by an admin (owner 11 Dec 2026, ruling 17): a reason and an end date, always. Read ONLY by readShopSeals (lib/shop-seals.server.ts), which adds the seal while now() < ends_at and ended_at IS NULL. Written only by the admin supplier record (lib/admin-help/supplier.server.ts) on the service role.';

COMMIT;
