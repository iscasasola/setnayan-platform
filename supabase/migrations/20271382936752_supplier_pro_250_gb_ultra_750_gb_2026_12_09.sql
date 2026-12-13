-- supplier_pro_250_gb_ultra_750_gb_2026_12_09
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ============================================================================
-- 💾 SUPPLIER PRO = 250 GB, ULTRA = 750 GB — owner, specs DECISION_LOG 2026-12-08 "SUPPLIER ULTRA = 750 GB" ("Ultra same
-- price. make it 750Gb") and 2026-12-09 "SUPPLIER PRO = 250 GB, ULTRA = 750 GB" ("make pro 250Gb and ultra 750Gb").
-- Cloudflare raises R2 Standard storage to $0.0185 per GB-month (for us from 15 Mar 2027); at that rate a full 1 TB
-- Ultra breaks the owner's 30% worst-case cost rule. 750 GB keeps it under; Pro goes to a round 250 GB. Prices unchanged.
--
--   plan (code)          was       now
--   Pro      (pro)        256 GB    250 GB
--   Ultra    (enterprise) 1 TB      750 GB
--   (Free 50 MB · Verified 1 GB · Plus 50 GB: unchanged)
--
-- TWO numbers change: the 'pro' and 'enterprise' 'storage_mb' values in `vendor_tier_limit()` (256000 → 250000,
-- 1000000 → 750000). The body is the CURRENT definition, copied VERBATIM from
-- 20271361280498_supplier_sizes_fixed_2026_11_23.sql (the latest CREATE OR REPLACE of it), with only those two numbers,
-- their comments and the function COMMENT moved. It is the SQL twin of `TIER_CAPS[t].storageBytes`
-- (apps/web/lib/vendor-tier-caps.ts), which moves in the same PR; `supplier-storage-allowance.db.test.ts` holds the two
-- in step.
--
-- `enforce_supplier_storage_allowance` reads this key, so it refuses past the new sizes with no change of its own; its
-- size words (20271360925434) print 250000 MB as "250 GB" and 750000 MB as "750 GB". Prod has no stored
-- `vendor_plan_contents` row for a storage key, so the code values are the answer. No Pro or Ultra shop exists in prod
-- today (owner, 8–9 Dec: the only paid shops are on Plus), so nothing stored is over. GRANDFATHERED regardless: nothing
-- already stored is touched; only the next new file past the allowance is refused.
-- No price (`vendor_billing_catalog` is untouched), no table, no RLS change, no write to any shop's data.
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.vendor_tier_limit(p_tier text, p_key text)
RETURNS int
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  WITH t AS (
    SELECT CASE WHEN COALESCE(p_tier, 'free') IN ('free', 'verified', 'solo', 'pro', 'enterprise')
                THEN COALESCE(p_tier, 'free') ELSE 'free' END AS plan
  ),
  stored AS (
    SELECT c.value
      FROM public.vendor_plan_contents c, t
     WHERE c.plan = t.plan
       AND c.key = p_key
  ),
  code AS (
    SELECT CASE p_key
      WHEN 'whitelist_per_date' THEN
        CASE t.plan
          WHEN 'free'       THEN 5              -- owner 2026-10-23: the same on every plan
          WHEN 'verified'   THEN 5
          WHEN 'solo'       THEN 5
          WHEN 'pro'        THEN 5
          WHEN 'enterprise' THEN 5
          ELSE 5                                -- unknown tier reads as free (asVendorTier)
        END
      WHEN 'waitlist_acceptances' THEN 10       -- owner 2026-11-18 (ruling 32): no plan limit — the column's own ceiling
      WHEN 'branches_included' THEN
        CASE t.plan
          WHEN 'pro'        THEN NULL           -- owner 2026-11-22: no limit (one registered business)
          WHEN 'enterprise' THEN NULL
          ELSE 0                                -- Free · Verified · Plus (and an unknown tier, read as Free)
        END
      WHEN 'storage_mb' THEN                    -- whole MB (decimal, as the supplier reads it); replaces 'storage_gb'
        CASE t.plan
          WHEN 'free'       THEN 50             -- owner 2026-11-23 "free should only be 50 clients compressed photos" (was 256)
          WHEN 'verified'   THEN 1000           -- owner 2026-11-23 Verified 1 GB (was 2,000)
          WHEN 'solo'       THEN 50000          -- owner 2026-11-23 Plus 50 GB (was 128,000)
          WHEN 'pro'        THEN 250000         -- owner 2026-12-09 "make pro 250Gb" (was 256,000)
          WHEN 'enterprise' THEN 750000         -- owner 2026-12-08 "Ultra same price. make it 750Gb" (was 1,000,000)
        END
      ELSE NULL                                 -- unknown key: NULL, never a silent 0
    END AS value
    FROM t
  )
  SELECT CASE
    WHEN p_key = 'branches_included' AND EXISTS (SELECT 1 FROM stored) THEN (SELECT value FROM stored)
    ELSE COALESCE((SELECT value FROM stored), (SELECT value FROM code))
  END;
$$;

COMMENT ON FUNCTION public.vendor_tier_limit(text, text) IS
  'Per-plan limits. Reads public.vendor_plan_contents first (admin-editable since 2026-11-13, two-admin approval), falling back to the code values when no row exists. Keys: whitelist_per_date · waitlist_acceptances · branches_included · storage_mb (the table also holds service_cards_total · parent_categories · agent_accounts, which the app reads). branches_included: NULL = no limit (Pro and Ultra since 2026-11-22), and a stored NULL row is honoured. storage_mb (whole MB, decimal): 50 · 1000 · 50000 · 250000 · 750000 (owner 2026-11-23 "SUPPLIER SIZES FIXED": Free 50 MB · Verified 1 GB · Plus 50 GB; no chat & documents room; owner 2026-12-09 "SUPPLIER PRO = 250 GB, ULTRA = 750 GB": Pro 250 GB · Ultra 750 GB). An unknown TIER reads as Free; an unknown KEY returns NULL on purpose. Fallback mirrors TIER_CAPS in apps/web/lib/vendor-tier-caps.ts.';

COMMIT;
