-- bouquet_maker_on_sale
-- Created via `pnpm migration:new`. Idempotent: a plain UPDATE on two named rows; re-running it changes nothing.
--
-- 💐 OWNER 23 Dec 2026, verbatim: "Put Bouquet on sale" — phase B3 of specs BOUQUET_MAKER_PLAN_2026-12-22 (the sale).
-- The Bouquet Maker is built (B1 designer, B2 the florist's library and the chat), so its two stored Toolkit rows go
-- ON SALE, exactly as the Shoe, Bag and Jewellery Maker rows did (20271388628040, 20271387797192, 20271388725076).
--
-- WHAT THIS CHANGES: `is_active` (FALSE → TRUE) and the description, which said "Not on sale until the Bouquet Maker
-- is built" and now reads like the other makers'. WHAT IT DOES NOT: no price. `price_php` is never named here, so the
-- amount the owner set (20271373136246, DECISION_LOG 2026-12-01 f9c3ff81, or any later edit in admin) stands as it is.
-- No fee rule, plan rule or legal text changes. The free week needs nothing here: it is generic over every maker MONTH
-- SKU (20271373791668), and `vendor_maker_sku_months` already counts both bouquet SKUs. A replay with no bouquet rows
-- (a bare DB) updates nothing: the store refuses a sale with no row, it never invents one.
--
-- The app half is `MAKERS` in apps/web/lib/makers.ts (the bouquet row's tool is now `bouquet_tool`) and
-- MAKER_STORE_TOOLS in apps/web/lib/supplier-store.ts, in the same PR.

BEGIN;
SET LOCAL lock_timeout = '5s';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the month (or the year). Brides design their bouquet in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_bouquet_tool';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the year. Brides design their bouquet in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_bouquet_tool_year';

COMMIT;
