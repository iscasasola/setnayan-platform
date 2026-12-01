-- makers_are_monthly_or_yearly_on_pro_or_ultra
-- Created via `pnpm migration:new` (scripts/new-migration.mjs). Idempotent: INSERT … ON CONFLICT DO NOTHING · guarded
-- UPDATEs (only rows still carrying the old one-time words) · CREATE OR REPLACE FUNCTION · DROP TRIGGER IF EXISTS +
-- CREATE TRIGGER · REVOKE/GRANT. No table, column, policy or RLS changes; no existing grant widens.
--
-- ============================================================================
-- 💳 THE MAKERS ARE A MONTHLY OR YEARLY SUBSCRIPTION, AND OPEN ONLY ON PRO OR ULTRA.
-- ============================================================================
-- ⚖ DECISION_LOG 2026-12-01 (specs e3d4af51) "MAKER SUBSCRIPTIONS SETTLED: CALENDAR MONTH, GOWN YEARLY ₱14,900, PRO OR
--   ULTRA ONLY", which settles the two rows above it (551baf52, cc4f9670). Owner, verbatim: *"this is monthly or annual
--   subscription at 10 times the price"* · *"Number 1, 14,900"* · *"the supplier plans are already set for calendar
--   month"* · *"it needs to be under Pro and Ultra"*. Supersedes "one-time, owned forever" (2026-11-23 / 2026-11-27) for
--   the makers ONLY. Song bank, Papic challenge and 3D plan are not in this ruling and do not change.
--
--   1 · THE CATALOG (admin-managed `vendor_billing_catalog`; the app reads every price from it and types none):
--         month row  `vendor_tool_<tool>`       — the SKU the Toolkit already sells, re-worded as a month
--         year row   `vendor_tool_<tool>_year`  — new
--       The owner's amounts (DECISION_LOG 2026-12-01, e3d4af51): Cake ₱499/month · ₱4,990/year; Gown ("Attire Maker")
--       ₱1,490/month · ₱14,900/year; Shoe ₱999/month · ₱9,990/year. The Shoe Maker is a prototype with nothing to buy
--       (`lib/makers.ts` tool: null), so its two rows land INACTIVE: no Toolkit list reads them and the store refuses a
--       sale on an inactive row; an admin turns them on when the Shoe Maker is built.
--   2 · A TERM IS THE CALENDAR MONTH ON THE MANILA CALENDAR — the supplier plans' own rule, reused:
--       `vendor_maker_term_end(start, months)` steps `vendor_plan_term_end(…, 'monthly', …, anchor)` (migration
--       20271360344805) `months` times with the start's own day as the anchor, so 31 Jan → 28 Feb → 31 Mar and never
--       drifts. A year = 12 of those months.
--   3 · A PAID TERM IS AN ORDER WITH AN END. The existing `orders.expires_at` (20260602000000) holds it. When a maker
--       order becomes paid or fulfilled, the trigger `orders_stamp_maker_term` writes its end — never twice:
--         · renewed while a term of the same maker is still running (paid early or on the day) → it starts at that
--           term's end (the plans' rule: a renewal never eats the days already paid for);
--         · renewed after the end, or a first buy → it starts at the payment.
--       No card on file and no auto-renew exist: the shop re-pays each period in the Toolkit, as a plan is re-paid. The
--       existing 7-day reminder (`subscriptions_due_for_renewal_reminder`, reads `orders.expires_at`) now also covers a
--       maker term; its words and link come from `apps/web/lib/daily-email-jobs.ts`.
--   4 · THE PLAN HALF FOR A MAKER IS PRO OR ULTRA: `vendor_maker_plan_open(shop)` — `tier_state` 'pro' / 'enterprise',
--       live. Plus ('solo') no longer opens a maker. `vendor_pro_tools_included` (Plus, Pro or Ultra) is NOT narrowed:
--       the Song bank, the Papic challenge and the 3D plan still ask it. TS twin: `TIER_CAPS[tier].makers`.
--   5 · `vendor_store_tool_open` — the one answer every maker gate asks (`readShopMakerOpen` → `readShopSpecialToolOpen`):
--       for a maker, a paid/fulfilled order (month or year SKU) whose term covers now, AND Pro or Ultra. Every other
--       paid widget answers exactly as before (bought once AND Plus, Pro or Ultra).
--
-- ── WHO IS AFFECTED ──────────────────────────────────────────────────────────
--   Measured on prod 1 Dec 2026 (SELECT only): 0 orders for `vendor_tool_cake_tool` and 0 for `vendor_tool_attire_tool`.
--   Nobody bought a maker, so nobody is grandfathered and no existing order is touched. A Setnayan admin still opens
--   every maker free (Admin › Studio › Makers, `canOpenMaker`); that path never reads this function.
--
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it after merge, on the owner's GO.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1 · The catalog: month rows re-worded and priced, year rows added, the Shoe Maker's rows parked inactive.
-- ----------------------------------------------------------------------------
-- The month rows were sold as "one-time". Only a row still carrying those words is re-worded and re-priced, so a price
-- the owner edits in admin after this runs is never overwritten by a replay. Amounts: DECISION_LOG 2026-12-01 (e3d4af51).
UPDATE public.vendor_billing_catalog
   SET price_php   = 499,
       description = 'Maker, paid by the month (or the year). Couples design their cake in your chat. Works while your shop is on Pro or Ultra.',
       updated_at  = NOW()
 WHERE sku_code = 'vendor_tool_cake_tool'
   AND description LIKE '%one-time%';

