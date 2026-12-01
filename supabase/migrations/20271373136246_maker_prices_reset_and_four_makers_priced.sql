-- maker_prices_reset_and_four_makers_priced
-- Created via `pnpm migration:new`. Idempotent: an upsert on sku_code plus CREATE OR REPLACE.
--
-- 💳 OWNER 2026-12-01 (specs DECISION_LOG f9c3ff81): the maker prices are reset, and four more makers are priced.
-- Month · year (the year is 10× the month throughout):
--   Cake 999 · 9990 · Shoe 999 · 9990 · Gown (attire) 1990 · 19900 · Bag 999 · 9990 · Stylist (event styling) 2490 · 24900
--   · Bouquet 999 · 9990 · Jewellery 999 · 9990.
-- This supersedes the cake and gown amounts in 20271372611358 (DECISION_LOG e3d4af51). Rules unchanged: calendar month,
-- Pro or Ultra only, admins free, paid on the website only.
--
-- The price write is UNCONDITIONAL on these SKUs (it is the owner's current price). `is_active` is never changed by a
-- re-run: Cake and Attire stay on sale; Shoe stays inactive; the four new makers are inserted INACTIVE because they are
-- not built. A maker goes on sale only when it ships, by turning its two rows on and adding it to MAKER_STORE_TOOLS
-- (apps/web/lib/supplier-store.ts). Nothing here wires the four new makers into the Toolkit.
--
-- New tool keys: bag_tool · styling_tool · bouquet_tool · jewelry_tool (SKUs vendor_tool_<key> and vendor_tool_<key>_year).

-- ----------------------------------------------------------------------------
-- 1 · The prices. Amounts: DECISION_LOG 2026-12-01 (f9c3ff81).
-- ----------------------------------------------------------------------------
INSERT INTO public.vendor_billing_catalog (sku_code, title, price_php, offering_type, is_active, display_order, description)
VALUES
  ('vendor_tool_cake_tool',           'Cake Maker',               999,   'custom_addon', TRUE,  94,  'Maker, paid by the month (or the year). Couples design their cake in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_cake_tool_year',      'Cake Maker (yearly)',      9990,  'custom_addon', TRUE,  95,  'Maker, paid by the year. Couples design their cake in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_attire_tool',         'Attire Maker',             1990,  'custom_addon', TRUE,  93,  'Maker, paid by the month (or the year). Clients design their gown in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_attire_tool_year',    'Attire Maker (yearly)',    19900, 'custom_addon', TRUE,  96,  'Maker, paid by the year. Clients design their gown in your chat. Works while your shop is on Pro or Ultra.'),
  ('vendor_tool_shoe_tool',           'Shoe Maker',               999,   'custom_addon', FALSE, 97,  'Maker, paid by the month (or the year). Not on sale until the Shoe Maker is built.'),
  ('vendor_tool_shoe_tool_year',      'Shoe Maker (yearly)',      9990,  'custom_addon', FALSE, 98,  'Maker, paid by the year. Not on sale until the Shoe Maker is built.'),
  ('vendor_tool_bag_tool',            'Bag Maker',                999,   'custom_addon', FALSE, 99,  'Maker, paid by the month (or the year). Not on sale until the Bag Maker is built.'),
  ('vendor_tool_bag_tool_year',       'Bag Maker (yearly)',       9990,  'custom_addon', FALSE, 100, 'Maker, paid by the year. Not on sale until the Bag Maker is built.'),
  ('vendor_tool_styling_tool',        'Stylist Maker',            2490,  'custom_addon', FALSE, 101, 'Maker for event styling, paid by the month (or the year). Not on sale until the Stylist Maker is built.'),
  ('vendor_tool_styling_tool_year',   'Stylist Maker (yearly)',   24900, 'custom_addon', FALSE, 102, 'Maker for event styling, paid by the year. Not on sale until the Stylist Maker is built.'),
  ('vendor_tool_bouquet_tool',        'Bouquet Maker',            999,   'custom_addon', FALSE, 103, 'Maker, paid by the month (or the year). Not on sale until the Bouquet Maker is built.'),
  ('vendor_tool_bouquet_tool_year',   'Bouquet Maker (yearly)',   9990,  'custom_addon', FALSE, 104, 'Maker, paid by the year. Not on sale until the Bouquet Maker is built.'),
  ('vendor_tool_jewelry_tool',        'Jewellery Maker',          999,   'custom_addon', FALSE, 105, 'Maker for rings and jewellery, paid by the month (or the year). Not on sale until the Jewellery Maker is built.'),
  ('vendor_tool_jewelry_tool_year',   'Jewellery Maker (yearly)', 9990,  'custom_addon', FALSE, 106, 'Maker for rings and jewellery, paid by the year. Not on sale until the Jewellery Maker is built.')
ON CONFLICT (sku_code) DO UPDATE SET price_php = EXCLUDED.price_php;

-- ----------------------------------------------------------------------------
-- 2 · How many calendar months a maker SKU buys (NULL = not a maker SKU), now with the four new makers. The one list of
--     maker SKUs in SQL; TS twin: MAKER_STORE_TOOLS + makerSku (apps/web/lib/supplier-store.ts), which lists only the
--     makers on sale.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vendor_maker_sku_months(p_sku TEXT)
RETURNS INT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
           WHEN p_sku IN ('vendor_tool_cake_tool', 'vendor_tool_attire_tool', 'vendor_tool_shoe_tool',
                          'vendor_tool_bag_tool', 'vendor_tool_styling_tool', 'vendor_tool_bouquet_tool',
                          'vendor_tool_jewelry_tool') THEN 1
           WHEN p_sku IN ('vendor_tool_cake_tool_year', 'vendor_tool_attire_tool_year', 'vendor_tool_shoe_tool_year',
                          'vendor_tool_bag_tool_year', 'vendor_tool_styling_tool_year', 'vendor_tool_bouquet_tool_year',
                          'vendor_tool_jewelry_tool_year') THEN 12
           ELSE NULL
         END;
$$;

COMMENT ON FUNCTION public.vendor_maker_sku_months(TEXT) IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51, f9c3ff81): the makers are monthly or yearly. How many calendar months a maker SKU buys: vendor_tool_<tool> = 1, vendor_tool_<tool>_year = 12, for cake, attire, shoe, bag, styling, bouquet and jewelry; NULL for every other SKU. TS twin: makerSku / MAKER_STORE_TOOLS (apps/web/lib/supplier-store.ts). Internal.';

REVOKE ALL ON FUNCTION public.vendor_maker_sku_months(TEXT) FROM PUBLIC, anon, authenticated;
