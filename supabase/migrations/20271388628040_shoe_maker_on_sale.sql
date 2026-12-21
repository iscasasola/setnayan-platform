-- shoe_maker_on_sale
--
-- Owner, 21 Dec 2026: "make ring maker and other makers live" — step S6 of the Shoe Maker plan
-- (specs SHOE_MAKER_PLAN_2026-12-12 §8). The Shoe Maker is built (S3 shell, S4 library + designs, S5 fit + build
-- sheet), so its two stored Toolkit rows go ON SALE, exactly as the Cake and Attire Maker rows are.
--
-- WHAT THIS CHANGES: `is_active` (FALSE → TRUE) and the description, which said "Not on sale until the Shoe Maker is
-- built" and now reads like the Cake Maker's. WHAT IT DOES NOT: no price. `price_php` is never named here, so the
-- amount the owner set (20271373136246, or any later edit in admin) stands as it is. The free week needs nothing
-- here: it is generic over every maker MONTH SKU (20271373791668), and `vendor_maker_sku_months` already counts both
-- shoe SKUs. A replay with no shoe rows (a bare DB) updates nothing: the store refuses a sale with no row, it never
-- invents one. Idempotent: re-applying writes the same values.
--
-- The app half is `MAKERS` in apps/web/lib/makers.ts (the shoe row's tool is now `shoe_tool`).

BEGIN;

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the month (or the year). Clients design their shoes in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_shoe_tool';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the year. Clients design their shoes in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_shoe_tool_year';

COMMIT;
