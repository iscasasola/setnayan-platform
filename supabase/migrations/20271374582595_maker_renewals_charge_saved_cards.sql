-- maker_renewals_charge_saved_cards
-- Created via `pnpm migration:new` (scripts/new-migration.mjs). Idempotent: ADD COLUMN IF NOT EXISTS · CREATE TABLE IF
-- NOT EXISTS · CREATE UNIQUE INDEX IF NOT EXISTS · DROP/CREATE POLICY · CREATE OR REPLACE FUNCTION · REVOKE/GRANT.
--
-- ============================================================================
-- 🔁 A MAKER KEPT BY CARD RENEWS ON ITS DAY — AND A DECLINED CARD GETS 3 DAYS' GRACE, RETRIED ON THE NEXT TWO DAYS.
-- ============================================================================
-- ⚖ DECISION_LOG 2026-12-01, newest wins: f22db349 "STANDARD SUBSCRIPTION PRACTICE" (grace with retries · a receipt
--   for every charge · 30 days' notice on a rise) · 723109bc (card renews by itself). Owner, final: "A declined renewal
--   gets 3 days' grace with retries on the next two days, then pauses." Scope: specs
--   MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §2.1 (renews_order_id), §2.4, §3 (grace), §4. Drawing
--   frames 9, 10. PR C of three (after A: the trial, and B: the card and vendor_maker_subscriptions).
--
--   1 · `orders.renews_order_id` — an auto-renewal order names the term it continues. One live renewal order per term
--       (`orders_one_renewal_per_term`): a second job run REUSES it, never mints another.
--   2 · `orders_stamp_maker_term` learns the renewal: paid within the 3 days' grace of the term it continues → the new
--       term starts where that one ended (the 8th stays the 8th after a retry on the 9th). Paid later → from the payment,
--       as today, so paused days are never billed.
--   3 · `vendor_maker_charges` — every renewal attempt, claimed BEFORE Maya is called (unique per order × attempt; the
--       reference is unique). Maya has no idempotency header: an attempt whose answer was lost is asked about by its
--       reference before any new charge.
--   4 · The maker gate learns grace: open while `vendor_maker_subscriptions.grace_until` is ahead (written only by the
--       renewal job) — still only on Pro or Ultra.
--
-- ── WHO IS AFFECTED ──────────────────────────────────────────────────────────
--   Nobody until `maya_vault_enabled` is on and a supplier keeps a maker by card: no subscription exists, so the new OR
--   never opens anything, and no renewal order is minted. One nullable column, one empty table.
--
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it after merge, on the owner's GO.
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ----------------------------------------------------------------------------
-- 1 · The renewal order names the term it continues.
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS renews_order_id UUID REFERENCES public.orders(order_id) ON DELETE SET NULL;

COMMENT ON COLUMN public.orders.renews_order_id IS
  'Owner 2026-12-01 (DECISION_LOG f22db349, 723109bc): set on a maker auto-renewal order (minted by runMakerRenewals) — the maker order whose term it continues. Paid within 3 days of that term''s end, the new term starts at that end (orders_stamp_maker_term). One live renewal order per term (orders_one_renewal_per_term).';

CREATE UNIQUE INDEX IF NOT EXISTS orders_one_renewal_per_term
  ON public.orders (renews_order_id)
  WHERE renews_order_id IS NOT NULL AND status <> 'cancelled';

-- ----------------------------------------------------------------------------
-- 2 · The term stamp learns the renewal. Body of 20271373791668 (the trial case kept), plus the renewal case.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.orders_stamp_maker_term()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_months INT := public.vendor_maker_sku_months(NEW.service_key);
  v_tool   TEXT;
  v_start  TIMESTAMPTZ := NOW();
  v_runs   TIMESTAMPTZ;
  v_prev   TIMESTAMPTZ;
BEGIN
  IF v_months IS NULL
     OR NEW.vendor_profile_id IS NULL
     OR NEW.expires_at IS NOT NULL
     OR NEW.status::TEXT NOT IN ('paid', 'fulfilled')
     OR (TG_OP = 'UPDATE' AND OLD.status::TEXT IN ('paid', 'fulfilled')) THEN
    RETURN NEW;
  END IF;

  -- 🆓 A free trial (owner 2026-12-01, 4f25fbd1 / 723109bc): ends at 00:00 Manila on day 8.
  IF NEW.trial THEN
    NEW.expires_at := (((v_start AT TIME ZONE 'Asia/Manila')::DATE + 7)::TIMESTAMP) AT TIME ZONE 'Asia/Manila';
    RETURN NEW;
  END IF;

  -- 🔁 An auto-renewal (owner 2026-12-01, f22db349): paid within the 3 days' grace of the term it continues → starts
  -- where that term ended. TS twin: MAKER_GRACE_DAYS (apps/web/lib/maker-renewals.ts).
  IF NEW.renews_order_id IS NOT NULL THEN
    SELECT o.expires_at INTO v_prev FROM public.orders o WHERE o.order_id = NEW.renews_order_id;
    IF v_prev IS NOT NULL AND NOW() < v_prev + INTERVAL '3 days' THEN
      NEW.expires_at := public.vendor_maker_term_end(v_prev, v_months);
      RETURN NEW;
    END IF;
  END IF;

  -- The maker's month SKU: the year SKU without its suffix.
  v_tool := regexp_replace(NEW.service_key, '_year$', '');

  -- A term of the same maker still running → this one starts where it ends (paid early or on the day).
  SELECT MAX(o.expires_at) INTO v_runs
    FROM public.orders o
   WHERE o.vendor_profile_id = NEW.vendor_profile_id
     AND o.service_key IN (v_tool, v_tool || '_year')
     AND o.status IN ('paid', 'fulfilled')
     AND o.order_id IS DISTINCT FROM NEW.order_id
     AND o.expires_at > NOW();
  IF v_runs IS NOT NULL THEN
    v_start := v_runs;
  END IF;

  NEW.expires_at := public.vendor_maker_term_end(v_start, v_months);
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.orders_stamp_maker_term() IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51; trial 4f25fbd1 / 723109bc; renewal f22db349): when a maker order becomes paid or fulfilled, writes orders.expires_at once. A free trial ends at 00:00 Manila on day 8. An auto-renewal (renews_order_id) paid within 3 days of the term it continues starts at that term''s end. Any other: from the end of a still-running term of the same maker, else from now.';

