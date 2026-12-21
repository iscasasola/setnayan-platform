-- bag_maker_on_sale
--
-- 👜 THE BAG MAKER GOES ON SALE (specs BAG_MAKER_PLAN_2026-12-12, step B6). Owner GO, 21 Dec 2026, verbatim:
-- "make ring maker and other makers live".
--
-- The two stored price rows (vendor_tool_bag_tool · vendor_tool_bag_tool_year, inserted INACTIVE by 20271373136246 with
-- the owner's prices, DECISION_LOG 2026-12-01 f9c3ff81) are turned ON. Nothing else:
--   • price_php is NOT written — the amounts stay exactly as stored;
--   • no fee rule, plan rule or legal text changes;
--   • the 7-day free trial needs no row: every maker SKU in `vendor_maker_sku_months` gets it (20271373791668), and the
--     Bag Maker's month SKU is already in that list;
--   • the description loses "Not on sale until the Bag Maker is built", which is no longer true.
-- The Toolkit reads `is_active` (lib/supplier-store.server.ts readToolPrices): from this migration a bridal-bag shop on
-- Pro or Ultra sees the Bag Maker's month and year price and "Try it free for 7 days", instead of "Price not set yet".
-- Idempotent: a re-run sets the same values.

BEGIN;
SET LOCAL lock_timeout = '5s';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the month (or the year). Brides design their bag in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_bag_tool';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the year. Brides design their bag in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_bag_tool_year';

DO $guard$
BEGIN
  IF (SELECT count(*) FROM public.vendor_billing_catalog
       WHERE sku_code IN ('vendor_tool_bag_tool', 'vendor_tool_bag_tool_year') AND is_active AND price_php > 0) <> 2 THEN
    RAISE EXCEPTION 'refusing to apply: the Bag Maker''s two price rows are missing, unpriced or still off';
  END IF;
  IF public.vendor_maker_sku_months('vendor_tool_bag_tool') IS DISTINCT FROM 1
     OR public.vendor_maker_sku_months('vendor_tool_bag_tool_year') IS DISTINCT FROM 12 THEN
    RAISE EXCEPTION 'refusing to apply: the Bag Maker is not a monthly-or-yearly maker SKU';
  END IF;
END;
$guard$;

COMMIT;