UPDATE public.vendor_billing_catalog
   SET price_php   = 1490,
       description = 'Maker, paid by the month (or the year). Clients design their gown in your chat. Works while your shop is on Pro or Ultra.',
       updated_at  = NOW()
 WHERE sku_code = 'vendor_tool_attire_tool'
   AND description LIKE '%one-time%';

-- The year rows (10× the month, DECISION_LOG 2026-12-01 e3d4af51), placed beside their month row. The Shoe Maker's
-- two rows are INACTIVE until the Shoe Maker is built (lib/makers.ts: built 'prototype', tool null).
INSERT INTO public.vendor_billing_catalog (sku_code, title, price_php, offering_type, is_active, display_order, description)
VALUES
  ('vendor_tool_cake_tool_year',   'Cake Maker (yearly)',   4990,  'custom_addon', TRUE,  95, 'Maker, paid by the year. Couples design their cake in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_attire_tool_year', 'Attire Maker (yearly)', 14900, 'custom_addon', TRUE,  96, 'Maker, paid by the year. Clients design their gown in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_shoe_tool',        'Shoe Maker',            999,   'custom_addon', FALSE, 97, 'Maker, paid by the month (or the year). Not on sale until the Shoe Maker is built.'),
  ('vendor_tool_shoe_tool_year',   'Shoe Maker (yearly)',   9990,  'custom_addon', FALSE, 98, 'Maker, paid by the year. Not on sale until the Shoe Maker is built.')
ON CONFLICT (sku_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2 · How many calendar months a maker SKU buys (NULL = not a maker SKU). The one list of maker SKUs in SQL; TS twin:
--     MAKER_STORE_TOOLS + makerSku (apps/web/lib/supplier-store.ts).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_maker_sku_months(p_sku TEXT)
RETURNS INT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
           WHEN p_sku IN ('vendor_tool_cake_tool', 'vendor_tool_attire_tool', 'vendor_tool_shoe_tool') THEN 1
           WHEN p_sku IN ('vendor_tool_cake_tool_year', 'vendor_tool_attire_tool_year', 'vendor_tool_shoe_tool_year') THEN 12
           ELSE NULL
         END;
$$;

COMMENT ON FUNCTION public.vendor_maker_sku_months(TEXT) IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51): the makers are monthly or yearly. How many calendar months a maker SKU buys: vendor_tool_<tool> = 1, vendor_tool_<tool>_year = 12; NULL for every other SKU. TS twin: makerSku / MAKER_STORE_TOOLS (apps/web/lib/supplier-store.ts). Internal.';