REVOKE ALL ON FUNCTION public.orders_stamp_maker_term() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3 · Every renewal attempt. Pattern C read (the supplier sees "we tried on 10 Jan"); Pattern F admin; service writes.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_maker_charges (
  charge_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_id            UUID NOT NULL REFERENCES public.vendor_maker_subscriptions(sub_id) ON DELETE CASCADE,
  vendor_profile_id UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  -- The term being continued, and the renewal order this attempt pays.
  renews_order_id   UUID NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
  order_id          UUID NOT NULL REFERENCES public.orders(order_id) ON DELETE CASCADE,
  attempt_no        SMALLINT NOT NULL CHECK (attempt_no BETWEEN 1 AND 50),
  -- Our requestReferenceNumber for this attempt (Maya: ≤ 36).
  rrn               TEXT NOT NULL UNIQUE CHECK (length(rrn) BETWEEN 1 AND 36),
  amount_php        NUMERIC(12,2) NOT NULL CHECK (amount_php > 0),
  started_by        TEXT NOT NULL CHECK (started_by IN ('job', 'supplier')),
  maya_payment_id   TEXT CHECK (maya_payment_id IS NULL OR length(maya_payment_id) BETWEEN 1 AND 64),
  status            TEXT NOT NULL DEFAULT 'sending'
                      CHECK (status IN ('sending', 'paid', 'declined', 'needs_customer', 'unverifiable', 'void')),
  maya_status       TEXT CHECK (maya_status IS NULL OR length(maya_status) <= 64),
  reason            TEXT CHECK (reason IS NULL OR length(reason) <= 500),
  attempted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (renews_order_id, attempt_no)
);

