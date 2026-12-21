-- jewellery_maker_on_sale
-- Created via `pnpm migration:new`. Idempotent: a plain UPDATE on two named rows; re-running it changes nothing.
--
-- 💍 OWNER 21 Dec 2026, verbatim: "make ring maker and other makers live" (specs RING_MAKER_PLAN_2026-12-12, step R5:
-- "Switch on: the two stored price rows are turned on, with the trial").
--
-- The Jewellery Maker (the Ring Maker, tool key `jewelry_tool`) is built (R2 → R4), so its two stored catalog rows go
-- on sale. They were seeded INACTIVE by 20271373136246 (amounts: DECISION_LOG 2026-12-01 f9c3ff81).
--
-- THIS MIGRATION CHANGES NO AMOUNT, NO FEE AND NO RULE. It flips `is_active` on the two rows, and replaces their
-- "Not on sale until the Jewellery Maker is built" description with the words the Cake and Attire rows use. The
-- 7-day trial, Pro-or-Ultra gate, admins free and paid-on-the-web-only rules are the makers' shared rules: they key
-- off `vendor_maker_sku_months` (already lists both SKUs) and MAKER_STORE_TOOLS (apps/web/lib/supplier-store.ts, which
-- gains `jewelry_tool` in the same PR).

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the month (or the year). Couples design their rings in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_jewelry_tool';

UPDATE public.vendor_billing_catalog
   SET is_active = TRUE,
       description = 'Maker, paid by the year. Couples design their rings in your chat. Works while your shop is on Pro or Ultra.'
 WHERE sku_code = 'vendor_tool_jewelry_tool_year';