REVOKE ALL ON FUNCTION public.vendor_maker_sku_months(TEXT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3 · A maker term's end: the supplier plans' calendar month, stepped `p_months` times from the start's own day.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_maker_term_end(
  p_start  TIMESTAMPTZ,
  p_months INT
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_anchor INT;
  v_end    TIMESTAMPTZ := p_start;
BEGIN
  IF p_start IS NULL OR p_months IS NULL OR p_months < 1 THEN
    RETURN NULL;
  END IF;
  -- The renewal day is the day the term starts, on the Manila calendar (the plans keep their anchor the same way).
  v_anchor := EXTRACT(DAY FROM p_start AT TIME ZONE 'Asia/Manila')::INT;
  FOR i IN 1..p_months LOOP
    v_end := public.vendor_plan_term_end(v_end, 'monthly', NULL, v_anchor);
  END LOOP;
  RETURN v_end;
END;
$$;

COMMENT ON FUNCTION public.vendor_maker_term_end(TIMESTAMPTZ, INT) IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51): a maker month is the CALENDAR month on the Manila calendar, the supplier plans'' own rule. Steps vendor_plan_term_end(…, ''monthly'', …, anchor) p_months times, anchored on the start''s day (31 Jan -> 28 Feb -> 31 Mar). A year = 12. Called by orders_stamp_maker_term. Internal.';

REVOKE ALL ON FUNCTION public.vendor_maker_term_end(TIMESTAMPTZ, INT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4 · When a maker order is paid, its term end is written once (orders.expires_at).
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
BEGIN
  IF v_months IS NULL
     OR NEW.vendor_profile_id IS NULL
     OR NEW.expires_at IS NOT NULL
     OR NEW.status::TEXT NOT IN ('paid', 'fulfilled')
     OR (TG_OP = 'UPDATE' AND OLD.status::TEXT IN ('paid', 'fulfilled')) THEN
    RETURN NEW;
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
  'Owner 2026-12-01 (DECISION_LOG e3d4af51): a maker is paid by the month or the year. When a maker order (vendor_maker_sku_months not NULL) becomes paid or fulfilled, writes orders.expires_at once: from the end of a still-running term of the same maker, else from now; vendor_maker_term_end does the calendar. Manual re-pay, no auto-renew.';

REVOKE ALL ON FUNCTION public.orders_stamp_maker_term() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_stamp_maker_term ON public.orders;
CREATE TRIGGER orders_stamp_maker_term
  BEFORE INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_stamp_maker_term();

-- ----------------------------------------------------------------------------
-- 5 · The plan half for a maker: Pro or Ultra, live. TS twin: TIER_CAPS[tier].makers (apps/web/lib/vendor-tier-caps.ts).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_maker_plan_open(p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT vp.tier_state::TEXT IN ('pro', 'enterprise')
       AND (vp.tier_expires_at IS NULL OR vp.tier_expires_at > NOW())
      FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id
  ), FALSE);
$$;

COMMENT ON FUNCTION public.vendor_maker_plan_open(UUID) IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51): a maker opens only while the shop is on Pro or Ultra (tier_state pro / enterprise, live). Plus does not. The plan half of a maker; vendor_store_tool_open adds the paid term. TS twin: TIER_CAPS[tier].makers. service_role only.';

REVOKE ALL ON FUNCTION public.vendor_maker_plan_open(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_maker_plan_open(UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- 6 · The one answer. Makers: a paid term covering now AND Pro or Ultra. Every other paid widget: unchanged (body from
--     20271360126307 — bought once AND vendor_pro_tools_included). Same signature: grants carry over.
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
      EXISTS (
        SELECT 1 FROM public.orders o
         WHERE o.vendor_profile_id = p_vendor_profile_id
           AND o.service_key IN ('vendor_tool_' || p_tool, 'vendor_tool_' || p_tool || '_year')
           AND o.status IN ('paid', 'fulfilled')
           AND o.expires_at > NOW()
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
  'Is this paid widget open for this shop? A MAKER (cake_tool, attire_tool, shoe_tool; owner 2026-12-01, DECISION_LOG e3d4af51): a paid/fulfilled month or year order whose term (orders.expires_at) covers now AND Pro or Ultra (vendor_maker_plan_open). Any other paid widget (owner a02673ac, 23 Nov 2026): bought once AND on Plus, Pro or Ultra (vendor_pro_tools_included). Mirror: toolStatus (apps/web/lib/supplier-store.ts). service_role only.';

REVOKE ALL ON FUNCTION public.vendor_store_tool_open(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_store_tool_open(UUID, TEXT, UUID) TO service_role;

COMMIT;