COMMENT ON TABLE public.vendor_maker_charges IS
  'Owner 2026-12-01 (DECISION_LOG f22db349): every auto-renewal attempt of a maker kept by card — claimed (status sending) BEFORE Maya is called, then judged from Maya''s API (judgeMayaPayment). Writer: runMakerRenewals / the supplier''s Try again (apps/web/lib/maker-renewals.server.ts), service role. Readers: the Toolkit maker page (frames 9, 10), the decline emails.';

CREATE INDEX IF NOT EXISTS vendor_maker_charges_sub_idx
  ON public.vendor_maker_charges (sub_id, attempted_at DESC);

ALTER TABLE public.vendor_maker_charges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vendor_maker_charges_shop_read ON public.vendor_maker_charges;
CREATE POLICY vendor_maker_charges_shop_read
  ON public.vendor_maker_charges
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

DROP POLICY IF EXISTS vendor_maker_charges_admin_read ON public.vendor_maker_charges;
CREATE POLICY vendor_maker_charges_admin_read
  ON public.vendor_maker_charges
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

REVOKE ALL ON TABLE public.vendor_maker_charges FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_maker_charges TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vendor_maker_charges TO service_role;

-- ----------------------------------------------------------------------------
-- 4 · The maker gate learns grace. Body of 20271372611358, plus one OR (scope §3).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_store_tool_open(
  p_vendor_profile_id UUID,
  p_tool              TEXT,
  p_event_id          UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN public.vendor_maker_sku_months('vendor_tool_' || p_tool) IS NOT NULL THEN
      -- A maker: a paid month or year whose term covers now …
      (
        EXISTS (
          SELECT 1 FROM public.orders o
           WHERE o.vendor_profile_id = p_vendor_profile_id
             AND o.service_key IN ('vendor_tool_' || p_tool, 'vendor_tool_' || p_tool || '_year')
             AND o.status IN ('paid', 'fulfilled')
             AND o.expires_at > NOW()
        )
        -- … OR a declined card renewal still inside its 3 days' grace (owner 2026-12-01, f22db349) …
        OR EXISTS (
          SELECT 1 FROM public.vendor_maker_subscriptions s
           WHERE s.vendor_profile_id = p_vendor_profile_id
             AND s.tool_sku = 'vendor_tool_' || p_tool
             AND s.grace_until > NOW()
        )
      )
      -- … AND on Pro or Ultra right now.
      AND public.vendor_maker_plan_open(p_vendor_profile_id)
    ELSE
      -- Every other paid widget: bought once (paid or fulfilled; a refund or a reject takes it back) …
      EXISTS (
        SELECT 1 FROM public.orders o
         WHERE o.vendor_profile_id = p_vendor_profile_id
           AND o.service_key = 'vendor_tool_' || p_tool
           AND o.status IN ('paid', 'fulfilled')
      )
      -- … AND subscribed: on Plus, Pro or Ultra right now.
      AND public.vendor_pro_tools_included(p_vendor_profile_id, p_event_id)
  END;
$$;

COMMENT ON FUNCTION public.vendor_store_tool_open(UUID, TEXT, UUID) IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51, f22db349): is a Toolkit widget open for a shop now. A maker: a paid term covers now, or a declined card renewal is inside its 3 days'' grace (vendor_maker_subscriptions.grace_until) — and the shop is on Pro or Ultra. Any other paid widget: bought, and on Plus, Pro or Ultra. service_role only.';

REVOKE ALL ON FUNCTION public.vendor_store_tool_open(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_store_tool_open(UUID, TEXT, UUID) TO service_role;

COMMIT;
